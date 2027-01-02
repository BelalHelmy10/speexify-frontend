"use client";

// Admins: every trainer–learner conversation, read-only. Each conversation an
// admin opens is recorded (who looked, when).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Eye, RefreshCw, Search } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import { chatApi, chatError, listTime } from "@/lib/chat";
import MessageBubbles, { ChatAvatar } from "@/components/chat/MessageBubbles";
import AdminAccessFallback from "../components/AdminAccessFallback";
import "@/styles/chat.scss";
import LearnerLink from "@/components/admin/LearnerLink";

export default function AdminMessagesPage() {
  const pathname = usePathname() || "";
  const prefix = pathname.startsWith("/ar") ? "/ar" : "";
  const { user, checking } = useAuth();
  const isAdmin = user?.role === "admin" && !user?._impersonating;
  const [query, setQuery] = useState("");
  const [list, setList] = useState({ items: [], nextCursor: null, loaded: false, error: "" });
  const [selected, setSelected] = useState(null);
  const [thread, setThread] = useState({ items: [], hasMore: false, loading: false, error: "" });
  const searchTimer = useRef(null);

  const loadList = useCallback(async (q, cursor = null) => {
    try {
      const data = await chatApi.adminConversations({ q: q || undefined, cursor: cursor || undefined });
      setList((current) => ({
        items: cursor ? [...current.items, ...data.items] : data.items,
        nextCursor: data.nextCursor,
        loaded: true,
        error: "",
      }));
    } catch (error) {
      setList((current) => ({ ...current, loaded: true, error: chatError(error) }));
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return undefined;
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => loadList(query), query ? 300 : 0);
    return () => clearTimeout(searchTimer.current);
  }, [isAdmin, query, loadList]);

  const open = async (conversation) => {
    setSelected(conversation);
    setThread({ items: [], hasMore: false, loading: true, error: "" });
    try {
      const data = await chatApi.adminMessages(conversation.id);
      setThread({ items: data.items, hasMore: data.hasMore, loading: false, error: "" });
    } catch (error) {
      setThread({ items: [], hasMore: false, loading: false, error: chatError(error) });
    }
  };

  const loadOlder = async () => {
    const firstId = thread.items[0]?.id;
    if (!selected || !firstId) return;
    try {
      const data = await chatApi.adminMessages(selected.id, { before: firstId });
      setThread((current) => ({ ...current, items: [...data.items, ...current.items], hasMore: data.hasMore }));
    } catch (error) {
      setThread((current) => ({ ...current, error: chatError(error) }));
    }
  };

  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;

  const nameOf = (id) => (id === selected?.teacher?.id ? selected.teacher.name : id === selected?.learner?.id ? selected.learner.name : "—");

  return (
    <main className={`spx-chat-page spx-chat-admin${selected ? " has-selection" : ""}`} dir="ltr">
      <div className="spx-chat-admin__top">
        <Link href={`${prefix}/admin`} className="spx-chat-admin__back">
          <ArrowLeft size={16} aria-hidden="true" /> Admin
        </Link>
        <h1>Trainer–learner messages</h1>
        <p>
          <Eye size={14} aria-hidden="true" /> Read-only. Each conversation you open is recorded in the audit log.
        </p>
      </div>
      <div className="spx-chat-page__shell">
        <aside className="spx-chat-list" aria-label="Conversations">
          <header className="spx-chat-list__header">
            <label className="spx-chat-list__search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Trainer or learner name or email"
                aria-label="Search conversations"
              />
            </label>
            <button type="button" className="spx-chat-admin__refresh" onClick={() => loadList(query)} aria-label="Refresh">
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </header>
          {!list.loaded ? (
            <p className="spx-chat-page__status">Loading…</p>
          ) : list.error ? (
            <p className="spx-chat-page__status is-error">{list.error}</p>
          ) : !list.items.length ? (
            <p className="spx-chat-page__status">{query ? "No conversations match." : "No messages yet."}</p>
          ) : (
            <ul className="spx-chat-list__items">
              {list.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`spx-chat-list__item${selected?.id === item.id ? " is-active" : ""}`}
                    onClick={() => open(item)}
                  >
                    <ChatAvatar person={item.teacher} size={40} />
                    <span className="spx-chat-list__text">
                      <span className="spx-chat-list__row">
                        <strong>{item.teacher?.name || "Trainer"} ↔ {item.learner?.name || "Learner"}</strong>
                        {item.lastMessageAt && <time dateTime={item.lastMessageAt}>{listTime(item.lastMessageAt)}</time>}
                      </span>
                      <span className="spx-chat-list__row">
                        <span className="spx-chat-list__preview" dir="auto">
                          {item.lastMessage ? item.lastMessage.body : "No messages yet"}
                        </span>
                        <span className="spx-chat-admin__count">{item.messageCount}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {list.nextCursor && (
                <li>
                  <button type="button" className="spx-chat-thread__older" onClick={() => loadList(query, list.nextCursor)}>
                    Load more
                  </button>
                </li>
              )}
            </ul>
          )}
        </aside>

        <div className="spx-chat-page__pane">
          {selected ? (
            <section className="spx-chat-thread">
              <header className="spx-chat-thread__header">
                <button type="button" className="spx-chat-thread__back" onClick={() => setSelected(null)} aria-label="Back">
                  <ArrowLeft size={20} aria-hidden="true" />
                </button>
                <div className="spx-chat-thread__who">
                  <strong>
                    {selected.teacher?.name} (trainer) ↔ <LearnerLink id={selected.learner?.id}>{selected.learner?.name || "Learner"}</LearnerLink> (learner)
                  </strong>
                  <span>
                    {selected.teacher?.email} · {selected.learner?.email}
                  </span>
                </div>
              </header>
              <div className="spx-chat-thread__scroll">
                {thread.hasMore && (
                  <button type="button" className="spx-chat-thread__older" onClick={loadOlder}>
                    Load earlier messages
                  </button>
                )}
                {thread.loading ? (
                  <p className="spx-chat-thread__status">Loading…</p>
                ) : thread.error ? (
                  <p className="spx-chat-thread__status is-error">{thread.error}</p>
                ) : !thread.items.length ? (
                  <p className="spx-chat-thread__status">No messages yet.</p>
                ) : (
                  <MessageBubbles
                    items={thread.items}
                    isMine={(m) => m.senderId === selected.learner?.id}
                    senderLabel={(m, grouped) => (grouped ? null : nameOf(m.senderId))}
                    showStatus={false}
                  />
                )}
              </div>
            </section>
          ) : (
            <div className="spx-chat-page__pick">
              <h2>Pick a conversation</h2>
              <p>Trainers&apos; messages show on the left, learners&apos; on the right.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
