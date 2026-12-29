"use client";

// The Messages page: conversations on the left (or full screen on a phone),
// the open conversation on the right. Address: ?c=<conversation> or
// ?with=<person>&session=<session> (from a session card).
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageCircle } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import useChatUnread from "@/hooks/useChatUnread";
import useConversations from "@/hooks/useConversations";
import { chatCopy, messagesHref } from "@/lib/chat";
import ChatThread from "./ChatThread";
import ConversationList, { keyOf } from "./ConversationList";

const positiveInt = (value) => (/^[1-9]\d{0,9}$/.test(String(value || "")) ? Number(value) : null);

export default function MessagesView() {
  const pathname = usePathname() || "";
  const locale = pathname.startsWith("/ar") ? "ar" : "en";
  const t = chatCopy(locale);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, status } = useAuth();
  const { items, loaded, error, updateItem, conversationStarted } = useConversations({ enabled: Boolean(user), locale });
  // Also what shows this person as online while the page is open.
  useChatUnread(Boolean(user));
  const [clickedKey, setClickedKey] = useState(undefined);
  const impersonating = Boolean(user?._impersonating);
  const role = user?.role;

  const wantedConversation = positiveInt(searchParams.get("c"));
  const wantedPerson = positiveInt(searchParams.get("with"));
  const aboutSessionId = positiveInt(searchParams.get("session"));

  useEffect(() => {
    if (status === "unauthenticated") router.replace(`/login?next=${encodeURIComponent(messagesHref(locale))}`);
  }, [status, router, locale]);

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

  const started = useCallback((personId, conversationId) => {
    conversationStarted(personId, conversationId);
    setClickedKey(`c${conversationId}`);
    router.replace(messagesHref(locale, { c: conversationId }), { scroll: false });
  }, [conversationStarted, locale, router]);

  const selected = items.find((item) => keyOf(item) === selectedKey) || null;
  // A link from an email or phone, opened in a browser signed in as someone else.
  const otherAccount = loaded && !error && wantedConversation && !items.some((item) => item.id === wantedConversation);

  if (!user) {
    return <main className="spx-chat-page"><p className="spx-chat-page__status">{t.loading}</p></main>;
  }

  return (
    <main className={`spx-chat-page${selected ? " has-selection" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="spx-chat-page__shell">
        <aside className="spx-chat-list" aria-label={t.title}>
          <ConversationList
            items={items}
            loaded={loaded}
            error={error}
            locale={locale}
            viewerRole={role}
            selectedKey={selectedKey}
            onSelect={select}
            header={(
              <>
                <h1>{t.title}</h1>
                {otherAccount && <p className="spx-chat-list__notice" role="status">{t.otherAccount(user.name || user.email)}</p>}
              </>
            )}
          />
        </aside>

        <div className="spx-chat-page__pane">
          {selected ? (
            <ChatThread
              key={selected.person.id}
              locale={locale}
              item={selected}
              viewerId={user.id}
              viewerRole={role}
              impersonating={impersonating}
              aboutSessionId={wantedPerson === selected.person.id || wantedConversation === selected.id ? aboutSessionId : null}
              onBack={back}
              onConversationStarted={(id) => started(selected.person.id, id)}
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
