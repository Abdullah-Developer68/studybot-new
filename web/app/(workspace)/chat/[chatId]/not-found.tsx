import { ChatNotFound } from "@/components/chat/chat-not-found";

// Replaces Next's default 404 inside the workspace, which brings its own
// body colors and has no way back on phones
export default function ChatIdNotFound() {
  return <ChatNotFound />;
}
