"use client";

import { useEffect, useSyncExternalStore } from "react";
import { chatApi } from "@/lib/chat";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";

// The Messages badge and whether files can be sent, shared by the dock and the
// conversations so they fetch once and always agree. This request is also how
// others see that this person is online (see the backend's chatPresence.js).
const EMPTY = { enabled: false, unreadTotal: 0, files: null, loaded: false };
let state = EMPTY;
const listeners = new Set();
let stopPolling = null;
let users = 0;
let inFlight = null;

function emit(next) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function refreshChatUnread() {
  if (inFlight) return inFlight;
  inFlight = chatApi
    .unread()
    .then((data) => emit({ enabled: Boolean(data?.enabled), unreadTotal: Number(data?.unreadTotal) || 0, files: data?.files || null, loaded: true }))
    .catch(() => {
      /* best-effort: keep what we had */
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** For live events: the badge moves at once, then the server confirms. */
export function bumpChatUnread(delta) {
  if (!state.enabled) return;
  emit({ ...state, unreadTotal: Math.max(0, state.unreadTotal + delta) });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export default function useChatUnread(enabled = true) {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => EMPTY);

  useEffect(() => {
    if (!enabled) return undefined;
    users += 1;
    if (!stopPolling) {
      refreshChatUnread();
      // Live events keep it current; this is the fallback.
      stopPolling = setVisibleInterval(refreshChatUnread, 60000);
    }
    return () => {
      users -= 1;
      // Last icon gone (signed out): stop polling and forget the count.
      if (users === 0 && stopPolling) {
        stopPolling();
        stopPolling = null;
        emit(EMPTY);
      }
    };
  }, [enabled]);

  return snapshot;
}
