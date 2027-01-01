import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampReasoningEffort,
  defaultEffort,
  resolveEffort,
  type ReasoningConfig,
} from "@/lib/models/providers";

const ember: ReasoningConfig = {
  reasoningEfforts: ["minimal", "low", "medium", "high", "xhigh", "max"],
  freeReasoningEfforts: ["low", "medium"],
  defaultReasoningEffort: "max",
};

test("clamps to the nearest effort, going down first", () => {
  assert.equal(
    clampReasoningEffort("xhigh", ["low", "medium", "high"]),
    "high",
  );
  assert.equal(clampReasoningEffort("medium", ["low", "high"]), "low");
  assert.equal(clampReasoningEffort("low", ["none", "high", "xhigh"]), "high");
  assert.equal(clampReasoningEffort("none", ["low", "medium", "high"]), "low");
  assert.equal(clampReasoningEffort("none", ["none", "low"]), "none");
  assert.equal(clampReasoningEffort("max", ["none"]), "none");
  assert.equal(clampReasoningEffort("high", []), null);
});

test("free users are locked out of paid efforts", () => {
  for (const effort of ["minimal", "high", "xhigh", "max"] as const) {
    assert.equal(resolveEffort(ember, "free", effort), "locked");
  }
  assert.deepEqual(resolveEffort(ember, "free", "low"), { effort: "low" });
  // Not on the model at all, so it is an old tab and not a paid effort
  assert.deepEqual(resolveEffort(ember, "free", "none"), { effort: "low" });
});

test("free users never fall back to the upstream default of max", () => {
  assert.equal(defaultEffort(ember, "free"), "medium");
  assert.deepEqual(resolveEffort(ember, "free", null), { effort: "medium" });
  assert.equal(defaultEffort(ember, "lite"), "max");
});

test("paid users can use every effort", () => {
  for (const effort of ember.reasoningEfforts) {
    assert.deepEqual(resolveEffort(ember, "lite", effort), { effort });
  }
});
