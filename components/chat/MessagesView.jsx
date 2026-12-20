"use client";

// The Messages page: conversations on the left (or full screen on a phone),
// the open conversation on the right. Address: ?c=<conversation> or
// ?with=<person>&session=<session> (from a session card).
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, Search } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { refreshChatUnread } from "@/hooks/useChatUnread";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { chatApi, chatCopy, chatError, listTime, messagesHref, sessionLabel } from "@/lib/chat";
import ChatThread from "./ChatThread";
import { ChatAvatar } from "./MessageBubbles";

const keyOf = (item) => (item.id ? `c${item.id}` : `p${item.person.id}`);
const positiveInt = (value) => (/^[1-9]\d{0,9}$/.test(String(value || "")) ? Number(value) : null);

export default function MessagesView() {
  const pathname = usePathname() || "";
  const locale = pathname.startsWith("/ar") ? "ar" : "en";
  const t = chatCopy(locale);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, status } = useAuth();
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [clickedKey, setClickedKey] = useState(undefined);
  const impersonating = Boolean(user?._impersonating);
  const role = user?.role;

  const wantedConversation = positiveInt(searchParams.get("c"));
  const wantedPerson = positiveInt(searchParams.get("with"));
  const aboutSessionId = positiveInt(searchParams.get("session"));

  useEffect(() => {
    if (status === "unauthenticated") router.replace(`/login?next=${encodeURIComponent(messagesHref(locale))}`);
  }, [status, router, locale]);

  const load = useCallback(async () => {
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
    if (!user) return undefined;
    load();
    return setVisibleInterval(load, 60000);
  }, [user, load]);

  // The open conversation follows the address. A click shows at once and
  // holds until the address catches up with it.
  const addressKey = wantedConversation
    ? `c${wantedConversation}`
    : wantedPerson
      ? (() => {
          const match = items.find((item) => item.person.id === wantedPerson);
          return match ? keyOf(match) : null;
        })()
      : null;
  useEffect(() => {
    setClickedKey(undefined);
  }, [wantedConversation, wantedPerson]);
  const selectedKey = clickedKey !== undefined ? clickedKey : addressKey;

  const select = (item) => {
    setClickedKey(keyOf(item));
    router.replace(messagesHref(locale, item.id ? { c: item.id } : { with: item.person.id }), { scroll: false });
  };

  const back = () => {
    setClickedKey(null);
    router.replace(messagesHref(locale), { scroll: false });
  };

  const updateItem = useCallback((conversationId, patch) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === conversationId);
      if (index < 0) return current;
      const { moveToTop, ...rest } = patch;
      const next = { ...current[index], ...rest };
      const others = current.filter((_, i) => i !== index);
      return moveToTop ? [next, ...others] : current.map((item, i) => (i === index ? next : item));
    });
  }, []);

  const conversationStarted = useCallback((personId, conversationId) => {
    setItems((current) => current.map((item) => (item.person.id === personId && !item.id ? { ...item, id: conversationId } : item)));
    setClickedKey(`c${conversationId}`);
    router.replace(messagesHref(locale, { c: conversationId }), { scroll: false });
  }, [locale, router]);

  // Live: move the conversation to the top with its newest message.
  useNotificationStream({
    enabled: Boolean(user),
    events: ["chat"],
    onEvent: (payload, name) => {
      if (name !== "chat" || payload?.kind !== "message" || !payload.message) return;
      const known = items.some((item) => item.id === payload.conversationId);
      if (!known) {
        load();
        return;
      }
      const isOpen = selectedKey === `c${payload.conversationId}`;
      setItems((current) => {
        const index = current.findIndex((item) => item.id === payload.conversationId);
        if (index < 0) return current;
        const item = current[index];
        const next = {
          ...item,
          lastMessage: { id: payload.message.id, body: payload.message.body, fromMe: payload.message.fromMe, createdAt: payload.message.createdAt },
          unread: payload.message.fromMe || isOpen ? item.unread : (item.unread || 0) + 1,
        };
        return [next, ...current.filter((_, i) => i !== index)];
      });
      if (!isOpen) refreshChatUnread();
    },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((item) => String(item.person?.name || "").toLowerCase().includes(q)) : items;
  }, [items, query]);

  const selected = items.find((item) => keyOf(item) === selectedKey) || null;

  if (!user) {
    return <main className="spx-chat-page"><p className="spx-chat-page__status">{t.loading}</p></main>;
  }

  return (
    <main className={`spx-chat-page${selected ? " has-selection" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="spx-chat-page__shell">
        <aside className="spx-chat-list" aria-label={t.title}>
          <header className="spx-chat-list__header">
            <h1>{t.title}</h1>
            {items.length > 6 && (
              <label className="spx-chat-list__search">
                <Search size={16} aria-hidden="true" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} />
              </label>
            )}
          </header>

          {!loaded ? (
            <p className="spx-chat-page__status">{t.loading}</p>
          ) : error && !items.length ? (
            <p className="spx-chat-page__status is-error">{error}</p>
          ) : !items.length ? (
            <div className="spx-chat-list__empty">
              <MessageCircle size={32} aria-hidden="true" />
              <h2>{t.emptyTitle}</h2>
              <p>{role === "teacher" ? t.emptyTeacher : t.emptyLearner}</p>
            </div>
          ) : (
            <ul className="spx-chat-list__items">
              {filtered.map((item) => {
                const key = keyOf(item);
                const session = item.nextSession || item.lastSession;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={`spx-chat-list__item${key === selectedKey ? " is-active" : ""}${item.unread ? " is-unread" : ""}`}
                      onClick={() => select(item)}
                      aria-current={key === selectedKey ? "true" : undefined}
                    >
                      <ChatAvatar person={item.person} size={44} />
                      <span className="spx-chat-list__text">
                        <span className="spx-chat-list__row">
                          <strong dir="auto">{item.person?.name || "—"}</strong>
                          {item.lastMessage && <time dateTime={item.lastMessage.createdAt}>{listTime(item.lastMessage.createdAt, locale)}</time>}
                        </span>
                        <span className="spx-chat-list__row">
                          <span className="spx-chat-list__preview" dir="auto">
                            {item.lastMessage
                              ? `${item.lastMessage.fromMe ? `${t.you}: ` : ""}${item.lastMessage.body}`
                              : session
                                ? `${item.nextSession ? t.nextSession : t.lastSession}: ${sessionLabel(session, locale)}`
                                : t.sayHello}
                          </span>
                          {item.unread > 0 && <span className="spx-chat-list__unread">{item.unread > 99 ? "99+" : item.unread}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <div className="spx-chat-page__pane">
          {selected ? (
            <ChatThread
              key={selected.person.id}
              locale={locale}
              item={selected}
              viewerRole={role}
              impersonating={impersonating}
              aboutSessionId={wantedPerson === selected.person.id || wantedConversation === selected.id ? aboutSessionId : null}
              onBack={back}
              onConversationStarted={(id) => conversationStarted(selected.person.id, id)}
              onListUpdate={updateItem}
            />
          ) : (
            <div className="spx-chat-page__pick">
              <MessageCircle size={40} aria-hidden="true" />
              <h2>{t.pickTitle}</h2>
              <p>{t.pickBody}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
