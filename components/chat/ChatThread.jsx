"use client";

// One conversation: messages (newest at the bottom), live updates, and the
// box to write in. With no conversation yet (a person picked from the list
// who hasn't been written to), the first message starts it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarClock, Send, X } from "lucide-react";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { refreshChatUnread } from "@/hooks/useChatUnread";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { CHAT_MAX_LENGTH, chatApi, chatCopy, chatError, newClientId, sessionLabel } from "@/lib/chat";
import MessageBubbles, { ChatAvatar } from "./MessageBubbles";

const NEAR_BOTTOM_PX = 120;

function mergeMessages(current, incoming) {
  const byId = new Map(current.filter((m) => !m.pending && !m.failed).map((m) => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  const confirmed = [...byId.values()].sort((a, b) => a.id - b.id);
  const waiting = current.filter((m) => m.pending || m.failed);
  return [...confirmed, ...waiting];
}

export default function ChatThread({
  locale = "en",
  item,
  viewerRole,
  impersonating = false,
  aboutSessionId = null,
  onBack,
  onConversationStarted,
  onListUpdate,
}) {
  const t = chatCopy(locale);
  const [conversationId, setConversationId] = useState(item?.id || null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [otherLastReadId, setOtherLastReadId] = useState(item?.otherLastReadId || 0);
  const [loading, setLoading] = useState(Boolean(item?.id));
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [draft, setDraft] = useState("");
  const [about, setAbout] = useState(aboutSessionId);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const stickToBottom = useRef(true);
  const restoreFrom = useRef(null);
  const person = item?.person;
  const canSend = item?.canSend !== false && !impersonating;

  useEffect(() => {
    setConversationId(item?.id || null);
    setOtherLastReadId(item?.otherLastReadId || 0);
    setMessages([]);
    setHasMore(false);
    setLoadError("");
    setSendError("");
    setAbout(aboutSessionId);
    stickToBottom.current = true;
    // Only when switching to another person: list refreshes keep the thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person?.id]);

  const markRead = useCallback(async (id) => {
    if (!id || impersonating) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    try {
      await chatApi.read(id);
      onListUpdate?.(id, { unread: 0 });
      refreshChatUnread();
    } catch {
      /* best-effort */
    }
  }, [impersonating, onListUpdate]);

  // First page.
  useEffect(() => {
    if (!conversationId) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    chatApi
      .messages(conversationId)
      .then((data) => {
        if (cancelled) return;
        setMessages((current) => mergeMessages(current, data.items || []));
        setHasMore(Boolean(data.hasMore));
        setOtherLastReadId(data.conversation?.otherLastReadId || 0);
        setLoadError("");
        if (data.conversation?.unread > 0) markRead(conversationId);
      })
      .catch((error) => !cancelled && setLoadError(chatError(error, locale)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [conversationId, locale, markRead]);

  // Newer messages, in case the live connection dropped.
  useEffect(() => {
    if (!conversationId) return undefined;
    const poll = async () => {
      const lastId = messages.filter((m) => !m.pending && !m.failed).at(-1)?.id || 0;
      try {
        const data = await chatApi.messages(conversationId, { after: lastId });
        if (data.items?.length) {
          setMessages((current) => mergeMessages(current, data.items));
          if (data.items.some((m) => !m.fromMe)) markRead(conversationId);
        }
        setOtherLastReadId((current) => Math.max(current, data.conversation?.otherLastReadId || 0));
      } catch {
        /* the next poll tries again */
      }
    };
    return setVisibleInterval(poll, 20000);
  }, [conversationId, messages, markRead]);

  useNotificationStream({
    enabled: true,
    events: ["chat"],
    onEvent: (payload, name) => {
      if (name !== "chat" || !conversationId || payload?.conversationId !== conversationId) return;
      if (payload.kind === "message" && payload.message) {
        setMessages((current) => mergeMessages(current, [payload.message]));
        if (!payload.message.fromMe) markRead(conversationId);
      } else if (payload.kind === "read") {
        const mySide = viewerRole === "teacher" ? "teacher" : "learner";
        if (payload.side !== mySide) setOtherLastReadId((current) => Math.max(current, payload.lastReadId || 0));
      }
    },
  });

  // Keep the newest message in view unless the reader scrolled up.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (restoreFrom.current != null) {
      el.scrollTop = el.scrollHeight - restoreFrom.current;
      restoreFrom.current = null;
      return;
    }
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const loadOlder = async () => {
    const firstId = messages.find((m) => !m.pending && !m.failed)?.id;
    if (!conversationId || !firstId) return;
    try {
      const data = await chatApi.messages(conversationId, { before: firstId });
      restoreFrom.current = scrollRef.current ? scrollRef.current.scrollHeight - scrollRef.current.scrollTop : null;
      setMessages((current) => mergeMessages(current, data.items || []));
      setHasMore(Boolean(data.hasMore));
    } catch (error) {
      setLoadError(chatError(error, locale));
    }
  };

  const deliver = async (pendingMessage) => {
    setSendError("");
    try {
      let id = conversationId;
      if (!id) {
        const conversation = await chatApi.open({ personId: person.id });
        id = conversation.id;
        setConversationId(id);
        onConversationStarted?.(id);
      }
      const saved = await chatApi.send(id, {
        body: pendingMessage.body,
        clientId: pendingMessage.clientId,
        ...(pendingMessage.sessionId ? { sessionId: pendingMessage.sessionId } : {}),
      });
      setMessages((current) => mergeMessages(current.filter((m) => m.key !== pendingMessage.key), [saved]));
      onListUpdate?.(id, {
        lastMessage: { id: saved.id, body: saved.body, fromMe: true, createdAt: saved.createdAt },
        unread: 0,
        moveToTop: true,
      });
    } catch (error) {
      setMessages((current) => current.map((m) => (m.key === pendingMessage.key ? { ...m, pending: false, failed: true } : m)));
      setSendError(chatError(error, locale));
    }
  };

  const submit = (event) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || body.length > CHAT_MAX_LENGTH || !canSend) return;
    const clientId = newClientId();
    const pendingMessage = {
      key: `pending-${clientId}`,
      id: Number.MAX_SAFE_INTEGER,
      clientId,
      body,
      fromMe: true,
      pending: true,
      createdAt: new Date().toISOString(),
      sessionId: about || null,
      about: null,
    };
    stickToBottom.current = true;
    setMessages((current) => [...current, pendingMessage]);
    setDraft("");
    setAbout(null);
    deliver(pendingMessage);
    inputRef.current?.focus({ preventScroll: true });
  };

  const retry = (failedMessage) => {
    const again = { ...failedMessage, pending: true, failed: false };
    setMessages((current) => current.map((m) => (m.key === failedMessage.key ? again : m)));
    deliver(again);
  };

  const onKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    // On phones Enter adds a line; the Send button sends.
    if (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) return;
    submit(event);
  };

  // Grow the box with the text, up to about six lines.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  if (!item) return null;
  const remaining = CHAT_MAX_LENGTH - draft.length;
  const session = item.nextSession || item.lastSession;
  const isTeacherViewer = viewerRole === "teacher";
  // Opened from a session card: the first message says which session it's about.
  const aboutSession = about ? [item.nextSession, item.lastSession].find((s) => s?.id === about) || null : null;

  return (
    <section className="spx-chat-thread" aria-label={person?.name || t.title}>
      <header className="spx-chat-thread__header">
        <button type="button" className="spx-chat-thread__back" onClick={onBack} aria-label={t.back}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <ChatAvatar person={person} size={40} />
        <div className="spx-chat-thread__who">
          <strong dir="auto">{person?.name || "—"}</strong>
          <span>
            {isTeacherViewer ? t.yourLearner : t.yourTrainer}
            {session && (
              <>
                {" · "}
                <CalendarClock size={13} aria-hidden="true" />{" "}
                {item.nextSession ? t.nextSession : t.lastSession}: {sessionLabel(session, locale)}
              </>
            )}
          </span>
        </div>
      </header>

      <div className="spx-chat-thread__scroll" ref={scrollRef} onScroll={onScroll}>
        {hasMore && (
          <button type="button" className="spx-chat-thread__older" onClick={loadOlder}>
            {t.loadOlder}
          </button>
        )}
        {loading ? (
          <p className="spx-chat-thread__status">{t.loading}</p>
        ) : loadError && !messages.length ? (
          <p className="spx-chat-thread__status is-error">{loadError}</p>
        ) : messages.length === 0 ? (
          <div className="spx-chat-thread__start">
            <ChatAvatar person={person} size={64} />
            <h3 dir="auto">{t.startConversation(person?.name || "")}</h3>
            <p>{t.startHint}</p>
          </div>
        ) : (
          <MessageBubbles
            items={messages}
            locale={locale}
            isMine={(m) => Boolean(m.fromMe)}
            otherLastReadId={otherLastReadId}
            onRetry={retry}
          />
        )}
        <p className="spx-chat-thread__note">{isTeacherViewer ? t.reviewNoteTeacher : t.reviewNote}</p>
      </div>

      {impersonating ? (
        <p className="spx-chat-thread__blocked">{t.impersonating}</p>
      ) : !canSend ? (
        <p className="spx-chat-thread__blocked">{t.inactive}</p>
      ) : (
        <form className="spx-chat-composer" onSubmit={submit}>
          {sendError && <p className="spx-chat-composer__error" role="alert">{sendError}</p>}
          {aboutSession && (
            <p className="spx-chat-composer__about">
              <span>{t.about}: {sessionLabel(aboutSession, locale)}</span>
              <button type="button" onClick={() => setAbout(null)} aria-label={t.removeAbout}>
                <X size={14} aria-hidden="true" />
              </button>
            </p>
          )}
          <div className="spx-chat-composer__row">
            <textarea
              ref={inputRef}
              rows={1}
              dir="auto"
              value={draft}
              maxLength={CHAT_MAX_LENGTH}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button
              type="submit"
              className="spx-chat-composer__send"
              disabled={!draft.trim() || remaining < 0}
              aria-label={t.send}
              title={t.send}
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </div>
          {remaining <= 200 && <span className="spx-chat-composer__count">{t.charactersLeft(Math.max(0, remaining))}</span>}
        </form>
      )}
    </section>
  );
}
