"use client";

// One conversation: messages (newest at the bottom), live updates, and the
// box to write in, with files. With no conversation yet (a person picked from
// the list who hasn't been written to), the first message starts it.
// `compact` is the small window in the dock; otherwise it fills the page.
import LearnerLink from "@/components/admin/LearnerLink";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CalendarClock, Loader2, Paperclip, Send, X } from "lucide-react";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import useChatUnread, { refreshChatUnread } from "@/hooks/useChatUnread";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { fetchAfter, mergeMessages } from "@/lib/chatMessages.mjs";
import { CHAT_FILE_ACCEPT, filesFromPaste } from "@/lib/chatFiles.mjs";
import { CHAT_MAX_LENGTH, chatApi, chatCopy, chatError, newClientId, presenceLabel, sessionLabel, toLastMessage } from "@/lib/chat";
import MessageBubbles, { ChatAvatar } from "./MessageBubbles";
import { FileIcon } from "./Attachments";
import useAttachmentTray from "./useAttachmentTray";

const NEAR_BOTTOM_PX = 120;
// What was being written, and messages that didn't go through, survive closing
// or minimizing a window. Kept in memory only, per person.
const kept = new Map();
const isWaiting = (m) => m.pending || m.failed;

export default function ChatThread({
  locale = "en",
  item,
  viewerId,
  viewerRole,
  impersonating = false,
  aboutSessionId = null,
  compact = false,
  headerActions = null,
  onHeaderClick,
  focusKey = 0,
  onBack,
  onConversationStarted,
  onListUpdate,
}) {
  const t = chatCopy(locale);
  const person = item?.person;
  const keptKey = `${viewerId}:${person?.id}`;
  const { files: filesConfig } = useChatUnread(true);
  const [conversationId, setConversationId] = useState(item?.id || null);
  const [messages, setMessages] = useState(() => kept.get(keptKey)?.failed || []);
  const [hasMore, setHasMore] = useState(false);
  const [otherLastReadId, setOtherLastReadId] = useState(item?.otherLastReadId || 0);
  const [loading, setLoading] = useState(Boolean(item?.id));
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [draft, setDraft] = useState(() => kept.get(keptKey)?.draft || "");
  const [about, setAbout] = useState(aboutSessionId);
  const [dragging, setDragging] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const stickToBottom = useRef(true);
  const restoreFrom = useRef(null);
  // The newest message fetched from the server with none missing before it.
  const syncedId = useRef(null);
  const syncing = useRef(null);
  const syncAgain = useRef(false);
  const syncRef = useRef(null);
  const retryTimer = useRef(null);
  const conversationRef = useRef(conversationId);
  const opening = useRef(null);
  conversationRef.current = conversationId;
  const canSend = item?.canSend !== false && !impersonating;

  // The conversation may have been started elsewhere (the other person wrote first).
  useEffect(() => {
    if (item?.id) setConversationId(item.id);
  }, [item?.id]);
  useEffect(() => setAbout(aboutSessionId), [aboutSessionId]);
  useEffect(() => {
    if (item?.otherLastReadId) setOtherLastReadId((current) => Math.max(current, item.otherLastReadId));
  }, [item?.otherLastReadId]);

  useEffect(() => {
    kept.set(keptKey, { draft, failed: messages.filter((m) => m.failed) });
  }, [keptKey, draft, messages]);

  /**
   * Fetches what's missing and marks what is now on screen as read. The first
   * call loads the newest page. Calls made while one runs are folded into one more.
   */
  const sync = useCallback(async () => {
    const id = conversationRef.current;
    if (!id) return;
    if (syncing.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    try {
      do {
        syncAgain.current = false;
        let conversation;
        if (syncedId.current === null) {
          const data = await chatApi.messages(id);
          syncedId.current = data.items?.at(-1)?.id || 0;
          setMessages((current) => mergeMessages(current, data.items || []));
          setHasMore(Boolean(data.hasMore));
          conversation = data.conversation;
        } else {
          const result = await fetchAfter((after) => chatApi.messages(id, { after }), syncedId.current);
          syncedId.current = result.after;
          if (result.items.length) setMessages((current) => mergeMessages(current, result.items));
          conversation = result.conversation;
        }
        setLoadError("");
        setOtherLastReadId((current) => Math.max(current, conversation?.otherLastReadId || 0));
        if (conversation?.unread > 0 && !impersonating && document.visibilityState !== "hidden") {
          const read = await chatApi.read(id, syncedId.current);
          onListUpdate?.(id, { unread: read.unread || 0 });
          refreshChatUnread();
        }
      } while (syncAgain.current);
    } catch (error) {
      if (syncedId.current === null) setLoadError(chatError(error, locale));
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => syncRef.current?.(), 5000);
    } finally {
      syncing.current = null;
      setLoading(false);
    }
  }, [impersonating, locale, onListUpdate]);
  syncRef.current = sync;
  useEffect(() => () => {
    clearTimeout(retryTimer.current);
    syncRef.current = null;
  }, []);

  // While on screen: at once, then every so often in case the live connection
  // dropped, and whenever the tab comes back into view.
  useEffect(() => {
    if (!conversationId) {
      setLoading(false);
      return undefined;
    }
    sync();
    return setVisibleInterval(sync, 20000);
  }, [conversationId, sync]);

  useNotificationStream({
    enabled: true,
    events: ["chat"],
    onEvent: (payload, name) => {
      if (name === "connected") {
        if (syncedId.current !== null) sync();
        return;
      }
      if (!conversationId || payload?.conversationId !== conversationId) return;
      if (payload.kind === "message" && payload.message) {
        // Shown at once; the fetch fills any gap before it and marks it read.
        setMessages((current) => mergeMessages(current, [payload.message]));
        sync();
      } else if (payload.kind === "read" && payload.side !== viewerRole) {
        setOtherLastReadId((current) => Math.max(current, payload.lastReadId || 0));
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
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const loadOlder = async () => {
    const firstId = messages.find((m) => !isWaiting(m))?.id;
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

  /** The conversation to write in, started now if there isn't one yet. */
  const getConversationId = useCallback(async () => {
    if (conversationRef.current) return conversationRef.current;
    opening.current ||= chatApi.open({ personId: person.id }).finally(() => { opening.current = null; });
    const { id } = await opening.current;
    if (!conversationRef.current) {
      conversationRef.current = id;
      setConversationId(id);
      onConversationStarted?.(id);
    }
    return id;
  }, [person?.id, onConversationStarted]);

  const tray = useAttachmentTray({ config: filesConfig, locale, getConversationId });
  const filesOn = Boolean(filesConfig?.enabled) && canSend;

  const deliver = async (outgoing) => {
    setSendError("");
    try {
      const id = await getConversationId();
      const saved = await chatApi.send(id, {
        body: outgoing.body,
        clientId: outgoing.clientId,
        ...(outgoing.attachments.length ? { attachmentIds: outgoing.attachments.map((a) => a.id) } : {}),
        ...(outgoing.sessionId ? { sessionId: outgoing.sessionId } : {}),
      });
      setMessages((current) => mergeMessages(current, [{ ...saved, clientId: outgoing.clientId }]));
      kept.set(keptKey, { ...kept.get(keptKey), failed: (kept.get(keptKey)?.failed || []).filter((m) => m.clientId !== outgoing.clientId) });
      onListUpdate?.(id, { lastMessage: toLastMessage(saved), moveToTop: true });
      sync();
    } catch (error) {
      const failed = { ...outgoing, pending: false, failed: true };
      setMessages((current) => current.map((m) => (m.key === outgoing.key ? failed : m)));
      // Also when this window was closed meanwhile: it's there on reopening.
      const before = kept.get(keptKey) || { draft: "", failed: [] };
      kept.set(keptKey, { ...before, failed: [...before.failed.filter((m) => m.key !== failed.key), failed] });
      setSendError(chatError(error, locale));
    }
  };

  const over = draft.trim().length - CHAT_MAX_LENGTH;
  const sendable = canSend && over <= 0 && !tray.busy && (Boolean(draft.trim()) || tray.ready > 0);

  const submit = (event) => {
    event?.preventDefault();
    if (!sendable) return;
    const clientId = newClientId();
    const outgoing = {
      key: `pending-${clientId}`,
      id: Number.MAX_SAFE_INTEGER,
      clientId,
      body: draft.trim(),
      attachments: tray.take(),
      fromMe: true,
      pending: true,
      createdAt: new Date().toISOString(),
      sessionId: about || null,
      about: null,
    };
    stickToBottom.current = true;
    setMessages((current) => [...current, outgoing]);
    setDraft("");
    setAbout(null);
    deliver(outgoing);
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
    if (window.matchMedia?.("(pointer: coarse)").matches) return;
    event.preventDefault();
    submit();
  };

  const onPaste = (event) => {
    const files = filesOn ? filesFromPaste(event.clipboardData) : [];
    if (!files.length) return;
    event.preventDefault();
    tray.add(files);
  };

  const hasFiles = (event) => filesOn && [...(event.dataTransfer?.types || [])].includes("Files");
  const dropHandlers = {
    onDragOver: (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    },
    onDrop: (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      tray.add(event.dataTransfer.files);
    },
  };

  // Grow the box with the text, up to about six lines.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 120 : 160)}px`;
  }, [draft, compact]);

  // Opened on purpose: ready to type. Not on phones, where the keyboard would jump up.
  useEffect(() => {
    if (focusKey && !window.matchMedia?.("(pointer: coarse)").matches) inputRef.current?.focus({ preventScroll: true });
  }, [focusKey]);

  if (!item) return null;
  const session = item.nextSession || item.lastSession;
  const isTeacherViewer = viewerRole === "teacher";
  const presence = presenceLabel(person, locale);
  // Opened from a session card: the first message says which session it's about.
  const aboutSession = about ? [item.nextSession, item.lastSession].find((s) => s?.id === about) || null : null;
  const role = isTeacherViewer ? t.yourLearner : t.yourTrainer;
  const who = (
    <>
      <ChatAvatar person={person} size={compact ? 32 : 40} presence locale={locale} />
      <span className="spx-chat-thread__who">
        <strong dir="auto">{onHeaderClick ? person?.name || "—" : <LearnerLink id={isTeacherViewer ? person?.id : null}>{person?.name || "—"}</LearnerLink>}</strong>
        <span className={person?.online ? "is-online" : undefined}>{compact ? presence || role : [role, presence].filter(Boolean).join(" · ")}</span>
        {!compact && session && (
          <span>
            <CalendarClock size={13} aria-hidden="true" />{" "}
            {item.nextSession ? t.nextSession : t.lastSession}: {sessionLabel(session, locale)}
          </span>
        )}
      </span>
    </>
  );

  return (
    <section
      className={`spx-chat-thread${compact ? " is-compact" : ""}${dragging ? " is-dragging" : ""}`}
      aria-label={person?.name || t.title}
      onPaste={onPaste}
      {...dropHandlers}
    >
      <header className="spx-chat-thread__header">
        {onBack && (
          <button type="button" className="spx-chat-thread__back" onClick={onBack} aria-label={t.back}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        {onHeaderClick
          ? <button type="button" className="spx-chat-thread__person" onClick={onHeaderClick} title={t.minimize}>{who}</button>
          : <div className="spx-chat-thread__person">{who}</div>}
        {headerActions}
      </header>

      <div className="spx-chat-thread__scroll" ref={scrollRef} onScroll={onScroll} data-lenis-prevent>
        {hasMore && (
          <button type="button" className="spx-chat-thread__older" onClick={loadOlder}>
            {t.loadOlder}
          </button>
        )}
        {loading && !messages.length ? (
          <p className="spx-chat-thread__status">{t.loading}</p>
        ) : loadError && !messages.length ? (
          <p className="spx-chat-thread__status is-error">
            {loadError}{" "}
            <button type="button" className="spx-chat-thread__older" onClick={sync}>{t.retry}</button>
          </p>
        ) : messages.length === 0 ? (
          <div className="spx-chat-thread__start">
            <ChatAvatar person={person} size={compact ? 52 : 64} />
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
          {(sendError || tray.error) && <p className="spx-chat-composer__error" role="alert">{sendError || tray.error}</p>}
          {aboutSession && (
            <p className="spx-chat-composer__about">
              <span>{t.about}: {sessionLabel(aboutSession, locale)}</span>
              <button type="button" onClick={() => setAbout(null)} aria-label={t.removeAbout}>
                <X size={14} aria-hidden="true" />
              </button>
            </p>
          )}
          {tray.items.length > 0 && (
            <ul className="spx-chat-tray" data-lenis-prevent>
              {tray.items.map((file) => (
                <li key={file.key} className={`spx-chat-tray__item is-${file.status}${file.preview ? " is-picture" : ""}`} title={file.name}>
                  {file.preview ? <img src={file.preview} alt={file.name} /> : (
                    <>
                      <FileIcon kind={file.kind} size={18} />
                      <span dir="auto">{file.name}</span>
                    </>
                  )}
                  {file.status === "uploading" && (
                    <span className="spx-chat-tray__state" role="status">
                      <Loader2 size={16} aria-hidden="true" className="spx-chat-spin" />
                      <span className="spx-chat-sr">{file.progress === 100 ? t.checking : t.uploading}</span>
                    </span>
                  )}
                  {file.status === "failed" && <span className="spx-chat-tray__state"><AlertCircle size={16} aria-hidden="true" /></span>}
                  <button type="button" onClick={() => tray.remove(file.key)} aria-label={t.removeFile(file.name)}>
                    <X size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="spx-chat-composer__row">
            {filesOn && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  hidden
                  accept={CHAT_FILE_ACCEPT}
                  onChange={(event) => {
                    tray.add(event.target.files);
                    event.target.value = "";
                  }}
                />
                <button type="button" className="spx-chat-composer__attach" onClick={() => fileRef.current?.click()} aria-label={t.attach} title={t.attach}>
                  <Paperclip size={19} aria-hidden="true" />
                </button>
              </>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              // Empty, it follows the page, so the hint reads the right way in Arabic.
              dir={draft ? "auto" : undefined}
              value={draft}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button type="submit" className="spx-chat-composer__send" disabled={!sendable} aria-label={t.send} title={t.send}>
              <Send size={18} aria-hidden="true" />
            </button>
          </div>
          {over > -200 && (
            <span className={`spx-chat-composer__count${over > 0 ? " is-over" : ""}`} role={over > 0 ? "alert" : undefined}>
              {over > 0 ? t.overLimit(over) : t.charactersLeft(-over)}
            </span>
          )}
        </form>
      )}
      {dragging && <div className="spx-chat-thread__drop" aria-hidden="true"><Paperclip size={26} /> {t.dropHere}</div>}
    </section>
  );
}
