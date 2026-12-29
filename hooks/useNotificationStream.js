"use client";

import { useEffect, useRef } from "react";
import { API_STREAM } from "@/lib/notifications";
import { createLiveStream } from "@/lib/liveStream.mjs";

// One connection per tab, shared by every subscriber (the bells in the desktop
// and mobile headers, the Messages dock and page), so the browser keeps a
// single connection to /api/notifications/stream. It reopens itself after any
// kind of failure; "connected" then tells subscribers to fetch what they missed.
let shared = null;

function connect() {
  if (shared) return shared;
  const subscribers = new Set();
  const stream = createLiveStream({
    url: API_STREAM,
    onEvent: (data, name) => {
      for (const subscriber of subscribers) {
        if (subscriber.events.has(name)) subscriber.onEvent(data, name);
      }
    },
  });
  shared = { stream, subscribers };
  return shared;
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

    const connection = connect();
    const names = new Set([...eventKey.split(","), "connected"]);
    const subscriber = {
      events: names,
      onEvent: (data, name) => onEventRef.current?.(data, name),
    };
    connection.subscribers.add(subscriber);
    names.forEach((name) => connection.stream.add(name));

    return () => {
      connection.subscribers.delete(subscriber);
      if (connection.subscribers.size === 0 && shared === connection) {
        connection.stream.close();
        shared = null;
      }
    };
  }, [enabled, eventKey]);
}
