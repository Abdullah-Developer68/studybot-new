import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FREE_EMBEDDING_MODEL,
  DEFAULT_FREE_MODEL_ID,
  DEFAULT_FREE_OPENROUTER_MODEL,
  FREE_EMBEDDING_MODELS,
  FREE_FALLBACK_MODELS,
  FREE_LLM_MODELS,
  buildCandidateModels,
  embedTextsWithFallback,
  getOpenRouterModelOptions,
  isFreeOpenRouterEmbeddingModel,
  isFreeOpenRouterModel,
  resolveOpenRouterEmbeddingModelId,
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

  it("exposes only free LLM and free embedding models", () => {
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

  it("resolves slugs, free openrouter IDs, legacy aliases, and blocks paid models", () => {
    expect(resolveOpenRouterModelId(undefined)).toBe(
      DEFAULT_FREE_OPENROUTER_MODEL,
    );
    expect(resolveOpenRouterModelId(DEFAULT_FREE_MODEL_ID)).toBe(
      DEFAULT_FREE_OPENROUTER_MODEL,
    );
    expect(resolveOpenRouterModelId("nemotron-3-5-lightning")).toBe(
      "nvidia/nemotron-3.5-lightning:free",
    );
    expect(resolveOpenRouterModelId("openrouter/free")).toBe("openrouter/free");
    expect(resolveOpenRouterModelId("gpt-6-luna")).toBe(
      "nvidia/nemotron-3.5-super-vl:free",
    );
    // Paid or unknown model IDs must fall back to a verified free model
    expect(resolveOpenRouterModelId("openai/gpt-4o", true)).toBe(
      DEFAULT_FREE_OPENROUTER_MODEL,
    );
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

  it("configures reasoning options to prevent free-model token exhaustion", () => {
    expect(
      getOpenRouterModelOptions("nvidia/nemotron-3.5-super-vl:free"),
    ).toEqual({ reasoning: { enabled: false, effort: "none" } });
    expect(getOpenRouterModelOptions("liquid/lfm-3-1.7b:free")).toEqual({
      reasoning: { effort: "minimal" },
    });
  });

  it("builds deduplicated free-only candidate fallback lists", () => {
    const candidates = buildCandidateModels("nemotron-3-ultra");
    expect(candidates[0]).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(new Set(candidates).size).toBe(candidates.length);
    expect(candidates.length).toBe(FREE_FALLBACK_MODELS.length);
    for (const id of candidates) {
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
});
