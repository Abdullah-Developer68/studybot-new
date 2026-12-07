"use client";

import { useParams } from "next/navigation";

// Open chat ID from the URL (/chat/[chatId]), or null on /chat and other screens.
// The URL is the source of truth, so this is read directly instead of copied into a store.
export function useActiveChatId() {
  const { chatId } = useParams<{ chatId?: string }>();
  return chatId ?? null;
}
