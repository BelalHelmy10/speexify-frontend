// app/classroom/[sessionId]/usePeerCallCheck.js
"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Asks someone, over the classroom connection, whether their call is working.
 *
 * Pulses travel through the video server. In a direct call, that route can
 * fail while sound and picture still flow, and each side would then be told
 * the other had dropped. Someone who has really dropped cannot answer.
 */
export default function usePeerCallCheck({ ready, send, subscribe, localParticipantId, connectionState }) {
  const latestRef = useRef({});
  latestRef.current = { localParticipantId, connectionState };
  const answersRef = useRef(new Map()); // participant id -> { at, ok }

  useEffect(() => {
    if (!ready) return undefined;
    return subscribe((event) => {
      const participantId = typeof event?.participantId === "string" ? event.participantId : "";
      if (!participantId) return;
      if (event.type === "CALL_CHECK") {
        const own = latestRef.current;
        if (!own.localParticipantId || String(own.localParticipantId) !== participantId) return;
        send({ type: "CALL_CHECK_REPLY", participantId, ok: own.connectionState === "connected" });
      } else if (event.type === "CALL_CHECK_REPLY") {
        answersRef.current.set(participantId, { at: Date.now(), ok: event.ok === true });
      }
    });
  }, [ready, send, subscribe]);

  // Each tile id is new, so forget them when the call is rebuilt.
  useEffect(() => {
    answersRef.current.clear();
  }, [localParticipantId]);

  const askPeer = useCallback((participantId) => {
    send({ type: "CALL_CHECK", participantId: String(participantId) });
  }, [send]);
  const getPeerAnswer = useCallback(
    (participantId) => answersRef.current.get(String(participantId)) || null,
    []
  );
  return { askPeer, getPeerAnswer };
}
