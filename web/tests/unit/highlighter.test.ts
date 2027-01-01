import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledLanguages } from "shiki/langs";
import { highlightCode, loadHighlighter } from "@/lib/highlighter";

// Colours used in the first line of the code
async function coloursOf(code: string, language: string) {
  const lines = await highlightCode(code, language);
  const tokens = lines?.[0] as unknown as {
    props: { style: Record<string, string> };
  }[];
  return new Set(tokens.map((token) => token.props.style["--shiki-dark"]));
}

test("colours languages students use, including short names", async () => {
  const samples: [string, string][] = [
    ["zig", 'const std = @import("std");'],
    ["python", "def add(a, b): return a + 1"],
    ["py", "def add(a, b): return a + 1"],
    ["java", "public class Main { int x = 1; }"],
    ["c++", "int main() { return 0; }"],
    ["rust", "fn main() { let x = 1; }"],
    ["SQL", "SELECT name FROM users WHERE id = 1;"],
  ];
  for (const [language, code] of samples) {
    assert.ok((await coloursOf(code, language)).size > 1, language);
  }
});

test("unknown languages stay plain text", async () => {
  for (const language of ["", "text", "madeup", "constructor"]) {
    assert.equal(await highlightCode("hello", language), null, language);
  }
});

test("every language Shiki ships can be loaded", async () => {
  for (const language of Object.keys(bundledLanguages)) {
    const highlighter = await loadHighlighter(language);
    assert.equal(highlighter?.highlight("a = 1\nb").lines.length, 2, language);
  }
});
