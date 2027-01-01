import { z } from "zod";
import { withSession } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { getChat, getMessages } from "@/lib/chat/store";
import { checkLimit, limiters } from "@/lib/rate-limit";
import type { ChatResponse } from "@/types/chat";

export const GET = withSession<RouteContext<"/api/chats/[chatId]">>(
  async (_req, ctx, { user }) => {
    const limited = await checkLimit(limiters.api, user.id);
    if (limited) return limited;

    const id = z.uuid().safeParse((await ctx.params).chatId);
    const chat = id.success ? await getChat(user.id, id.data) : undefined;
    if (!chat) return apiError(404, "NOT_FOUND", "This chat does not exist.");

    const body: ChatResponse = {
      id: chat.id,
      title: chat.title,
      updatedAt: chat.updatedAt.toISOString(),
      messages: await getMessages(chat.id),
    };
    return Response.json(body);
  },
);
