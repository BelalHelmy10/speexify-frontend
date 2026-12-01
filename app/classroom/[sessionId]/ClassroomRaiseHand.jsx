// app/classroom/[sessionId]/ClassroomRaiseHand.jsx
"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Hand } from "lucide-react";
import { applyRaisedHand, raisedHandKey, sortRaisedHands } from "@/lib/classroomRaisedHands.mjs";
import { useClassroomText } from "./classroomText";

/* ─── Soft acknowledgment tone (Web Audio API) ─────────────────────────── */
function playRaiseHandTone() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Two-note chime: soft, warm
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => ctx.close();
  } catch (_) {
    // Audio not available — silently ignore
  }
}

/* ─── Elapsed time formatter ───────────────────────────────────────────── */
function formatElapsed(raisedAtMs) {
  if (!raisedAtMs) return "";
  const sec = Math.max(0, Math.floor((Date.now() - raisedAtMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ─── Single badge with live elapsed counter ───────────────────────────── */
function RaiseHandBadge({ hand, onLower }) {
  const { userName, raisedAt } = hand;
  const ct = useClassroomText();
  const [elapsed, setElapsed] = useState(() => formatElapsed(raisedAt));

  useEffect(() => {
    if (!raisedAt) return;
    setElapsed(formatElapsed(raisedAt));
    const id = setInterval(() => setElapsed(formatElapsed(raisedAt)), 1000);
    return () => clearInterval(id);
  }, [raisedAt]);

  return (
    <div className="cr-raise-hand-badge">
      <span className="cr-raise-hand-badge__icon">✋</span>
      <span className="cr-raise-hand-badge__name">{userName}</span>
      {elapsed && (
        <span className="cr-raise-hand-badge__elapsed">{elapsed}</span>
      )}
      {onLower && (
        <button
          type="button"
          className="cr-raise-hand-badge__dismiss"
          onClick={() => onLower(hand)}
          aria-label={ct("cr_hand_lower_for", { name: userName })}
          title={ct("cr_hand_lower")}
        >
          ×
        </button>
      )}
    </div>
  );
}

/* ─── Persistent Raise Hand Overlay ─────────────────────────────────────── */
export function ClassroomRaiseHandOverlay({ raisedHands, isTeacher, onLowerHand }) {
  if (!raisedHands || raisedHands.length === 0) return null;

  return (
    <div className="cr-raise-hand-overlay" aria-live="polite">
      {raisedHands.map((hand) => (
        <RaiseHandBadge
          key={hand.key}
          hand={hand}
          onLower={isTeacher ? onLowerHand : undefined}
        />
      ))}
    </div>
  );
}

/* ─── Raise Hand Toggle Button ───────────────────────────────────────────── */
export function ClassroomRaiseHandButton({ isHandRaised, onToggleHand }) {
  const ct = useClassroomText();
  const label = isHandRaised ? ct("cr_hand_lower") : ct("cr_hand_raise");
  return (
    <button
      type="button"
      className={`cr-controls__btn cr-controls__btn--ghost ${isHandRaised ? "cr-controls__btn--active" : ""}`}
      onClick={onToggleHand}
      aria-label={label}
      title={label}
    >
      <span className="cr-controls__btn-icon">
        <Hand size={16} fill={isHandRaised ? "currentColor" : "none"} />
      </span>
      <span className="cr-controls__btn-label">
        {label}
      </span>
    </button>
  );
}

/* ─── Hook: manage raise hand state + WebSocket ───────────────────────── */
export function useClassroomRaiseHand(classroomChannel, userName, { isTeacher = false, userId = null } = {}) {
  const ownKey = raisedHandKey(userId, userName || "Someone");
  const [hands, setHands] = useState(() => new Map());
  const handsRef = useRef(hands);
  const isHandRaised = hands.has(ownKey);
  const latestRef = useRef({});
  latestRef.current = { isTeacher, userId, userName: userName || "Someone", ownKey };

  const ready = classroomChannel?.ready ?? false;
  const send = classroomChannel?.send ?? (() => {});
  const subscribe = classroomChannel?.subscribe ?? (() => () => {});

  // Several events can arrive together, so the newest set is kept in a ref.
  const apply = useCallback((event) => {
    const next = applyRaisedHand(handsRef.current, event);
    if (next === handsRef.current) return false;
    handsRef.current = next;
    setHands(next);
    return true;
  }, []);

  // Changes here look the same as ones the server sends back to others.
  const applyOwn = useCallback((event) => {
    const { userId: ownId, isTeacher: teacher } = latestRef.current;
    apply({ ...event, _from: { userId: ownId, role: teacher ? "teacher" : "learner" } });
  }, [apply]);

  // Toggle my own hand
  // (while reconnecting, the channel keeps the latest state and sends it then)
  const toggleHand = useCallback(() => {
    const { ownKey: key, userName: name } = latestRef.current;
    const event = { type: "RAISE_HAND", isRaised: !handsRef.current.has(key), userName: name };
    applyOwn(event);
    send(event);
  }, [applyOwn, send]);

  // Hands live only in each browser, so a teacher who joins late or comes
  // back asks for them, and a learner who comes back shows theirs again.
  const announceOwnHand = useCallback(() => {
    const { ownKey: key, userName: name } = latestRef.current;
    if (handsRef.current.has(key)) send({ type: "RAISE_HAND", isRaised: true, userName: name });
  }, [send]);
  useEffect(() => {
    if (!ready) return;
    announceOwnHand();
    if (latestRef.current.isTeacher) send({ type: "RAISE_HAND_REQUEST" });
  }, [ready, send, announceOwnHand]);

  // Teacher: lower someone's hand. Sent later if the connection is down.
  const lowerHand = useCallback(
    (hand) => {
      if (!hand || !latestRef.current.isTeacher) return;
      const event = {
        type: "RAISE_HAND",
        isRaised: false,
        userName: hand.userName || "",
        ...(hand.userId == null ? {} : { targetUserId: hand.userId }),
      };
      applyOwn(event);
      send(event);
    },
    [applyOwn, send]
  );

  // Receive from others
  useEffect(() => {
    if (!ready) return;

    return subscribe((msg) => {
      if (msg?.type === "RAISE_HAND_REQUEST") {
        announceOwnHand();
        return;
      }
      if (msg?.type !== "RAISE_HAND") return;
      const changed = apply(msg);
      const { isTeacher: teacher, ownKey: key } = latestRef.current;
      // A tone for the teacher when someone else's hand goes up.
      if (changed && msg.isRaised && teacher && raisedHandKey(msg._from?.userId, msg.userName) !== key) {
        playRaiseHandTone();
      }
    });
  }, [ready, subscribe, announceOwnHand, apply]);

  const raisedHands = useMemo(() => sortRaisedHands(hands), [hands]);

  return {
    raisedHands,
    isHandRaised,
    toggleHand,
    lowerHand,
  };
}
