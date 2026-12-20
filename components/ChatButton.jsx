"use client";

// The Messages icon beside the bell: trainers and learners who have a booking
// together message each other here. Opens /dashboard/messages.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import useChatUnread, { bumpChatUnread, refreshChatUnread } from "@/hooks/useChatUnread";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { useToast } from "@/components/ToastProvider";
import { chatCopy, messagesHref } from "@/lib/chat";

// Desktop and mobile headers are both mounted: show each message's toast once.
const toasted = new Set();

/** @param {{ locale?: string, onNavigate?: () => void }} props */
export default function ChatButton({ locale = "en", onNavigate }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || "";
  const { toast } = useToast();
  const { enabled, unreadTotal } = useChatUnread(Boolean(user));
  const t = chatCopy(locale);
  const onMessagesPage = /\/dashboard\/messages(\/|$)/.test(pathname);

  useNotificationStream({
    enabled: Boolean(user) && enabled,
    events: ["chat"],
    onEvent: (payload, name) => {
      if (name !== "chat") return;
      if (payload?.kind === "read") {
        refreshChatUnread();
        return;
      }
      if (payload?.kind !== "message" || payload.message?.fromMe) return;
      const id = payload.message?.id;
      if (!id || toasted.has(id)) return;
      toasted.add(id);
      if (toasted.size > 200) toasted.delete(toasted.values().next().value);
      // The Messages page marks it read itself when that conversation is open.
      if (onMessagesPage) {
        refreshChatUnread();
        return;
      }
      bumpChatUnread(1);
      toast.info(t.newMessageFrom(payload.person?.name || t.yourTrainer), {
        duration: 8000,
        actionLabel: t.open,
        onAction: () => router.push(messagesHref(locale, { c: payload.conversationId })),
      });
    },
  });

  if (!user || !enabled) return null;

  return (
    <div className="spx-notif spx-chat-entry">
      <Link
        href={messagesHref(locale)}
        className={`spx-notif__btn spx-chat-entry__btn${onMessagesPage ? " is-open" : ""}`}
        aria-label={t.iconLabel(unreadTotal)}
        title={t.title}
        onClick={onNavigate}
      >
        <MessageCircle size={20} aria-hidden="true" />
        {unreadTotal > 0 && (
          <span className="spx-notif__badge" aria-hidden="true">
            {unreadTotal > 9 ? "9+" : unreadTotal}
          </span>
        )}
      </Link>
    </div>
  );
}
