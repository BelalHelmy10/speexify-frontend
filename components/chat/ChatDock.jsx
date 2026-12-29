"use client";

// Messages at the bottom of every page: a bar that opens the list of people,
// and a small window per person beside it. On phones, a round button that
// opens the same things full screen. Shown to trainers and learners.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, LifeBuoy, Maximize2, MessageCircle, Minus, Volume2, VolumeX, X } from "lucide-react";
import useChatUnread, { bumpChatUnread, refreshChatUnread } from "@/hooks/useChatUnread";
import useConversations from "@/hooks/useConversations";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { MAX_WINDOWS, chatDock } from "@/lib/chatDock.mjs";
import { chatCopy, lastMessageLine, messagesHref } from "@/lib/chat";
import { chatSoundOn, playChatSound, setChatSound } from "@/lib/chatSound";
import ChatThread from "./ChatThread";
import ConversationList from "./ConversationList";
import DeviceAlertsPrompt from "./DeviceAlertsPrompt";
import { ChatAvatar } from "./MessageBubbles";
import "@/styles/chat.scss";
import "@/styles/chat-dock.scss";

const PHONE = "(max-width: 767px)";
// The bar and list (320), each window (328), and the gaps between them.
const windowsThatFit = () => Math.min(MAX_WINDOWS, Math.max(1, Math.floor((window.innerWidth - 24 - 320) / 340)));

export default function ChatDock({ user, locale = "en", hideOnPhone = false, support = null }) {
  const t = chatCopy(locale);
  const impersonating = Boolean(user._impersonating);
  const { enabled, unreadTotal } = useChatUnread(true);
  const dock = useSyncExternalStore(chatDock.subscribe, chatDock.get, chatDock.empty);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const [fit, setFit] = useState(windowsThatFit);
  const [peek, setPeek] = useState(null);
  const [sound, setSound] = useState(chatSoundOn);
  const peekTimer = useRef(null);
  const announced = useRef(null);
  const launcherRef = useRef(null);
  const { items, loaded, error, updateItem, conversationStarted } = useConversations({ enabled, locale, unreadTotal });

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const update = () => {
      setPhone(media.matches);
      setFit(windowsThatFit());
    };
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    // On a phone it covers the page, so it never opens by itself.
    chatDock.mount(user.id, { restore: !window.matchMedia(PHONE).matches });
    // Page notices (toasts) move up above the bar.
    document.documentElement.style.setProperty("--spx-dock-space", "56px");
    return () => {
      chatDock.unmount();
      document.documentElement.style.removeProperty("--spx-dock-space");
    };
  }, [enabled, user.id]);

  const shown = dock.windows.slice(0, phone ? 1 : fit);
  const phoneOpen = phone && (dock.listOpen || shown.length > 0);

  // The page behind a full-screen conversation stays put.
  useEffect(() => {
    if (!phoneOpen) return undefined;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [phoneOpen]);

  /** That person's conversation is on screen. */
  const isOpen = useCallback(
    (personId) => chatDock.get().windows.slice(0, phone ? 1 : fit).some((w) => w.personId === personId && !w.minimized),
    [phone, fit]
  );

  const openPerson = useCallback((personId) => {
    chatDock.open(personId);
    setPeek(null);
  }, []);

  useNotificationStream({
    enabled,
    events: ["chat"],
    onEvent: (payload, name) => {
      if (name === "connected" || payload?.kind === "read") {
        refreshChatUnread();
        return;
      }
      if (payload?.kind !== "message" || payload.message?.fromMe || isOpen(payload.person?.id)) return;
      bumpChatUnread(1);
      refreshChatUnread();
    },
  });

  // New messages, told from the list rather than the live event: one that came
  // while the connection was down is announced too, once it's fetched.
  useEffect(() => {
    if (!loaded) return;
    const first = announced.current === null;
    announced.current ||= new Map();
    let fresh = null;
    for (const { id, person, lastMessage, unread } of items) {
      if (!lastMessage) continue;
      const isNew = lastMessage.id > (announced.current.get(id) || 0);
      if (isNew) announced.current.set(id, lastMessage.id);
      if (!first && isNew && !lastMessage.fromMe && unread > 0 && (!fresh || lastMessage.id > fresh.message.id)) fresh = { person, message: lastMessage };
    }
    if (!fresh) return;
    playChatSound(fresh.message.id);
    if (isOpen(fresh.person.id)) return;
    clearTimeout(peekTimer.current);
    setPeek(fresh);
    peekTimer.current = setTimeout(() => setPeek(null), 9000);
  }, [items, loaded, isOpen]);
  useEffect(() => () => clearTimeout(peekTimer.current), []);

  if (!enabled || !dock.mounted) return null;

  const onlineCount = items.filter((item) => item.person.online).length;
  const badge = unreadTotal > 0 && <span className="spx-dock__badge" aria-hidden="true">{unreadTotal > 99 ? "99+" : unreadTotal}</span>;

  const list = (
    <section className="spx-dock__list spx-chat-list" id="spx-dock-list" aria-label={t.title}>
      <ConversationList
        items={items}
        loaded={loaded}
        error={error}
        locale={locale}
        viewerRole={user.role}
        onSelect={(item) => openPerson(item.person.id)}
        header={(
          <>
            <h2>{t.title}</h2>
            <button
              type="button"
              className="spx-dock__icon"
              onClick={() => { setChatSound(!sound); setSound(!sound); }}
              aria-pressed={sound}
              aria-label={sound ? t.soundOn : t.soundOff}
              title={sound ? t.soundOn : t.soundOff}
            >
              {sound ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
            </button>
            <Link className="spx-dock__icon" href={messagesHref(locale)} onClick={() => chatDock.setList(false)} aria-label={t.openAll} title={t.openAll}>
              <Maximize2 size={17} aria-hidden="true" />
            </Link>
            {phone && (
              <button type="button" className="spx-dock__icon" onClick={() => chatDock.setList(false)} aria-label={t.close}>
                <X size={20} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      />
      {!impersonating && <DeviceAlertsPrompt userId={user.id} locale={locale} />}
      {support && (
        <button type="button" className="spx-dock__support" onClick={() => { chatDock.setList(false); support.open(); }}>
          <span><LifeBuoy size={20} aria-hidden="true" /></span>
          <span>
            <strong>{t.support}</strong>
            <small>{t.supportHint}</small>
          </span>
          {support.unread > 0 && <span className="spx-dock__badge">{support.unread > 9 ? "9+" : support.unread}</span>}
        </button>
      )}
    </section>
  );

  const thread = (w) => {
    const item = items.find((i) => i.person.id === w.personId);
    if (!item) return null;
    const close = () => chatDock.close(w.personId);
    const actions = (
      <>
        {!phone && (
          <button type="button" className="spx-dock__icon" onClick={() => chatDock.minimize(w.personId)} aria-label={t.minimize} title={t.minimize}>
            <Minus size={18} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="spx-dock__icon" onClick={() => { close(); if (phone) chatDock.setList(false); }} aria-label={t.close} title={t.close}>
          <X size={18} aria-hidden="true" />
        </button>
      </>
    );
    return (
      <div
        key={w.personId}
        className={`spx-dock__window${w.minimized && !phone ? " is-minimized" : ""}`}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || phone) return;
          close();
          launcherRef.current?.focus();
        }}
      >
        {w.minimized && !phone ? (
          <div className="spx-dock__tab">
            <button type="button" onClick={() => chatDock.open(w.personId)} aria-expanded="false">
              <ChatAvatar person={item.person} size={28} presence locale={locale} />
              <strong dir="auto">{item.person.name || "—"}</strong>
              {item.unread > 0 && <span className="spx-dock__badge">{item.unread > 99 ? "99+" : item.unread}</span>}
            </button>
            <button type="button" className="spx-dock__icon" onClick={close} aria-label={t.close}><X size={16} aria-hidden="true" /></button>
          </div>
        ) : (
          <ChatThread
            compact
            locale={locale}
            item={item}
            viewerId={user.id}
            viewerRole={user.role}
            impersonating={impersonating}
            aboutSessionId={w.sessionId}
            focusKey={w.focus}
            headerActions={actions}
            onHeaderClick={phone ? undefined : () => chatDock.minimize(w.personId)}
            onBack={phone ? () => { close(); chatDock.setList(true); } : undefined}
            onConversationStarted={(id) => conversationStarted(w.personId, id)}
            onListUpdate={updateItem}
          />
        )}
      </div>
    );
  };

  const peekCard = peek && (
    <div className="spx-dock__peek" role="status">
      <button type="button" onClick={() => openPerson(peek.person.id)}>
        <ChatAvatar person={peek.person} size={40} presence locale={locale} />
        <span>
          <strong dir="auto">{peek.person?.name || t.newMessageFrom("")}</strong>
          <span dir="auto">{lastMessageLine(peek.message, locale)}</span>
        </span>
      </button>
      <button type="button" className="spx-dock__icon" onClick={() => setPeek(null)} aria-label={t.close}><X size={16} aria-hidden="true" /></button>
    </div>
  );

  if (phone) {
    return (
      <div className={`spx-dock is-phone${hideOnPhone ? " is-off" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"}>
        {phoneOpen ? (
          <div className="spx-dock__screen">{shown.length ? thread(shown[0]) || <p className="spx-chat-page__status">{t.loading}</p> : list}</div>
        ) : (
          <>
            {peekCard}
            <button type="button" className="spx-dock__fab" onClick={() => chatDock.setList(true)} aria-label={t.iconLabel(unreadTotal)}>
              <MessageCircle size={25} aria-hidden="true" />
              {badge}
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="spx-dock" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="spx-dock__home">
        {!dock.listOpen && peekCard}
        {dock.listOpen && list}
        <button
          type="button"
          ref={launcherRef}
          className={`spx-dock__bar${unreadTotal > 0 ? " has-unread" : ""}`}
          onClick={chatDock.toggleList}
          aria-expanded={dock.listOpen}
          aria-controls="spx-dock-list"
          aria-label={t.iconLabel(unreadTotal)}
        >
          <MessageCircle size={20} aria-hidden="true" />
          <strong>{t.title}</strong>
          {badge}
          {onlineCount > 0 && <span className="spx-dock__online">{t.onlineCount(onlineCount)}</span>}
          {dock.listOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />}
        </button>
      </div>
      {shown.map(thread)}
    </div>
  );
}
