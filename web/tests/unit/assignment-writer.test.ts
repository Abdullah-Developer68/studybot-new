// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  wholeParagraphs,
  wordTargetIn,
  writerPrompt,
} from "@/lib/assignment-writer";
import { requestOf } from "@/lib/chat-messages";

vi.mock("@/drizzle", () => ({ db: {} }));

describe("assignment command", () => {
  it.each([
    ["Write about 350 words on tides", 350],
    ["a 1,500-word essay", 1500],
    ["800-1000 words please", 1000],
    ["Explain 3 words", null],
    ["Summarise World War 2", null],
  ])("reads the length from %j", (text, words) => {
    expect(wordTargetIn(text)).toBe(words);
  });

  it("tells the model about the template and the length", () => {
    const prompt = writerPrompt({
      request: "Pendulum lab, 600 words",
      template: { name: "Lab report", outline: "## Aim\n\nWhat it measures." },
    });
    expect(prompt).toContain('template "Lab report"');
    expect(prompt).toContain("## Aim");
    expect(prompt).toContain("about 600 words");
  });

  it("continues after the last whole paragraph", () => {
    expect(wholeParagraphs("One.\n\nTwo is cut o")).toBe("One.");
    expect(wholeParagraphs("Only part of one")).toBe("");
  });

  it("remembers what a message asked to use", () => {
    const parts = [
      { type: "text", text: "Tides" },
      { type: "template", templateId: "t1", templateName: "APA" },
      { type: "command", command: "assignment" },
    ];
    expect(requestOf({ parts, skillId: "s1" })).toEqual({
      skillId: "s1",
      templateId: "t1",
      command: "assignment",
    });
    expect(requestOf({ parts: null, skillId: null })).toEqual({
      skillId: null,
      templateId: null,
      command: null,
    });
  });
});
