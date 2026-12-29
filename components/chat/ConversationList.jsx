"use client";

// The people to message, newest conversation first, each with a green dot
// while they have Speexify open.
import { useMemo, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import { chatCopy, lastMessageLine, listTime, sessionLabel } from "@/lib/chat";
import { ChatAvatar } from "./MessageBubbles";

export const keyOf = (item) => (item.id ? `c${item.id}` : `p${item.person.id}`);

export default function ConversationList({ items, loaded, error, locale = "en", viewerRole, selectedKey = null, onSelect, header = null }) {
  const t = chatCopy(locale);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((item) => String(item.person?.name || "").toLowerCase().includes(q)) : items;
  }, [items, query]);

  return (
    <>
      <header className="spx-chat-list__header">
        {header}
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
          <p>{viewerRole === "teacher" ? t.emptyTeacher : t.emptyLearner}</p>
        </div>
      ) : (
        <ul className="spx-chat-list__items" data-lenis-prevent>
          {filtered.map((item) => {
            const key = keyOf(item);
            const session = item.nextSession || item.lastSession;
            return (
              <li key={key}>
                <button
                  type="button"
                  className={`spx-chat-list__item${key === selectedKey ? " is-active" : ""}${item.unread ? " is-unread" : ""}`}
                  onClick={() => onSelect(item)}
                  aria-current={key === selectedKey ? "true" : undefined}
                >
                  <ChatAvatar person={item.person} size={44} presence locale={locale} />
                  <span className="spx-chat-list__text">
                    <span className="spx-chat-list__row">
                      <strong dir="auto">{item.person?.name || "—"}</strong>
                      {item.lastMessage && <time dateTime={item.lastMessage.createdAt}>{listTime(item.lastMessage.createdAt, locale)}</time>}
                    </span>
                    <span className="spx-chat-list__row">
                      <span className="spx-chat-list__preview" dir="auto">
                        {item.lastMessage
                          ? lastMessageLine(item.lastMessage, locale)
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
    </>
  );
}
