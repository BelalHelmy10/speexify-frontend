"use client";

// Classroom screen sharing, browser to browser.
//
// The presenter captures their screen in this page (not inside the Jitsi
// call), so the share can be shown in the classroom's content panel while
// the video column stays as it is. Each viewer gets its own WebRTC
// connection from the presenter; the classroom socket carries the setup.
//
//   presenter                         viewer
//   SCREEN_RTC_START (everyone)  ──▶
//                                ◀──  SCREEN_RTC_REQUEST (to presenter)
//   SCREEN_RTC_OFFER (to viewer) ──▶
//                                ◀──  SCREEN_RTC_ANSWER (to presenter)
//   SCREEN_RTC_CANDIDATE (both ways, as each network route is found)
//   SCREEN_RTC_STOP (everyone)   ──▶
//
// With two or more viewers, the presenter also sends one copy through the
// video server and announces again with `bridgeId`. Each viewer moves there,
// then sends SCREEN_RTC_MOVED so their direct connection is closed. A viewer
// who cannot use the server, or runs an older version, stays direct.
//
// Late joiners send SCREEN_RTC_HELLO and the presenter announces again.
// The server stamps every event with the authenticated sender (`_from`) and
// delivers the targeted ones only to their recipient.
import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { joinScreenBridge } from "@/lib/classroomScreenBridge.mjs";
import { SCREEN_BRIDGE_MIN_VIEWERS, screenBitratePerViewer } from "@/lib/classroomScreenShare.mjs";
import { createIceServerCache } from "@/lib/iceServerCache.mjs";

const OFFER_TIMEOUT_MS = 8000;
const CONNECT_TIMEOUT_MS = 20000;
const MAX_ATTEMPTS = 4;
// How long a viewer waits for the server's copy before asking for a direct one.
const BRIDGE_TIMEOUT_MS = 12000;
const PRIVILEGED = new Set(["teacher", "admin"]);

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Sends each network route ("ICE candidate") as soon as the browser finds
// it, so a slow relay route still arrives. Routes found before the offer or
// answer has gone out wait until it has, keeping them in order.
function trickleCandidates(pc, sendCandidate) {
  const held = [];
  let open = false;
  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    const candidate = typeof event.candidate.toJSON === "function" ? event.candidate.toJSON() : event.candidate;
    if (open) sendCandidate(candidate);
    else held.push(candidate);
  };
  return () => {
    open = true;
    held.splice(0).forEach(sendCandidate);
  };
}

// Routes can arrive before the other side's offer/answer has been applied;
// keep them until it has.
async function addRemoteCandidate(pc, pending, candidate) {
  if (!pc || !pc.remoteDescription) {
    pending.push(candidate);
    return;
  }
  try {
    await pc.addIceCandidate(candidate);
  } catch (err) {
    console.warn("Screen share route rejected", err);
  }
}

async function flushRemoteCandidates(pc, pending) {
  for (const candidate of pending.splice(0)) {
    try {
      await pc.addIceCandidate(candidate);
    } catch (err) {
      console.warn("Screen share route rejected", err);
    }
  }
}

// Text stays readable: keep the resolution, and share one upload budget
// between everyone watching directly.
async function limitScreenBitrate(pc, viewers) {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== "video") continue;
    const params = sender.getParameters();
    params.degradationPreference = "maintain-resolution";
    params.encodings = (params.encodings?.length ? params.encodings : [{}]).map((encoding) => ({
      ...encoding,
      maxBitrate: screenBitratePerViewer(viewers),
    }));
    await sender.setParameters(params).catch(() => {});
  }
}

const sameUser = (a, b) => a != null && b != null && String(a) === String(b);

export default function useClassroomScreenStream({
  channel,
  sessionId,
  userId,
  userName = "",
  isTeacher = false,
  allowLearners = true,
} = {}) {
  const ready = Boolean(channel?.ready);
  const send = channel?.send;
  const subscribe = channel?.subscribe;

  const [localStream, setLocalStream] = useState(null);
  const [remote, setRemote] = useState(null); // { shareId, userId, name, role, peer }
  const [remoteStream, setRemoteStream] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | live | connecting | failed
  const [viewerCount, setViewerCount] = useState(0);
  const [startError, setStartError] = useState(null);

  const peerIdRef = useRef(newId());
  const localRef = useRef(null); // { shareId, stream }
  const presenterPcsRef = useRef(new Map()); // `${userId}:${peer}` -> pc
  const remoteRef = useRef(null);
  const viewerPcRef = useRef(null);
  const attemptRef = useRef(0);
  const timersRef = useRef({ offer: null, connect: null });
  // Routes from the presenter that arrived before this viewer's connection.
  const viewerPendingRef = useRef([]);
  // Per viewer, routes that arrived before their answer was applied.
  const presenterPendingRef = useRef(new Map());
  // This side's connection to the video server's screen room:
  // { shareId, id, leave, state: "joining" | "live" }.
  const bridgeRef = useRef(null);
  const bridgeViewersRef = useRef(0);
  // Shares the server could not carry for this person; they stay direct.
  const bridgeFailedRef = useRef(new Set());
  const live = useRef({});
  live.current = { send, userId, userName, isTeacher, allowLearners, sessionId };

  const emit = useCallback((event) => {
    live.current.send?.({ ...event, at: Date.now() });
  }, []);

  const iceCacheRef = useRef(null);
  if (!iceCacheRef.current) {
    iceCacheRef.current = createIceServerCache({
      load: async () =>
        (await api.get(`/sessions/${encodeURIComponent(live.current.sessionId)}/screen-share/ice`)).data,
    });
  }
  const iceServers = useCallback(() => iceCacheRef.current.get(), []);

  const countViewers = useCallback(() => {
    const connected = [...presenterPcsRef.current.values()].filter((pc) => pc.connectionState === "connected").length;
    setViewerCount(connected + bridgeViewersRef.current);
  }, []);

  const announce = useCallback(() => {
    const local = localRef.current;
    if (!local) return;
    const bridge = bridgeRef.current;
    emit({
      type: "SCREEN_RTC_START",
      shareId: local.shareId,
      peer: peerIdRef.current,
      name: live.current.userName,
      ...(bridge?.state === "live" && bridge.shareId === local.shareId ? { bridgeId: bridge.id } : {}),
    });
  }, [emit]);

  const closeBridge = useCallback(() => {
    const bridge = bridgeRef.current;
    bridgeRef.current = null;
    bridgeViewersRef.current = 0;
    if (!bridge) return;
    clearTimeout(bridge.timer);
    void bridge.leave?.();
  }, []);

  // Joins the screen room for one share. Anything that happens after that
  // share, or this attempt, has ended is ignored and cleaned up.
  const openBridge = useCallback(async (shareId, options) => {
    closeBridge();
    const attempt = { shareId, id: null, leave: null, state: "joining", timer: null };
    bridgeRef.current = attempt;
    const isCurrent = () => bridgeRef.current === attempt;
    const { data: access } = await api.get(
      `/sessions/${encodeURIComponent(live.current.sessionId)}/screen-share/room`
    );
    if (!access?.enabled) throw new Error("The video server cannot carry this screen");
    if (!isCurrent()) return null;
    const joined = await joinScreenBridge({
      access,
      ...options,
      onStream: (stream) => { if (isCurrent()) options.onStream?.(stream); },
      onViewerCount: (count) => { if (isCurrent()) options.onViewerCount?.(count); },
      onLost: () => { if (isCurrent()) options.onLost?.(); },
    });
    if (!isCurrent()) {
      void joined.leave();
      return null;
    }
    attempt.id = joined.id;
    attempt.leave = joined.leave;
    attempt.state = "live";
    return attempt;
  }, [closeBridge]);

  // ── Viewer side ──────────────────────────────────────────────

  const clearTimers = useCallback(() => {
    clearTimeout(timersRef.current.offer);
    clearTimeout(timersRef.current.connect);
    timersRef.current = { offer: null, connect: null };
  }, []);

  const closeViewerPc = useCallback(() => {
    const pc = viewerPcRef.current;
    viewerPcRef.current = null;
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }
  }, []);

  const endRemote = useCallback(() => {
    clearTimers();
    closeViewerPc();
    closeBridge();
    remoteRef.current = null;
    attemptRef.current = 0;
    setRemote(null);
    setRemoteStream(null);
    if (!localRef.current) setStatus("idle");
  }, [clearTimers, closeViewerPc, closeBridge]);

  const requestOffer = useCallback(() => {
    const share = remoteRef.current;
    if (!share) return;
    clearTimers();
    closeViewerPc();
    viewerPendingRef.current = [];
    attemptRef.current += 1;
    setStatus("connecting");
    emit({ type: "SCREEN_RTC_REQUEST", to: share.userId, shareId: share.shareId, peer: peerIdRef.current });
    // No offer at all means the presenter is gone: the share has ended.
    timersRef.current.offer = setTimeout(() => {
      if (remoteRef.current?.shareId !== share.shareId) return;
      if (attemptRef.current < MAX_ATTEMPTS) requestOffer();
      else endRemote();
    }, OFFER_TIMEOUT_MS);
  }, [clearTimers, closeViewerPc, emit, endRemote]);

  // Viewer: watch through the video server. Whatever is already showing stays
  // until the server's copy arrives, so moving over is not visible.
  const watchThroughBridge = useCallback((share) => {
    let settled = false;
    let attempt = null;
    const goDirect = () => {
      // Not for a share that ended, or an attempt a newer one replaced.
      if (remoteRef.current !== share || (attempt && bridgeRef.current !== attempt)) return;
      bridgeFailedRef.current.add(share.shareId);
      closeBridge();
      if (viewerPcRef.current?.connectionState === "connected") return;
      setRemoteStream(null);
      attemptRef.current = 0;
      requestOffer();
    };
    if (viewerPcRef.current?.connectionState !== "connected") setStatus("connecting");

    openBridge(share.shareId, {
      presenterId: share.bridgeId,
      onStream: (stream) => {
        if (remoteRef.current !== share) return;
        if (!stream) {
          if (settled) goDirect();
          return;
        }
        clearTimeout(bridgeRef.current?.timer);
        setRemoteStream(stream);
        setStatus("live");
        if (settled) return;
        settled = true;
        clearTimers();
        closeViewerPc();
        emit({ type: "SCREEN_RTC_MOVED", shareId: share.shareId, peer: peerIdRef.current });
      },
      onLost: goDirect,
    }).catch((err) => {
      console.warn("Screen share is staying direct", err?.message || err);
      goDirect();
    });
    // Set as soon as openBridge starts.
    attempt = bridgeRef.current;
    attempt.timer = setTimeout(() => {
      if (!settled) goDirect();
    }, BRIDGE_TIMEOUT_MS);
  }, [clearTimers, closeBridge, closeViewerPc, emit, openBridge, requestOffer]);

  const handleOffer = useCallback(
    async (msg) => {
      const share = remoteRef.current;
      if (!share || msg.shareId !== share.shareId || !sameUser(msg._from?.userId, share.userId)) return;
      clearTimeout(timersRef.current.offer);
      closeViewerPc();
      const pc = new RTCPeerConnection({ iceServers: await iceServers() });
      viewerPcRef.current = pc;
      const releaseCandidates = trickleCandidates(pc, (candidate) => {
        if (viewerPcRef.current !== pc) return;
        emit({
          type: "SCREEN_RTC_CANDIDATE",
          to: share.userId,
          toPeer: msg.peer,
          peer: peerIdRef.current,
          shareId: share.shareId,
          candidate,
        });
      });
      const stream = new MediaStream();
      pc.ontrack = (event) => {
        if (!stream.getTracks().includes(event.track)) stream.addTrack(event.track);
        if (viewerPcRef.current === pc) setRemoteStream(new MediaStream(stream.getTracks()));
      };
      pc.onconnectionstatechange = () => {
        if (viewerPcRef.current !== pc) return;
        if (pc.connectionState === "connected") {
          clearTimeout(timersRef.current.connect);
          attemptRef.current = 0;
          setStatus("live");
        } else if (pc.connectionState === "failed") {
          clearTimeout(timersRef.current.connect);
          if (attemptRef.current < MAX_ATTEMPTS) requestOffer();
          else setStatus("failed");
        }
      };
      try {
        await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
        await flushRemoteCandidates(pc, viewerPendingRef.current);
        await pc.setLocalDescription(await pc.createAnswer());
        if (viewerPcRef.current !== pc) return;
        emit({
          type: "SCREEN_RTC_ANSWER",
          to: share.userId,
          toPeer: msg.peer,
          peer: peerIdRef.current,
          shareId: share.shareId,
          sdp: pc.localDescription.sdp,
        });
        releaseCandidates();
        timersRef.current.connect = setTimeout(() => {
          if (viewerPcRef.current !== pc || pc.connectionState === "connected") return;
          if (attemptRef.current < MAX_ATTEMPTS) requestOffer();
          else setStatus("failed");
        }, CONNECT_TIMEOUT_MS);
      } catch (err) {
        console.warn("Screen share answer failed", err);
        if (viewerPcRef.current === pc) setStatus("failed");
      }
    },
    [closeViewerPc, emit, iceServers, requestOffer]
  );

  const handleStart = useCallback(
    (msg) => {
      const from = msg._from;
      if (!from?.userId || sameUser(from.userId, live.current.userId)) return;
      const role = String(from.role || "learner");
      // A learner may only present while the teacher allows it.
      if (!PRIVILEGED.has(role) && !live.current.allowLearners) return;
      // The teacher's share takes over from a learner's.
      if (localRef.current) {
        if (PRIVILEGED.has(role) && !live.current.isTeacher) stopRef.current?.();
        else return;
      }
      const current = remoteRef.current;
      const isSameShare = current?.shareId === msg.shareId && sameUser(current.userId, from.userId);
      const bridgeId = typeof msg.bridgeId === "string" && msg.bridgeId.length <= 64 ? msg.bridgeId : "";
      const useBridge = Boolean(bridgeId) && !bridgeFailedRef.current.has(msg.shareId);
      const share = {
        shareId: msg.shareId,
        userId: from.userId,
        role,
        name: typeof msg.name === "string" ? msg.name.slice(0, 120) : "",
        peer: msg.peer,
        bridgeId,
      };
      const directWorks = viewerPcRef.current?.connectionState === "connected";

      if (isSameShare) {
        const onSameBridge = bridgeRef.current?.shareId === msg.shareId && current.bridgeId === bridgeId;
        if (useBridge ? onSameBridge : directWorks) return;
        remoteRef.current = share;
        setRemote(share);
        if (useBridge) {
          watchThroughBridge(share);
          return;
        }
      } else {
        closeBridge();
        clearTimers();
        closeViewerPc();
        remoteRef.current = share;
        setRemote(share);
        setRemoteStream(null);
        if (useBridge) {
          attemptRef.current = 0;
          watchThroughBridge(share);
          return;
        }
      }
      closeBridge();
      attemptRef.current = 0;
      setRemoteStream(null);
      requestOffer();
    },
    [clearTimers, closeBridge, closeViewerPc, requestOffer, watchThroughBridge]
  );

  // ── Presenter side ───────────────────────────────────────────

  const rebalance = useCallback(() => {
    const pcs = [...presenterPcsRef.current.values()].filter((pc) => pc.connectionState !== "closed");
    for (const pc of pcs) void limitScreenBitrate(pc, pcs.length);
  }, []);

  const closeDirectViewer = useCallback((key) => {
    const pc = presenterPcsRef.current.get(key);
    if (!pc) return;
    presenterPcsRef.current.delete(key);
    presenterPendingRef.current.delete(key);
    pc.onconnectionstatechange = null;
    pc.close();
    countViewers();
    rebalance();
  }, [countViewers, rebalance]);

  // Once several people are watching directly, send one copy through the
  // video server and let them move to it.
  const moveToBridge = useCallback(async () => {
    const local = localRef.current;
    if (!local || bridgeRef.current || bridgeFailedRef.current.has(local.shareId)) return;
    const viewers = new Set([...presenterPcsRef.current.keys()].map((key) => key.split(":")[0]));
    if (viewers.size < SCREEN_BRIDGE_MIN_VIEWERS) return;
    const stayDirect = () => {
      bridgeFailedRef.current.add(local.shareId);
      if (localRef.current !== local) return;
      const wasLive = bridgeRef.current?.state === "live";
      closeBridge();
      countViewers();
      // Without `bridgeId`, anyone watching there asks for a direct copy. If
      // nobody could have moved, say nothing: announcing again would restart
      // viewers whose direct connection is still being set up.
      if (wasLive) announce();
    };
    try {
      const bridge = await openBridge(local.shareId, {
        stream: local.stream,
        onViewerCount: (count) => {
          bridgeViewersRef.current = count;
          countViewers();
        },
        onLost: stayDirect,
      });
      if (bridge && localRef.current === local) announce();
    } catch (err) {
      console.warn("Screen share is staying direct", err?.message || err);
      stayDirect();
    }
  }, [announce, closeBridge, countViewers, openBridge]);

  const handleRequest = useCallback(
    async (msg) => {
      const local = localRef.current;
      const from = msg._from;
      if (!local || msg.shareId !== local.shareId || !from?.userId || !msg.peer) return;
      const key = `${from.userId}:${msg.peer}`;
      presenterPcsRef.current.get(key)?.close();
      presenterPendingRef.current.set(key, []);
      const pc = new RTCPeerConnection({ iceServers: await iceServers() });
      presenterPcsRef.current.set(key, pc);
      const releaseCandidates = trickleCandidates(pc, (candidate) => {
        if (presenterPcsRef.current.get(key) !== pc) return;
        emit({
          type: "SCREEN_RTC_CANDIDATE",
          to: from.userId,
          toPeer: msg.peer,
          peer: peerIdRef.current,
          shareId: local.shareId,
          candidate,
        });
      });
      local.stream.getTracks().forEach((track) => pc.addTrack(track, local.stream));
      pc.onconnectionstatechange = () => {
        if (["failed", "closed"].includes(pc.connectionState) && presenterPcsRef.current.get(key) === pc) {
          closeDirectViewer(key);
          return;
        }
        countViewers();
      };
      try {
        await pc.setLocalDescription(await pc.createOffer());
        await limitScreenBitrate(pc, presenterPcsRef.current.size);
        if (presenterPcsRef.current.get(key) !== pc || localRef.current !== local) return;
        emit({
          type: "SCREEN_RTC_OFFER",
          to: from.userId,
          toPeer: msg.peer,
          peer: peerIdRef.current,
          shareId: local.shareId,
          sdp: pc.localDescription.sdp,
        });
        releaseCandidates();
        rebalance();
        void moveToBridge();
      } catch (err) {
        console.warn("Screen share offer failed", err);
        presenterPcsRef.current.delete(key);
        pc.close();
      }
    },
    [closeDirectViewer, countViewers, emit, iceServers, moveToBridge, rebalance]
  );

  const handleAnswer = useCallback(async (msg) => {
    const local = localRef.current;
    const from = msg._from;
    if (!local || msg.shareId !== local.shareId || !from?.userId) return;
    const key = `${from.userId}:${msg.peer}`;
    const pc = presenterPcsRef.current.get(key);
    if (!pc || pc.signalingState !== "have-local-offer") return;
    try {
      await pc.setRemoteDescription({ type: "answer", sdp: msg.sdp });
      await flushRemoteCandidates(pc, presenterPendingRef.current.get(key) || []);
    } catch (err) {
      console.warn("Screen share answer rejected", err);
    }
  }, []);

  const handleCandidate = useCallback(async (msg) => {
    const from = msg._from;
    if (!from?.userId || !msg.candidate) return;
    // From the presenter we are watching.
    const share = remoteRef.current;
    if (share && msg.shareId === share.shareId && sameUser(from.userId, share.userId)) {
      await addRemoteCandidate(viewerPcRef.current, viewerPendingRef.current, msg.candidate);
      return;
    }
    // From one of our viewers.
    const local = localRef.current;
    if (local && msg.shareId === local.shareId) {
      const key = `${from.userId}:${msg.peer}`;
      const pending = presenterPendingRef.current.get(key);
      if (!pending) return;
      await addRemoteCandidate(presenterPcsRef.current.get(key), pending, msg.candidate);
    }
  }, []);

  const stop = useCallback(() => {
    const local = localRef.current;
    if (!local) return;
    localRef.current = null;
    for (const pc of presenterPcsRef.current.values()) pc.close();
    presenterPcsRef.current.clear();
    presenterPendingRef.current.clear();
    local.stream.getTracks().forEach((track) => track.stop());
    setLocalStream(null);
    setViewerCount(0);
    setStatus(remoteRef.current ? "connecting" : "idle");
    // Say it has ended before leaving the server's room, or viewers there
    // would first see the picture drop and ask for a direct copy.
    emit({ type: "SCREEN_RTC_STOP", shareId: local.shareId, peer: peerIdRef.current });
    closeBridge();
  }, [closeBridge, emit]);
  const stopRef = useRef(stop);
  stopRef.current = stop;

  const start = useCallback(async () => {
    if (localRef.current) return { ok: true };
    setStartError(null);
    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (!mediaDevices?.getDisplayMedia) {
      setStartError("unsupported");
      return { ok: false, reason: "unsupported" };
    }
    let stream;
    try {
      stream = await mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: true,
        // Never offer this classroom tab: sharing it shows a mirror of the call.
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
        systemAudio: "include",
      });
    } catch (err) {
      // Closing the browser's picker is not an error.
      const cancelled = err?.name === "NotAllowedError" || err?.name === "AbortError";
      if (!cancelled) setStartError("failed");
      return { ok: false, reason: cancelled ? "cancelled" : "failed" };
    }
    const [videoTrack] = stream.getVideoTracks();
    if (videoTrack && "contentHint" in videoTrack) videoTrack.contentHint = "detail";
    // The browser's own "Stop sharing" bar ends the track.
    videoTrack?.addEventListener("ended", () => stopRef.current?.());

    // Starting a share ends watching someone else's.
    if (remoteRef.current) endRemote();
    const shareId = newId();
    localRef.current = { shareId, stream };
    setLocalStream(stream);
    setStatus("live");
    announce();
    return { ok: true };
  }, [announce, endRemote]);

  const retry = useCallback(() => {
    if (!remoteRef.current) return;
    attemptRef.current = 0;
    requestOffer();
  }, [requestOffer]);

  // The teacher can stop a learner's share.
  const stopRemote = useCallback(() => {
    const share = remoteRef.current;
    if (!share || !live.current.isTeacher) return;
    emit({ type: "SCREEN_RTC_STOP_REQUEST", to: share.userId, shareId: share.shareId });
  }, [emit]);

  // ── Messages ─────────────────────────────────────────────────

  useEffect(() => {
    if (!ready || typeof subscribe !== "function") return undefined;
    return subscribe((msg) => {
      if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("SCREEN_RTC_")) return;
      const forMe = msg.to == null || sameUser(msg.to, live.current.userId);
      const forThisTab = !msg.toPeer || msg.toPeer === peerIdRef.current;
      if (!forMe || !forThisTab) return;

      switch (msg.type) {
        case "SCREEN_RTC_START":
          handleStart(msg);
          break;
        case "SCREEN_RTC_STOP":
          if (remoteRef.current?.shareId === msg.shareId && sameUser(msg._from?.userId, remoteRef.current.userId)) {
            endRemote();
          }
          break;
        case "SCREEN_RTC_HELLO":
          announce();
          break;
        case "SCREEN_RTC_MOVED":
          if (localRef.current?.shareId === msg.shareId && msg._from?.userId) {
            closeDirectViewer(`${msg._from.userId}:${msg.peer}`);
          }
          break;
        case "SCREEN_RTC_REQUEST":
          void handleRequest(msg);
          break;
        case "SCREEN_RTC_OFFER":
          void handleOffer(msg);
          break;
        case "SCREEN_RTC_ANSWER":
          void handleAnswer(msg);
          break;
        case "SCREEN_RTC_CANDIDATE":
          void handleCandidate(msg);
          break;
        case "SCREEN_RTC_STOP_REQUEST":
          if (PRIVILEGED.has(String(msg._from?.role || "")) && localRef.current?.shareId === msg.shareId) {
            stopRef.current?.();
          }
          break;
        default:
          break;
      }
    });
  }, [ready, subscribe, announce, closeDirectViewer, endRemote, handleAnswer, handleCandidate, handleOffer, handleRequest, handleStart]);

  // On (re)connecting: a presenter announces again; others ask what's on.
  useEffect(() => {
    if (!ready) return;
    if (localRef.current) announce();
    else emit({ type: "SCREEN_RTC_HELLO", peer: peerIdRef.current });
  }, [ready, emit, announce]);

  // A learner's share ends for everyone if the teacher turns sharing off.
  useEffect(() => {
    if (allowLearners) return;
    if (remoteRef.current && !PRIVILEGED.has(remoteRef.current.role)) endRemote();
    if (localRef.current && !isTeacher) stopRef.current?.();
  }, [allowLearners, endRemote, isTeacher]);

  // Leaving the classroom ends the share.
  useEffect(
    () => () => {
      stopRef.current?.();
      clearTimeout(timersRef.current.offer);
      clearTimeout(timersRef.current.connect);
      viewerPcRef.current?.close();
      closeBridge();
    },
    [closeBridge]
  );

  return {
    isLocal: Boolean(localStream),
    remote,
    localStream,
    remoteStream,
    status,
    viewerCount,
    startError,
    start,
    stop,
    stopRemote,
    retry,
  };
}
