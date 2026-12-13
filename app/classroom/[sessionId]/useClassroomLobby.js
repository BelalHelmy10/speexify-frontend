// app/classroom/[sessionId]/useClassroomLobby.js
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import api from "@/lib/api";

// Teacher's waiting-list poll runs for the whole lesson. LOBBY_JOIN over the
// classroom socket refreshes the list instantly; this is only the fallback.
const LOBBY_POLL_INTERVAL_MS = 10000;
const LOBBY_STATUS_POLL_INTERVAL_MS = 3000;

/**
 * Hook for classroom lobby / waiting room logic.
 *
 * For TEACHERS: polls the waiting list and provides admit/deny actions.
 * For LEARNERS: joins the lobby, polls admission status, listens for WS events.
 *
 * @param {Object} options
 * @param {string} options.sessionId
 * @param {boolean} options.isTeacher
 * @param {Object} options.classroomChannel - { ready, send, subscribe }
 * @param {string} options.userName - learner display name
 * @param {string|number} options.userId - authenticated learner id
 * @returns lobby state and actions
 */
export function useClassroomLobby({
  sessionId,
  isTeacher = false,
  classroomChannel,
  userName = "Learner",
  userId,
}) {
  // Shared state
  const [lobbyEnabled, setLobbyEnabled] = useState(null); // null = unknown
  const [lobbyStatus, setLobbyStatus] = useState("checking"); // "checking" | "admitted" | "waiting" | "denied" | "not_joined" | "error"
  const [joinAttempt, setJoinAttempt] = useState(0);
  // Waiting learners are kept out of the live classroom connection until
  // admitted, so "connected" in the waiting room means the admission checks
  // are reaching the server, not that the live connection is joined.
  const [waitingReachable, setWaitingReachable] = useState(true);

  // Teacher state
  const [waitingLearners, setWaitingLearners] = useState([]);
  const [isLobbyPanelOpen, setIsLobbyPanelOpen] = useState(false);

  // Refs to prevent stale closures
  const sessionIdRef = useRef(sessionId);
  const mountedRef = useRef(true);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ─── Initial lobby status check (both teacher & learner) ───
  useEffect(() => {
    if (!sessionId) {
      setLobbyStatus("admitted");
      setLobbyEnabled(false);
      return;
    }

    let cancelled = false;

    async function checkStatus() {
      try {
        const { data } = await api.get(`/sessions/${sessionId}/lobby/status`);
        if (cancelled) return;

        if (data.lobbyEnabled === false) {
          setLobbyEnabled(false);
          setLobbyStatus("admitted");
        } else {
          setLobbyEnabled(true);
          setLobbyStatus(data.status || "not_joined");
        }
      } catch (err) {
        console.warn("Failed to check lobby status:", err);
        if (!cancelled) {
          // Never grant classroom access when admission state is unknown.
          setLobbyStatus("error");
          setLobbyEnabled(true);
        }
      }
    }

    checkStatus();
    return () => {
      cancelled = true;
    };
  }, [sessionId, joinAttempt]);

  // ─── Learner: join lobby automatically when status is "not_joined" ───
  useEffect(() => {
    if (isTeacher || lobbyStatus !== "not_joined" || !lobbyEnabled) return;

    // Wait for the authenticated learner before creating the lobby record, so
    // the join is never attributed to the wrong person. Only the id matters:
    // the server takes the name from the account, and a learner whose account
    // has no name must still be able to join.
    if (userId == null) return;

    let cancelled = false;

    async function joinLobby() {
      try {
        const { data } = await api.post(`/sessions/${sessionId}/lobby/join`, {
          name: userName && userName !== "Learner" ? userName : undefined,
        });
        if (cancelled) return;

        setLobbyStatus(data.status || "waiting");

        // Notify teacher via WS
        if (classroomChannel?.ready && classroomChannel?.send) {
          classroomChannel.send({
            type: "LOBBY_JOIN",
            name: userName,
            sessionId,
            at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn("Failed to join lobby:", err);
        if (!cancelled) {
          const serverStatus = err?.response?.data?.status;
          setLobbyStatus(
            serverStatus === "denied" || serverStatus === "ended"
              ? serverStatus
              : "error"
          );
        }
      }
    }

    joinLobby();
    return () => {
      cancelled = true;
    };
  }, [
    isTeacher,
    lobbyStatus,
    lobbyEnabled,
    sessionId,
    userName,
    userId,
    classroomChannel,
    joinAttempt,
  ]);

  // ─── Learner: poll status while waiting ───
  useEffect(() => {
    if (isTeacher || !["waiting", "error"].includes(lobbyStatus)) return;

    let requestInFlight = false;
    let failures = 0;
    const refreshStatus = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const { data } = await api.get(`/sessions/${sessionId}/lobby/status`);
        if (!mountedRef.current) return;

        failures = 0;
        setWaitingReachable(true);
        if (data.lobbyEnabled === false) setLobbyEnabled(false);
        else setLobbyEnabled(true);
        setLobbyStatus(data.status || "not_joined");
      } catch {
        // One slow answer is normal; two in a row means we can't reach it.
        failures += 1;
        if (failures >= 2 && mountedRef.current) setWaitingReachable(false);
      } finally {
        requestInFlight = false;
      }
    };
    const handleOffline = () => setWaitingReachable(false);
    window.addEventListener("offline", handleOffline);

    // Admission should not wait for the first timer tick. Browsers can also
    // throttle intervals while backgrounded, so refresh when the learner
    // returns to the tab or regains connectivity.
    void refreshStatus();
    const interval = setInterval(refreshStatus, LOBBY_STATUS_POLL_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshStatus();
    };
    window.addEventListener("focus", refreshStatus);
    window.addEventListener("online", refreshStatus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshStatus);
      window.removeEventListener("online", refreshStatus);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isTeacher, lobbyStatus, sessionId]);

  // ─── Learner: listen for WS admission events ───
  useEffect(() => {
    if (isTeacher || !classroomChannel?.subscribe) return;

    const unsubscribe = classroomChannel.subscribe((msg) => {
      const data = msg?.data || msg;
      if (!data?.type) return;

      if (data.type === "LOBBY_ADMITTED") {
        if (userId != null && data.learnerId != null && String(data.learnerId) === String(userId)) {
          setLobbyStatus("admitted");
        }
      } else if (data.type === "LOBBY_DENIED") {
        if (userId != null && data.learnerId != null && String(data.learnerId) === String(userId)) {
          setLobbyStatus("denied");
        }
      } else if (data.type === "LOBBY_ADMIT_ALL") {
        const admittedIds = Array.isArray(data.admittedIds) ? data.admittedIds : [];
        if (admittedIds.some((id) => String(id) === String(userId))) {
          setLobbyStatus("admitted");
        }
      }
    });

    return unsubscribe;
  }, [isTeacher, classroomChannel, userId]);

  // ─── Teacher: poll waiting list ───
  useEffect(() => {
    if (!isTeacher || !sessionId) return;

    let cancelled = false;

    async function fetchWaiting() {
      try {
        const { data } = await api.get(`/sessions/${sessionId}/lobby`);
        if (cancelled) return;
        // Polled every few seconds for the whole lesson: keep the previous
        // array when nothing changed so the classroom does not re-render.
        const next = Array.isArray(data?.waiting) ? data.waiting : [];
        setWaitingLearners((previous) =>
          JSON.stringify(previous) === JSON.stringify(next) ? previous : next
        );
      } catch {
        // Ignore
      }
    }

    fetchWaiting();
    const interval = setInterval(fetchWaiting, LOBBY_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isTeacher, sessionId]);

  // ─── Teacher: listen for WS lobby join events ───
  useEffect(() => {
    if (!isTeacher || !classroomChannel?.subscribe) return;

    const unsubscribe = classroomChannel.subscribe((msg) => {
      const data = msg?.data || msg;
      if (!data?.type) return;

      if (data.type === "LOBBY_JOIN") {
        // Refresh the waiting list
        api
          .get(`/sessions/${sessionId}/lobby`)
          .then(({ data: res }) => {
            if (mountedRef.current) {
              setWaitingLearners(res.waiting || []);
            }
          })
          .catch(() => {});
      }
    });

    return unsubscribe;
  }, [isTeacher, classroomChannel, sessionId]);

  // ─── Teacher actions ───
  const admitLearner = useCallback(
    async (learnerId) => {
      try {
        const { data } = await api.post(`/sessions/${sessionId}/lobby/admit`, {
          learnerId,
        });
        setWaitingLearners(data.waiting || []);

        // Notify the learner via WS
        if (classroomChannel?.ready && classroomChannel?.send) {
          classroomChannel.send({
            type: "LOBBY_ADMITTED",
            learnerId,
            sessionId,
            at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error("Failed to admit learner:", err);
      }
    },
    [sessionId, classroomChannel]
  );

  const denyLearner = useCallback(
    async (learnerId) => {
      try {
        const { data } = await api.post(`/sessions/${sessionId}/lobby/deny`, {
          learnerId,
        });
        setWaitingLearners(data.waiting || []);

        // Notify the learner via WS
        if (classroomChannel?.ready && classroomChannel?.send) {
          classroomChannel.send({
            type: "LOBBY_DENIED",
            learnerId,
            sessionId,
            at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error("Failed to deny learner:", err);
      }
    },
    [sessionId, classroomChannel]
  );

  const admitAll = useCallback(async () => {
    try {
      const { data } = await api.post(
        `/sessions/${sessionId}/lobby/admit-all`
      );
      setWaitingLearners([]);

      // Broadcast to all waiting learners via WS
      if (classroomChannel?.ready && classroomChannel?.send) {
        classroomChannel.send({
          type: "LOBBY_ADMIT_ALL",
          sessionId,
          admittedIds: data.admittedIds || [],
          at: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error("Failed to admit all learners:", err);
    }
  }, [sessionId, classroomChannel]);

  const toggleLobby = useCallback(
    async (enabled) => {
      try {
        await api.post(`/sessions/${sessionId}/lobby/toggle`, { enabled });
        setLobbyEnabled(enabled);
      } catch (err) {
        console.error("Failed to toggle lobby:", err);
      }
    },
    [sessionId]
  );

  const retryJoin = useCallback(() => {
    // A denied/removed learner must knock again (lobby/join), not just
    // re-read the status, which would keep reporting "denied".
    if (lobbyStatus === "denied" || lobbyStatus === "removed") {
      setLobbyEnabled(true);
      setLobbyStatus("not_joined");
      return;
    }
    setLobbyStatus("checking");
    setJoinAttempt((attempt) => attempt + 1);
  }, [lobbyStatus]);

  // The teacher removed this learner during the lesson.
  const markRemoved = useCallback(() => {
    setLobbyEnabled(true);
    setLobbyStatus("removed");
  }, []);

  const togglePanel = useCallback(() => {
    setIsLobbyPanelOpen((prev) => !prev);
  }, []);

  const closePanel = useCallback(() => {
    setIsLobbyPanelOpen(false);
  }, []);

  return {
    // State
    lobbyEnabled,
    lobbyStatus,
    waitingLearners,
    isLobbyPanelOpen,

    // Computed
    isInWaitingRoom:
      !isTeacher &&
      lobbyEnabled !== false &&
      // "not_joined" is the moment before the join request lands; never
      // show the classroom until the server has let the learner in.
      ["checking", "not_joined", "waiting", "error"].includes(lobbyStatus),
    isDenied: !isTeacher && (lobbyStatus === "denied" || lobbyStatus === "removed"),
    isRemoved: !isTeacher && lobbyStatus === "removed",
    isError: !isTeacher && lobbyStatus === "error",
    isChecking: !isTeacher && lobbyStatus === "checking",
    isWaitingConnected: waitingReachable,
    isEnded: !isTeacher && lobbyStatus === "ended",
    isAdmitted:
      lobbyStatus === "admitted" ||
      (lobbyEnabled === false && !["denied", "removed"].includes(lobbyStatus)),
    hasWaitingLearners: isTeacher && waitingLearners.length > 0,

    // Teacher actions
    admitLearner,
    denyLearner,
    admitAll,
    toggleLobby,
    togglePanel,
    closePanel,

    // Learner actions
    retryJoin,
    markRemoved,
  };
}
