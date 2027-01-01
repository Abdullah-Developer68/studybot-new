import { notFound } from "next/navigation";
import { z } from "zod";
import { ChatHeader } from "@/components/chat/chat-header";
import { Conversation } from "@/components/chat/conversation/conversation";
import { requireSession } from "@/lib/auth-server";
import { getChat } from "@/lib/chat/store";

// Saved chat. Unknown IDs, and chats of other users, show the 404 page.
export default async function ChatPage({
  params,
}: PageProps<"/chat/[chatId]">) {
  const [{ chatId }, { user }] = await Promise.all([params, requireSession()]);
  const id = z.uuid().safeParse(chatId);
  if (!id.success || !(await getChat(user.id, id.data))) notFound();

  return (
    <>
      <ChatHeader />
      <Conversation />
    </>
  );
}
