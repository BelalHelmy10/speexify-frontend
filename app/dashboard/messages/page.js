import { Suspense } from "react";
import MessagesView from "@/components/chat/MessagesView";
import "@/styles/chat.scss";

// Trainer–learner messages full page; the dock at the bottom has the same conversations.
export default function MessagesPage() {
  return (
    <Suspense fallback={<main className="spx-chat-page" />}>
      <MessagesView />
    </Suspense>
  );
}
