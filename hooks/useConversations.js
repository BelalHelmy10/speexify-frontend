"use client";

// The people someone can message, with their newest message, unread count and
// whether they're online. Used by the dock and the Messages page.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { chatApi, chatError, toLastMessage } from "@/lib/chat";

/** `unreadTotal`: the server's count. When the list disagrees, it missed something and is fetched again. */
export default function useConversations({ enabled, locale = "en", unreadTotal, pollMs = 45000 }) {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const reload = useCallback(async () => {
    try {
      const data = await chatApi.conversations();
      setItems(data.items || []);
      setError("");
    } catch (err) {
      setError(chatError(err, locale));
    } finally {
      setLoaded(true);
    }
  }, [locale]);

  useEffect(() => {
    if (!enabled) return undefined;
    reload();
    return setVisibleInterval(reload, pollMs);
  }, [enabled, reload, pollMs]);

  useEffect(() => {
    if (!enabled || !loaded || unreadTotal === undefined) return undefined;
    // A moment first: a live event updates the two one after the other.
    const timer = setTimeout(() => {
      if (itemsRef.current.reduce((sum, item) => sum + (item.unread || 0), 0) !== unreadTotal) reload();
    }, 1500);
    return () => clearTimeout(timer);
  }, [enabled, loaded, unreadTotal, reload]);

  const updateItem = useCallback((conversationId, patch) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === conversationId);
      if (index < 0) return current;
      const { moveToTop, ...rest } = patch;
      const next = { ...current[index], ...rest };
      if (!moveToTop) return current.map((item, i) => (i === index ? next : item));
      return [next, ...current.filter((_, i) => i !== index)];
    });
  }, []);

  /** The first message to someone started a conversation with them. */
  const conversationStarted = useCallback((personId, conversationId) => {
    setItems((current) => current.map((item) => (item.person.id === personId && !item.id ? { ...item, id: conversationId } : item)));
  }, []);

  useNotificationStream({
    enabled,
    events: ["chat"],
    onEvent: (payload, name) => {
      // A new connection: anything may have happened while there was none.
      if (name === "connected") {
        if (loaded) reload();
        return;
      }
      if (payload?.kind === "presence") {
        setItems((current) => current.map((item) => (item.person.id === payload.userId
          ? { ...item, person: { ...item.person, online: payload.online, lastSeenAt: payload.lastSeenAt } }
          : item)));
        return;
      }
      if (payload?.kind === "read") {
        const item = itemsRef.current.find((i) => i.id === payload.conversationId);
        if (!item) return;
        // My own reading (perhaps on another device) clears the count; theirs moves "Seen".
        const theirs = payload.side === item.person.role;
        updateItem(item.id, theirs ? { otherLastReadId: payload.lastReadId } : { unread: payload.unread || 0 });
        return;
      }
      if (payload?.kind !== "message" || !payload.message) return;
      if (!itemsRef.current.some((item) => item.id === payload.conversationId)) {
        reload();
        return;
      }
      updateItem(payload.conversationId, {
        lastMessage: toLastMessage(payload.message),
        ...(payload.message.fromMe ? {} : { unread: payload.unread }),
        ...(payload.person ? { person: payload.person } : {}),
        moveToTop: true,
      });
    },
  });

  return { items, loaded, error, reload, updateItem, conversationStarted };
}
