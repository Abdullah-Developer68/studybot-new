import type { ModelMessage, UIMessage } from "ai";
import { MAX_HISTORY_CHARS } from "./limits";

export type StoredMessage = {
  role: "user" | "assistant" | "system";
  parts: UIMessage["parts"];
};

// Only the written text; reasoning and step markers are left out
export function textOf(parts: UIMessage["parts"]) {
  return parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n")
    .trim();
}

// Keeps the newest messages that fit in the context budget, oldest first.
// Input is newest first, the way it is read from the database.
export function buildHistory(newestFirst: StoredMessage[]): ModelMessage[] {
  const kept: ModelMessage[] = [];
  let budget = MAX_HISTORY_CHARS;

  for (const { role, parts } of newestFirst) {
    const content = textOf(parts);
    if (role === "system" || !content) continue;
    budget -= content.length;
    if (budget < 0) break;
    kept.unshift({ role, content });
  }

  // Models expect a user message first
  while (kept[0]?.role === "assistant") kept.shift();
  return kept;
}

export function contextPercent(chars: number) {
  return Math.min(100, Math.ceil((chars / MAX_HISTORY_CHARS) * 100));
}

export function titleFrom(text: string) {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= 60 ? line : `${line.slice(0, 59).trimEnd()}…`;
}
