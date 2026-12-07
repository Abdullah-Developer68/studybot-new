import { ChatHeader } from "@/components/chat/chat-header";
import { NewChat } from "@/components/chat/new-chat/new-chat";

// New chat: greeting, input and suggestions
export default function NewChatPage() {
  return (
    <>
      <ChatHeader />
      <NewChat />
    </>
  );
}
