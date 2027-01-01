import assert from "node:assert/strict";
import { test } from "node:test";
import { buildHistory, titleFrom } from "@/lib/chat/history";
import { MAX_HISTORY_CHARS } from "@/lib/chat/limits";

const message = (role: "user" | "assistant", text: string) => ({
  role,
  parts: [{ type: "text" as const, text }],
});

test("history is oldest first and starts with the user", () => {
  const history = buildHistory([
    message("user", "third"),
    message("assistant", "second"),
    message("user", "first"),
    message("assistant", "cut off"),
  ]);
  assert.deepEqual(
    history.map((m) => m.content),
    ["first", "second", "third"],
  );
});

test("old messages are dropped when the budget is full", () => {
  const history = buildHistory([
    message("user", "new"),
    message("assistant", "a".repeat(MAX_HISTORY_CHARS)),
    message("user", "old"),
  ]);
  assert.deepEqual(
    history.map((m) => m.content),
    ["new"],
  );
});

test("titles are one short line", () => {
  assert.equal(titleFrom("  What is\n\nosmosis? "), "What is osmosis?");
  assert.equal(titleFrom("a".repeat(200)).length, 60);
});
