// app/classroom/[sessionId]/useClassroomVideoModeration.js
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import {
  isPrivilegedSender,
  isRemovalFor,
  isUnmuteRequestFor,
  leavingParticipantId,
  leftoverParticipantIds,
  moderationMuteFor,
  participantIdentityFrom,
  resolveModerationTarget,
} from "@/lib/classroomVideoModeration.mjs";
import { useClassroomText } from "./classroomText";

/**
 * Teacher video moderation: mute all, cameras off, mute/stop video for one
 * learner, ask participants to unmute, and remove a learner.
 *
 * Two layers act together:
 *  - Native Jitsi moderation (muteEveryone, kickParticipant). Jitsi enforces
 *    it only when the teacher holds the moderator role from the backend JWT.
 *  - The authenticated classroom channel: the backend lets only the teacher
 *    send MODERATION_* events, and each learner's client complies. Jitsi's
 *    per-learner mute and camera-off use this layer across Jitsi versions.
 * Unmuting always needs the participant's acceptance in the classroom.
 * Removal is also persisted (lobby/deny), so the learner cannot rejoin the
 * classroom socket or get a video token until the teacher admits them again.
 *
 * Leftover tiles: after a reload or dropped connection the video server keeps
 * the old connection for about a minute, so the person shows twice. Each
 * browser remembers its last tile for this lesson and mentions it when it
 * announces the new one; the teacher's client (a video moderator) removes the
 * leftover at once, and clears its own leftover when it rejoins. A page that
 * closes also says so (VIDEO_LEAVING). Jitsi leaves by itself when the browser
 * runs its closing handlers; phones often skip those, and the tile would then
 * stay frozen for a minute.
 */
const LEAVING_GRACE_MS = 1500;
const lastTileKey = (sessionId) => `speexify_classroom_video_tile_${sessionId}`;

function readLastTile(sessionId) {
  try {
    return sessionId ? window.localStorage.getItem(lastTileKey(sessionId)) || "" : "";
  } catch {
    return "";
  }
}

function rememberTile(sessionId, participantId) {
  try {
    if (sessionId && participantId) window.localStorage.setItem(lastTileKey(sessionId), participantId);
  } catch {
    // Private browsing: leftovers then clear on the server's own timeout.
  }
}

export default function useClassroomVideoModeration({
  isTeacher,
  localUserId,
  sessionId,
  ready,
  send,
  sendNow,
  subscribe,
  videoModeration,
  localAudioMuted = true,
  onRemoved,
}) {
  const ct = useClassroomText();
  // Read through a ref so the moderation callbacks keep their identity.
  const ctRef = useRef(ct);
  ctRef.current = ct;
  const [identities, setIdentities] = useState(() => new Map());
  const [learnerNotice, setLearnerNotice] = useState(null);
  const [unmuteRequested, setUnmuteRequested] = useState(false);
  const [unmuting, setUnmuting] = useState(false);
  const [unmuteError, setUnmuteError] = useState(false);
  const unmutingRef = useRef(false);
  const localAudioMutedRef = useRef(localAudioMuted);
  localAudioMutedRef.current = localAudioMuted;
  const actionsRef = useRef(videoModeration?.actions || null);
  const localParticipantIdRef = useRef(videoModeration?.localParticipantId || null);
  const onRemovedRef = useRef(onRemoved);
  // Kept current immediately (not on the next render): two announcements can
  // arrive in the same instant when someone rejoins.
  const identitiesRef = useRef(identities);
  const participantsRef = useRef(videoModeration?.participants || []);
  participantsRef.current = videoModeration?.participants || [];
  // The tile this browser had before (reload, dropped connection, new tab).
  const previousTileRef = useRef(null);
  const clearedOwnTileRef = useRef("");
  // Recent announcements, re-checked as tiles appear: a rejoining person's
  // message can arrive before the teacher's call shows their new tile.
  const recentAnnouncementsRef = useRef(new Map());

  const clearLeftovers = useCallback(() => {
    const now = Date.now();
    for (const [userId, entry] of recentAnnouncementsRef.current) {
      if (now - entry.at > 120_000) {
        recentAnnouncementsRef.current.delete(userId);
        continue;
      }
      const known = new Map(identitiesRef.current);
      for (const participantId of entry.previous) known.set(participantId, entry.identity.userId);
      const leftovers = leftoverParticipantIds({
        identity: entry.identity,
        replaces: entry.replaces,
        identities: known,
        participants: participantsRef.current,
        ownParticipantId: localParticipantIdRef.current,
      });
      for (const participantId of leftovers) {
        if (entry.removed.has(participantId)) continue;
        entry.removed.add(participantId);
        actionsRef.current?.kickParticipant?.(participantId);
      }
    }
  }, []);

  useEffect(() => {
    actionsRef.current = videoModeration?.actions || null;
    localParticipantIdRef.current = videoModeration?.localParticipantId || null;
  }, [videoModeration?.actions, videoModeration?.localParticipantId]);

  useEffect(() => {
    const participantId = videoModeration?.localParticipantId;
    if (!participantId || typeof window === "undefined") return;
    const last = readLastTile(sessionId);
    if (last && last !== participantId) previousTileRef.current = last;
    rememberTile(sessionId, participantId);
  }, [sessionId, videoModeration?.localParticipantId]);

  // The teacher clears its own leftover tile as soon as it shows up.
  useEffect(() => {
    if (!isTeacher) return;
    const own = videoModeration?.localParticipantId;
    const previous = previousTileRef.current;
    if (!own || !previous || previous === own || clearedOwnTileRef.current === previous) return;
    if (!(videoModeration?.participants || []).some((participant) => String(participant.id) === previous)) return;
    clearedOwnTileRef.current = previous;
    actionsRef.current?.kickParticipant?.(previous);
  }, [isTeacher, videoModeration?.localParticipantId, videoModeration?.participants]);

  useEffect(() => {
    onRemovedRef.current = onRemoved;
  }, [onRemoved]);

  const announceIdentity = useCallback(() => {
    const participantId = localParticipantIdRef.current;
    if (!ready || !participantId || localUserId == null) return;
    const previous = previousTileRef.current;
    send({
      type: "VIDEO_PARTICIPANT",
      participantId,
      userId: Number(localUserId),
      ...(previous && previous !== participantId ? { replaces: previous } : {}),
    });
  }, [ready, send, localUserId]);

  // Everyone announces their Jitsi id once they are in the call.
  useEffect(() => {
    announceIdentity();
  }, [announceIdentity, videoModeration?.localParticipantId]);

  // The teacher asks everyone to (re)announce when its call becomes ready.
  useEffect(() => {
    if (!isTeacher || !ready || !videoModeration?.ready) return;
    send({ type: "VIDEO_PARTICIPANT_REQUEST" });
  }, [isTeacher, ready, send, videoModeration?.ready]);

  useEffect(() => {
    if (typeof sendNow !== "function") return undefined;
    const sayLeaving = (event) => {
      const participantId = localParticipantIdRef.current;
      // A page kept in the back/forward cache may come back.
      if (participantId && !event.persisted) sendNow({ type: "VIDEO_LEAVING", participantId });
    };
    window.addEventListener("pagehide", sayLeaving);
    return () => window.removeEventListener("pagehide", sayLeaving);
  }, [sendNow]);

  useEffect(() => {
    if (!ready) return undefined;
    return subscribe((event) => {
      if (event?.type === "VIDEO_LEAVING") {
        const participantId = leavingParticipantId(event, identitiesRef.current);
        if (!isTeacher || !participantId) return;
        window.setTimeout(() => {
          if (participantsRef.current.some((participant) => String(participant.id) === participantId)) {
            actionsRef.current?.kickParticipant?.(participantId);
          }
        }, LEAVING_GRACE_MS);
        return;
      }

      if (event?.type === "VIDEO_PARTICIPANT_REQUEST") {
        if (isPrivilegedSender(event)) announceIdentity();
        return;
      }

      const identity = participantIdentityFrom(event);
      if (identity) {
        if (!isTeacher) return;
        const current = identitiesRef.current;
        const previous = [...current]
          .filter(([participantId, userId]) => participantId !== identity.participantId && Number(userId) === identity.userId)
          .map(([participantId]) => participantId);
        const earlier = recentAnnouncementsRef.current.get(identity.userId);
        recentAnnouncementsRef.current.set(identity.userId, {
          identity,
          replaces: typeof event.replaces === "string" ? event.replaces.slice(0, 64) : "",
          at: Date.now(),
          previous: [...new Set([...(earlier?.identity.participantId === identity.participantId ? earlier.previous : []), ...previous])],
          removed: earlier?.identity.participantId === identity.participantId ? earlier.removed : new Set(),
        });
        if (current.get(identity.participantId) !== identity.userId || previous.length) {
          const next = new Map(current);
          for (const participantId of previous) next.delete(participantId);
          next.set(identity.participantId, identity.userId);
          identitiesRef.current = next;
          setIdentities(next);
        }
        clearLeftovers();
        return;
      }

      const media = moderationMuteFor(event, { localUserId, isTeacher });
      if (media) {
        const actions = actionsRef.current;
        if (media === "video") actions?.muteLocalVideo?.();
        else actions?.muteLocalAudio?.();
        if (media === "audio") setUnmuteRequested(false);
        setLearnerNotice(media);
        return;
      }

      if (isUnmuteRequestFor(event, { localUserId, isTeacher })) {
        if (localParticipantIdRef.current && localAudioMutedRef.current) {
          setUnmuteError(false);
          setUnmuteRequested(true);
        }
        return;
      }

      if (isRemovalFor(event, { localUserId, isTeacher })) {
        actionsRef.current?.hangup?.();
        onRemovedRef.current?.();
      }
    });
  }, [ready, subscribe, isTeacher, localUserId, announceIdentity, clearLeftovers]);

  useEffect(() => {
    if (isTeacher) clearLeftovers();
  }, [isTeacher, videoModeration?.participants, clearLeftovers]);

  useEffect(() => {
    if (!localAudioMuted || !videoModeration?.localParticipantId || !ready) {
      setUnmuteRequested(false);
      setUnmuteError(false);
    }
  }, [localAudioMuted, videoModeration?.localParticipantId, ready]);

  const acceptUnmute = useCallback(async () => {
    if (unmutingRef.current || !unmuteRequested) return;
    unmutingRef.current = true;
    setUnmuting(true);
    setUnmuteError(false);
    try {
      const ok = await actionsRef.current?.unmuteLocalAudio?.();
      // The audio event dismisses the request once the mic is actually on.
      if (!ok) setUnmuteError(true);
    } catch {
      setUnmuteError(true);
    } finally {
      unmutingRef.current = false;
      setUnmuting(false);
    }
  }, [unmuteRequested]);

  // Auto-dismiss the learner-facing notice.
  useEffect(() => {
    if (!learnerNotice) return undefined;
    const timer = window.setTimeout(() => setLearnerNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [learnerNotice]);

  const muteEveryone = useCallback(
    (media) => {
      if (!isTeacher) return { ok: false };
      const nativeOk = media === "video"
        ? actionsRef.current?.stopAllVideo?.()
        : actionsRef.current?.muteAll?.();
      if (ready) send({ type: "MODERATION_MUTE", media, targetUserId: "all" });
      if (!ready && !nativeOk) {
        return { ok: false, message: ctRef.current("cr_mod_connecting") };
      }
      return {
        ok: true,
        message: media === "video" ? ctRef.current("cr_mod_cams_off") : ctRef.current("cr_mod_all_muted"),
      };
    },
    [isTeacher, ready, send]
  );

  const muteOne = useCallback(
    (media, participantId, learnerUserId) => {
      if (!isTeacher) return { ok: false };
      const targetUserId = resolveModerationTarget({ participantId, learnerUserId, identities });
      if (!targetUserId || !ready) {
        return {
          ok: false,
          message: ctRef.current("cr_mod_not_connected"),
        };
      }
      send({ type: "MODERATION_MUTE", media, targetUserId });
      return {
        ok: true,
        message: media === "video" ? ctRef.current("cr_mod_cam_off_one") : ctRef.current("cr_mod_muted_one"),
      };
    },
    [isTeacher, identities, ready, send]
  );

  const removeParticipant = useCallback(
    async (participantId, learnerUserId) => {
      if (!isTeacher) return { ok: false };
      const targetUserId = resolveModerationTarget({ participantId, learnerUserId, identities });

      if (!targetUserId) {
        // Unknown connection (not a classroom member): only Jitsi can drop it.
        const kicked = participantId ? actionsRef.current?.kickParticipant?.(participantId) : false;
        return kicked
          ? { ok: true, message: ctRef.current("cr_mod_removed_conn") }
          : { ok: false, message: ctRef.current("cr_mod_remove_conn_failed") };
      }

      try {
        await api.post(`/sessions/${sessionId}/lobby/deny`, { learnerId: targetUserId });
      } catch (err) {
        console.warn("Failed to remove learner", err);
        return { ok: false, message: ctRef.current("cr_mod_remove_failed") };
      }

      if (ready) send({ type: "MODERATION_REMOVE", targetUserId });
      if (participantId) actionsRef.current?.kickParticipant?.(participantId);
      return {
        ok: true,
        message: ctRef.current("cr_mod_removed"),
      };
    },
    [isTeacher, identities, ready, send, sessionId]
  );

  const requestUnmute = useCallback((participantId, learnerUserId, everyone = false) => {
    if (!isTeacher) return { ok: false };
    const targetUserId = everyone ? "all" : resolveModerationTarget({ participantId, learnerUserId, identities });
    if (!ready || !targetUserId) return { ok: false, message: ctRef.current("cr_mod_not_connected") };
    send({ type: "MODERATION_UNMUTE_REQUEST", targetUserId });
    return { ok: true, message: ctRef.current(everyone ? "cr_mod_unmute_all_requested" : "cr_mod_unmute_requested") };
  }, [isTeacher, ready, identities, send]);

  return {
    identities,
    learnerNotice,
    dismissLearnerNotice: () => setLearnerNotice(null),
    unmuteRequested,
    unmuting,
    unmuteError,
    acceptUnmute,
    dismissUnmuteRequest: () => setUnmuteRequested(false),
    askToUnmute: (participantId, learnerUserId) => requestUnmute(participantId, learnerUserId),
    askAllToUnmute: () => requestUnmute(null, null, true),
    muteAll: () => muteEveryone("audio"),
    stopAllVideo: () => muteEveryone("video"),
    muteParticipant: (participantId, learnerUserId) => muteOne("audio", participantId, learnerUserId),
    stopParticipantVideo: (participantId, learnerUserId) => muteOne("video", participantId, learnerUserId),
    removeParticipant,
  };
}
