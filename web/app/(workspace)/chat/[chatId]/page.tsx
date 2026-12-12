import { ChatHeader } from "@/components/chat/chat-header";
import { Conversation } from "@/components/chat/conversation/conversation";

// Saved chat screen backed by Postgres via /api/chats/[chatId]
export default function ChatPage() {
  return (
    <>
      <ChatHeader />
      <Conversation />
    </>
  );
}
