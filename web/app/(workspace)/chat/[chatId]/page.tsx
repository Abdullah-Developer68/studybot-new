import { Suspense } from "react";
import { ChatHeader, ChatHeaderSkeleton } from "@/components/chat/chat-header";
import { Conversation } from "@/components/chat/conversation/conversation";

// Saved chat screen backed by Postgres via /api/chats/[chatId]
export default function ChatPage() {
  return (
    <Suspense fallback={<ChatHeaderSkeleton />}>
      <ChatHeader />
      <Conversation />
    </Suspense>
  );
}
