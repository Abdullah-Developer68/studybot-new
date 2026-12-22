import type { JSONContent } from "@tiptap/core";
import { blocksToTiptapJson, tiptapJsonToBlocks } from "@/lib/tiptap-doc";
import type { AssignmentDoc } from "@/types/assignment";
import { createMarkdownManager } from "./document-schema";

let manager: ReturnType<typeof createMarkdownManager> | null = null;
let templateManager: ReturnType<typeof createMarkdownManager> | null = null;

function getManager(templateFields: boolean) {
  if (templateFields) {
    templateManager ??= createMarkdownManager({ templateFields: true });
    return templateManager;
  }
  manager ??= createMarkdownManager();
  return manager;
}

export function markdownToJson(
  markdown: string,
  options?: { templateFields?: boolean },
): JSONContent {
  const json = getManager(options?.templateFields ?? false).parse(markdown);
  return json.content?.length
    ? json
    : { type: "doc", content: [{ type: "paragraph" }] };
}

export function jsonToMarkdown(
  json: JSONContent,
  options?: { templateFields?: boolean },
): string {
  return (
    getManager(options?.templateFields ?? false)
      .serialize(json)
      // Empty lines at the very end hold nothing
      .replace(/(?:\s*&nbsp;)+\s*$/, "")
      .trim()
  );
}

// Markdown of a saved document. Older documents only hold editor JSON or plain blocks.
export function docMarkdown(doc: AssignmentDoc | null | undefined): string {
  if (typeof doc?.markdown === "string") return doc.markdown;
  const json = doc?.tiptapJson as JSONContent | undefined;
  if (json?.content?.length) return jsonToMarkdown(json);
  return jsonToMarkdown(blocksToTiptapJson(doc?.blocks ?? []));
}

// A document whose Markdown changed. Blocks are derived from it for scans and word counts.
export function withMarkdown(
  doc: AssignmentDoc,
  markdown: string,
): AssignmentDoc {
  const { tiptapJson: _legacy, ...rest } = doc;
  return {
    ...rest,
    markdown,
    blocks: tiptapJsonToBlocks(markdownToJson(markdown)),
  };
}

export function withJson(doc: AssignmentDoc, json: JSONContent): AssignmentDoc {
  return withMarkdown(doc, jsonToMarkdown(json));
}

// Markdown for a language model: no layout notes, blank-line markers or embedded image data
export function markdownForModel(markdown: string): string {
  return markdown
    .replace(/[ \t]*\{align=(?:center|right|justify)\}[ \t]*$/gm, "")
    .replace(/^<!-- cols [\d ]+ -->\n/gm, "")
    .replace(/^&nbsp;$/gm, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
