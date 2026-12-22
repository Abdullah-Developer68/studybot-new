import "server-only";
import type { FilePart, ModelMessage, TextPart } from "ai";
import type { files } from "@/drizzle/schema";
import { fileKindFromKind } from "@/lib/file-kinds";
import { downloadUserFile } from "@/lib/storage";
import type { ChatCommand } from "@/types/chat";
import type { ModelInput } from "@/types/model";

type HistoryMessage = {
  id: string | null;
  role: "user" | "assistant";
  text: string;
};

type StoredFile = Pick<
  typeof files.$inferSelect,
  "id" | "messageId" | "kind" | "name" | "r2Key" | "extractedText"
>;

// The words of a stored message
export function messageText(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return (parts as Array<{ type?: string; text?: string }>)
    .filter((p) => p?.type === "text" && typeof p.text === "string" && p.text)
    .map((p) => p.text)
    .join("\n\n")
    .trim();
}

// What a student's message asked to use, so it can be answered again the same way
export function requestOf(message: {
  parts: unknown;
  skillId: string | null;
}): {
  skillId: string | null;
  templateId: string | null;
  command: ChatCommand | null;
} {
  const parts = Array.isArray(message.parts)
    ? (message.parts as Array<{
        type?: string;
        templateId?: string;
        command?: string;
      }>)
    : [];
  return {
    skillId: message.skillId ?? null,
    templateId: parts.find((p) => p?.type === "template")?.templateId ?? null,
    command: parts.some(
      (p) => p?.type === "command" && p.command === "assignment",
    )
      ? "assignment"
      : null,
  };
}

// Per-file cap on Markdown sent to the model
const MAX_FILE_TEXT_CHARS = 40_000;

const INPUT_FOR_CATEGORY = {
  pdf: "file",
  image: "image",
  audio: "audio",
  video: "video",
} as const satisfies Record<string, ModelInput>;

function fileAsText(file: StoredFile, category: string): string {
  if (file.extractedText) {
    return `--- File: ${file.name} ---\n${file.extractedText.slice(0, MAX_FILE_TEXT_CHARS)}`;
  }
  return `[The student attached the ${category} file "${file.name}", but this model can't open ${category} files.]`;
}

// Builds model messages from chat history. Raw files go only to models that list that input type;
// other models get the file's Markdown or a short note. Downloads are shared across model attempts.
export function createChatMessageBuilder(
  history: HistoryMessage[],
  attachedFiles: StoredFile[],
) {
  const filesByMessage = new Map<string, StoredFile[]>();
  for (const file of attachedFiles) {
    if (!file.messageId) continue;
    const list = filesByMessage.get(file.messageId) ?? [];
    list.push(file);
    filesByMessage.set(file.messageId, list);
  }

  const downloads = new Map<string, Promise<Uint8Array | null>>();
  const download = (path: string) => {
    let pending = downloads.get(path);
    if (!pending) {
      pending = downloadUserFile(path).catch((err) => {
        console.error(`[chat-messages] download failed for ${path}:`, err);
        return null;
      });
      downloads.set(path, pending);
    }
    return pending;
  };

  // Raw-file input types this history needs, so the route can try capable models first
  const inputsNeeded = new Set<ModelInput>();
  for (const file of attachedFiles) {
    const category = fileKindFromKind(file.kind)?.category;
    if (file.messageId && category && category !== "document") {
      inputsNeeded.add(INPUT_FOR_CATEGORY[category]);
    }
  }

  async function build(
    inputs: ReadonlySet<ModelInput>,
  ): Promise<{ messages: ModelMessage[]; sendsFiles: boolean }> {
    let sendsFiles = false;
    const messages: ModelMessage[] = [];

    for (const msg of history) {
      const msgFiles = msg.id ? (filesByMessage.get(msg.id) ?? []) : [];
      if (msg.role === "assistant" || msgFiles.length === 0) {
        messages.push({ role: msg.role, content: msg.text });
        continue;
      }

      const content: Array<TextPart | FilePart> = [
        { type: "text", text: msg.text },
      ];
      for (const file of msgFiles) {
        const spec = fileKindFromKind(file.kind);
        const category = spec?.category ?? "document";

        if (spec && category !== "document") {
          const input = INPUT_FOR_CATEGORY[category];
          if (inputs.has(input)) {
            const bytes = await download(file.r2Key);
            if (bytes) {
              content.push({
                type: "file",
                data: bytes,
                mediaType: spec.mediaType,
                filename: file.name,
              });
              sendsFiles = true;
              continue;
            }
          }
        }
        content.push({ type: "text", text: fileAsText(file, category) });
      }
      messages.push({ role: "user", content });
    }

    return { messages, sendsFiles };
  }

  return { build, inputsNeeded };
}
