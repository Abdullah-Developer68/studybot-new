import { ChatHeader } from "@/components/chat/chat-header";
import { NewChat } from "@/components/chat/new-chat/new-chat";

// New chat: greeting and input
export default function NewChatPage() {
  return (
    <>
      <ChatHeader />
      <NewChat />
    </>
  );
}
