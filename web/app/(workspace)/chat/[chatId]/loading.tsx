import { ChatHeaderSkeleton } from "@/components/chat/chat-header";

// Suspense fallback while the chat ID is checked (params are request-time data with cacheComponents).
// Keeps the header frame in place so nothing jumps.
export default function ChatLoading() {
  return (
    <>
      <ChatHeaderSkeleton />
      <div className="flex-1" />
    </>
  );
}
