import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FREE_EMBEDDING_MODEL,
  DEFAULT_MODEL_ID,
  DEFAULT_OPENROUTER_MODEL,
  FREE_EMBEDDING_MODELS,
  FREE_FALLBACK_MODELS,
  FREE_LLM_MODELS,
  LLM_MODELS,
  PRIMARY_LLM_MODEL,
  buildCandidateModels,
  embedTextsWithFallback,
  getOpenRouterModelOptions,
  isFreeOpenRouterEmbeddingModel,
  isFreeOpenRouterModel,
  resolveOpenRouterEmbeddingModelId,
  rankCandidatesForInputs,
  resolveOpenRouterModelId,
} from "@/lib/openrouter";

describe("OpenRouter free model configuration", () => {
  const originalKey = process.env.OPENROUTER_API_KEY;

  beforeEach(() => {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.OPENROUTER_API_KEY;
    } else {
      process.env.OPENROUTER_API_KEY = originalKey;
    }
    vi.restoreAllMocks();
  });

  it("defaults to free Nemotron 3.5 Super VL and offers Muse Ember as an option", () => {
    expect(DEFAULT_MODEL_ID).toBe("nemotron-3-5-super-vl");
    expect(DEFAULT_OPENROUTER_MODEL).toBe("nvidia/nemotron-3.5-super-vl:free");
    expect(LLM_MODELS[0]).toEqual(PRIMARY_LLM_MODEL);
    expect(LLM_MODELS.map((m) => m.openrouterId)).toEqual([
      ...FREE_LLM_MODELS.map((m) => m.openrouterId),
      "meta/muse-ember-1.1",
    ]);
    expect(isFreeOpenRouterModel("meta/muse-ember-1.1")).toBe(false);
    expect(FREE_LLM_MODELS.length).toBeGreaterThanOrEqual(4);
    for (const model of FREE_LLM_MODELS) {
      expect(
        model.openrouterId === "openrouter/free" ||
          model.openrouterId.endsWith(":free"),
      ).toBe(true);
      expect(isFreeOpenRouterModel(model.openrouterId)).toBe(true);
    }

    expect(FREE_EMBEDDING_MODELS.length).toBeGreaterThanOrEqual(1);
    for (const embedId of FREE_EMBEDDING_MODELS) {
      expect(embedId.endsWith(":free")).toBe(true);
      expect(isFreeOpenRouterEmbeddingModel(embedId)).toBe(true);
    }

    expect(isFreeOpenRouterModel("openai/gpt-4o")).toBe(false);
    expect(isFreeOpenRouterModel("anthropic/claude-sonnet-4")).toBe(false);
    expect(
      isFreeOpenRouterEmbeddingModel("openai/text-embedding-3-small"),
    ).toBe(false);
  });

  it("resolves slugs, free openrouter IDs, legacy aliases, and blocks unlisted paid models", () => {
    expect(resolveOpenRouterModelId(undefined)).toBe(
      "nvidia/nemotron-3.5-super-vl:free",
    );
    expect(resolveOpenRouterModelId(DEFAULT_MODEL_ID)).toBe(
      DEFAULT_OPENROUTER_MODEL,
    );
    // Muse Ember stays selectable by slug or OpenRouter id
    expect(resolveOpenRouterModelId("muse-ember-1-1")).toBe(
      "meta/muse-ember-1.1",
    );
    expect(resolveOpenRouterModelId("meta/muse-ember-1.1")).toBe(
      "meta/muse-ember-1.1",
    );
    expect(resolveOpenRouterModelId("nemotron-3-5-lightning")).toBe(
      "nvidia/nemotron-3.5-lightning:free",
    );
    expect(resolveOpenRouterModelId("openrouter/free")).toBe("openrouter/free");
    expect(resolveOpenRouterModelId("gpt-6-luna")).toBe(
      "nvidia/nemotron-3.5-super-vl:free",
    );
    // Unlisted paid or unknown model IDs fall back to the default model without :online
    expect(resolveOpenRouterModelId("openai/gpt-4o", true)).toBe(
      DEFAULT_OPENROUTER_MODEL,
    );
    expect(
      resolveOpenRouterModelId("muse-ember-1-1", true).endsWith(":online"),
    ).toBe(false);
    expect(
      resolveOpenRouterModelId("nemotron-3-5-super-vl", true).endsWith(
        ":online",
      ),
    ).toBe(false);
  });

  it("resolves only verified free embedding model IDs", () => {
    expect(resolveOpenRouterEmbeddingModelId(null)).toBe(
      DEFAULT_FREE_EMBEDDING_MODEL,
    );
    expect(
      resolveOpenRouterEmbeddingModelId("nvidia/nemotron-3.5-embed-8b:free"),
    ).toBe("nvidia/nemotron-3.5-embed-8b:free");
    expect(
      resolveOpenRouterEmbeddingModelId("openai/text-embedding-3-large"),
    ).toBe(DEFAULT_FREE_EMBEDDING_MODEL);
  });

  it("configures reasoning options to prevent token exhaustion", () => {
    expect(
      getOpenRouterModelOptions("nvidia/nemotron-3.5-super-vl:free"),
    ).toEqual({ reasoning: { enabled: false, effort: "none" } });
    expect(getOpenRouterModelOptions("liquid/lfm-3-1.7b:free")).toEqual({
      reasoning: { effort: "minimal" },
    });
  });

  it("builds deduplicated candidate fallback lists", () => {
    // Picking Muse Ember tries it first, then falls back to every free model
    const museCandidates = buildCandidateModels("muse-ember-1-1");
    expect(museCandidates).toEqual([
      "meta/muse-ember-1.1",
      ...FREE_FALLBACK_MODELS,
    ]);

    const defaultCandidates = buildCandidateModels(undefined);
    expect(defaultCandidates[0]).toBe("nvidia/nemotron-3.5-super-vl:free");
    expect(defaultCandidates).toEqual([...FREE_FALLBACK_MODELS]);

    const freeCandidates = buildCandidateModels("nemotron-3-ultra");
    expect(freeCandidates[0]).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(new Set(freeCandidates).size).toBe(freeCandidates.length);
    expect(freeCandidates.length).toBe(FREE_FALLBACK_MODELS.length);
    for (const id of freeCandidates) {
      expect(isFreeOpenRouterModel(id)).toBe(true);
    }
  });

  it("embeds text with automatic fallback across free embedding models", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { index: 1, embedding: [0.4, 0.5, 0.6] },
              { index: 0, embedding: [0.1, 0.2, 0.3] },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const res = await embedTextsWithFallback({
      input: ["mitosis", "meiosis"],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.model).toBe("nvidia/nemotron-3.5-embed-8b:free");
    expect(res.dimensions).toBe(3);
    expect(res.embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
  });

  it("throws when OPENROUTER_API_KEY is missing for embeddings", async () => {
    delete process.env.OPENROUTER_API_KEY;
    await expect(embedTextsWithFallback({ input: "test" })).rejects.toThrow(
      "OPENROUTER_API_KEY is not configured",
    );
  });

  it("tries models that can read attached files first", () => {
    const candidates = buildCandidateModels("nemotron-3-5-lightning");
    const ranked = rankCandidatesForInputs(candidates, new Set(["image"]));
    expect(ranked.slice(0, 3)).toEqual([
      "nvidia/nemotron-3.5-super-vl:free",
      "openrouter/free",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    ]);
    expect(ranked.at(-1)).toBe("liquid/lfm-3-1.7b:free");
    expect(rankCandidatesForInputs(candidates, new Set())).toEqual(candidates);
  });
});
