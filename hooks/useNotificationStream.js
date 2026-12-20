"use client";

import { useEffect, useRef } from "react";
import { API_STREAM } from "@/lib/notifications";

// One EventSource per tab, shared by every subscriber (the bells in the
// desktop and mobile headers, the Messages icon, the Messages page), so the
// browser keeps a single connection to /api/notifications/stream.
let shared = null;

function connect() {
  if (shared) return shared;
  const source = new EventSource(API_STREAM, { withCredentials: true });
  shared = { source, subscribers: new Set(), attached: new Set() };
  return shared;
}

function attach(stream, eventName) {
  if (stream.attached.has(eventName)) return;
  stream.attached.add(eventName);
  stream.source.addEventListener(eventName, (event) => {
    let data;
    try {
      data = JSON.parse(event.data || "{}");
    } catch {
      return; // ignore malformed payloads
    }
    for (const subscriber of stream.subscribers) {
      if (subscriber.events.has(eventName)) subscriber.onEvent(data, eventName);
    }
  });
}

/**
 * Subscribe to live events for the logged-in user: bell notifications
 * ("notification", the default) and trainer–learner messages ("chat").
 */
export function useNotificationStream({ enabled, onEvent, events = ["notification"] }) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const eventKey = [...events].sort().join(",");

  useEffect(() => {
    if (!enabled) return undefined;

    const stream = connect();
    const names = new Set([...eventKey.split(","), "connected"]);
    const subscriber = {
      events: names,
      onEvent: (data, name) => onEventRef.current?.(data, name),
    };
    stream.subscribers.add(subscriber);
    names.forEach((name) => attach(stream, name));

    // EventSource reconnects automatically after transient disconnects.
    // Closing on the first error disabled live reminders until a page reload.

    return () => {
      stream.subscribers.delete(subscriber);
      if (stream.subscribers.size === 0 && shared === stream) {
        stream.source.close();
        shared = null;
      }
    };
  }, [enabled, eventKey]);
}
