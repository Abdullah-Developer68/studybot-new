import "server-only";
import { createAssignment, EMPTY_DOC } from "@/lib/assignment-docs";
import { cleanModelMarkdown, toModelText } from "@/lib/editor/edit-doc";
import {
  jsonToMarkdown,
  markdownToJson,
  withMarkdown,
} from "@/lib/editor/markdown-doc";
import { splitOutline } from "@/lib/export/front-matter";
import { type LoadedTemplate, loadTemplate } from "@/lib/export/load";
import { inlineText } from "@/lib/layout/units";
import { openTemplate } from "@/lib/template-docx";
import { countDocWords } from "@/lib/word-count";

// The "@Assignment" command: what the model is told, and saving what it wrote

const MAX_OUTLINE = 8000;
const MAX_TITLE = 160;

// Shorter answers are questions back to the student, not an assignment
const MIN_WORDS = 60;

// "1,500 words" or "800-1000 words" in the student's request
export function wordTargetIn(text: string): number | null {
  const found = text.match(/(\d{1,2}[,.]\d{3}|\d{3,5})[\s-]*words?\b/i);
  const count = found ? Number(found[1].replace(/[,.]/g, "")) : 0;
  return count >= 100 && count <= 20_000 ? count : null;
}

// The sections of a template with the hints or example text in them
async function outlineOf(template: LoadedTemplate): Promise<string> {
  const { shell, body, data, addresses } = template;
  let sections = splitOutline(body.markdown ?? "").sections;
  if (shell) {
    if (body.hasContentSlot) return "";
    const opened = await openTemplate({
      template: shell,
      fieldData: data,
      addresses,
    });
    sections = opened.rest;
  }
  const markdown = jsonToMarkdown({ type: "doc", content: sections });
  return toModelText(markdown).text.slice(0, MAX_OUTLINE).trim();
}

export async function templateGuide(
  templateId: string,
  userId: string,
): Promise<{ name: string; outline: string } | null> {
  const template = await loadTemplate(templateId, userId, {
    title: "",
    course: null,
  });
  if (!template) return null;
  try {
    return { name: template.name, outline: await outlineOf(template) };
  } catch (err) {
    console.error(`[assignment-writer] outline of ${templateId} failed:`, err);
    return { name: template.name, outline: "" };
  }
}

export function writerPrompt(params: {
  request: string;
  template: { name: string; outline: string } | null;
}): string {
  const { request, template } = params;
  const words = wordTargetIn(request);
  const lines = [
    "You are StudyBot. The student used the Assignment command, so write the complete assignment they ask for.",
    "Answer with the assignment only, as Markdown. No greeting, no remarks before or after it, no code block around it.",
    "Rules:",
    "- The first line is a specific title as a level 1 heading (# Title). Sections are level 2 headings, parts of a section level 3.",
    "- Don't write a name, course, instructor, date, cover page, table of contents or page numbers. The template adds those.",
    "- Write full, connected paragraphs. Use a list or a table only where it helps the reader.",
    "- Write formulas as plain text with Unicode signs, such as E = ½mv² or CO₂. Never use LaTeX or dollar signs.",
    words
      ? `- Write about ${words} words.`
      : "- Keep to the length the task asks for, or about 1000 words when it names none.",
    "- Never make up sources, quotes, data or measurements. Cite only works you are certain exist. Where the student has to add something, write a short note in square brackets, such as [add source] or [your measurement].",
    "- When neither the request nor the conversation says what the assignment is about, answer with one short question instead, without a heading.",
  ];
  if (template?.outline) {
    lines.push(
      `The assignment goes into the template "${template.name}". Use its sections with the same headings, in the same order. The text under them is a hint or an example: replace it with real content and leave out anything in {{double braces}}.`,
      `<template>\n${template.outline}\n</template>`,
    );
  } else if (template) {
    lines.push(
      `The assignment goes into the template "${template.name}", which sets the pages. Choose fitting sections yourself.`,
    );
  }
  return lines.join("\n");
}

// Drops the unfinished last paragraph, so the rest can be written after a clean end
export function wholeParagraphs(markdown: string): string {
  const end = markdown.trimEnd().lastIndexOf("\n\n");
  return end > 0 ? markdown.slice(0, end) : "";
}

// Turns the model's answer into an assignment. Null when it wrote something else.
export async function saveWrittenAssignment(params: {
  answer: string;
  request: string;
  userId: string;
  chatId: string;
  course: string | null;
  templateId: string | null;
}): Promise<{ id: string } | null> {
  const { request, answer, ...rest } = params;
  const markdown = cleanModelMarkdown(answer);
  const nodes = markdownToJson(markdown).content ?? [];
  const headings = nodes.filter((n) => n.type === "heading");
  const words = countDocWords(withMarkdown(EMPTY_DOC, markdown));
  if (!headings.length || words < MIN_WORDS) return null;
  const own = headings.find((n) => n.attrs?.level === 1);
  const title = (own ? inlineText(own) : request).replace(/\s+/g, " ").trim();
  const { row } = await createAssignment({
    ...rest,
    title: title.slice(0, MAX_TITLE) || "Assignment",
    markdown,
    wordTarget: wordTargetIn(request),
  });
  return { id: row.id };
}
