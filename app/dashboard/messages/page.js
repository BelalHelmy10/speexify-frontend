import { Suspense } from "react";
import MessagesView from "@/components/chat/MessagesView";
import "@/styles/chat.scss";

// Trainer–learner messages (the Messages icon beside the bell).
export default function MessagesPage() {
  return (
    <Suspense fallback={<main className="spx-chat-page" />}>
      <MessagesView />
    </Suspense>
  );
}
