import { notFound } from "next/navigation";
import { ChatHeader } from "@/components/chat/chat-header";
import { Conversation } from "@/components/chat/conversation/conversation";
import { threadGroups } from "@/components/chat/data";

// Saved chat. Unknown IDs show the 404 page.
// Sample data for now; later this becomes a database lookup scoped to the signed-in user.
export default async function ChatPage({
  params,
}: PageProps<"/chat/[chatId]">) {
  const { chatId } = await params;
  const exists = threadGroups.some((group) =>
    group.threads.some((thread) => thread.id === chatId),
  );
  if (!exists) notFound();

  return (
    <>
      <ChatHeader />
      <Conversation />
    </>
  );
}
