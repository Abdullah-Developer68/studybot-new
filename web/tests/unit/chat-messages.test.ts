// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDownload } = vi.hoisted(() => ({ mockDownload: vi.fn() }));

vi.mock("@/lib/storage", () => ({ downloadUserFile: mockDownload }));

import { createChatMessageBuilder } from "@/lib/chat-messages";

const MSG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const history = [{ id: MSG, role: "user" as const, text: "Explain these" }];

const files = [
  {
    id: "f1",
    messageId: MSG,
    kind: "pdf" as const,
    name: "slides.pdf",
    r2Key: "u/1/slides.pdf",
    extractedText: "# Slide 1\nThermodynamics",
  },
  {
    id: "f2",
    messageId: MSG,
    kind: "docx" as const,
    name: "notes.docx",
    r2Key: "u/2/notes.docx",
    extractedText: "## Notes\nEntropy rises",
  },
  {
    id: "f3",
    messageId: MSG,
    kind: "mp3" as const,
    name: "lecture.mp3",
    r2Key: "u/3/lecture.mp3",
    extractedText: null,
  },
];

describe("createChatMessageBuilder", () => {
  beforeEach(() => {
    mockDownload.mockReset();
    mockDownload.mockResolvedValue(new Uint8Array([1, 2, 3]));
  });

  it("sends raw PDF and audio to a model that accepts them, documents as Markdown", async () => {
    const { build } = createChatMessageBuilder(history, files);
    const { messages, sendsFiles } = await build(
      new Set(["file", "audio", "image", "video"]),
    );

    expect(sendsFiles).toBe(true);
    const content = messages[0].content as Array<Record<string, unknown>>;
    expect(content[0]).toEqual({ type: "text", text: "Explain these" });
    expect(content[1]).toMatchObject({
      type: "file",
      mediaType: "application/pdf",
      filename: "slides.pdf",
    });
    expect(content[2]).toMatchObject({ type: "text" });
    expect(content[2].text).toContain("Entropy rises");
    expect(content[3]).toMatchObject({ type: "file", mediaType: "audio/mpeg" });
  });

  it("falls back to Markdown or a note for a text-only model", async () => {
    const { build } = createChatMessageBuilder(history, files);
    const { messages, sendsFiles } = await build(new Set());

    expect(sendsFiles).toBe(false);
    expect(mockDownload).not.toHaveBeenCalled();
    const content = messages[0].content as Array<{
      type: string;
      text: string;
    }>;
    expect(content.every((p) => p.type === "text")).toBe(true);
    expect(content[1].text).toContain("Thermodynamics");
    expect(content[3].text).toContain("can't open audio files");
  });

  it("reports which raw-file inputs the history needs", () => {
    const { inputsNeeded } = createChatMessageBuilder(history, files);
    expect([...inputsNeeded].sort()).toEqual(["audio", "file"]);
  });

  it("downloads each file once across model attempts and survives a failed download", async () => {
    mockDownload.mockImplementation(async (path: string) => {
      if (path.endsWith(".mp3")) throw new Error("gone");
      return new Uint8Array([1]);
    });
    const { build } = createChatMessageBuilder(history, files);
    await build(new Set(["file", "audio"]));
    const { messages } = await build(new Set(["file", "audio"]));

    expect(mockDownload).toHaveBeenCalledTimes(2);
    const content = messages[0].content as Array<Record<string, unknown>>;
    expect(content[3]).toMatchObject({ type: "text" });
  });
});
