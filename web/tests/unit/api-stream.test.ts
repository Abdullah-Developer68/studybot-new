import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockStreamText,
  mockGenerateTextWithFallback,
  mockCreateAssignment,
  dbQueue,
  dbInserts,
} = vi.hoisted(() => ({
  mockStreamText: vi.fn(),
  mockCreateAssignment: vi.fn(),
  mockGenerateTextWithFallback: vi.fn(),
  dbQueue: [] as unknown[][],
  dbInserts: [] as Array<Record<string, unknown>>,
}));

vi.mock("ai", () => ({
  streamText: mockStreamText,
  generateText: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  withSession:
    (
      handler: (
        req: Request,
        ctx: unknown,
        session: unknown,
      ) => Promise<Response>,
    ) =>
    (req: Request, ctx: unknown) =>
      handler(req, ctx, {
        user: { id: "11111111-1111-4111-8111-111111111111" },
      }),
}));

vi.mock("@/lib/assignment-docs", () => ({
  createAssignment: mockCreateAssignment,
  EMPTY_DOC: { metaLine: "", blocks: [] },
}));

vi.mock("@/lib/seed", () => ({
  ensureSystemSeeded: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/openrouter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/openrouter")>();
  return {
    ...actual,
    getOpenRouter: () => (id: string) => ({ id }),
    generateTextWithFallback: mockGenerateTextWithFallback,
  };
});

// Minimal chainable Drizzle query mock driven by queued select results
vi.mock("@/drizzle", () => {
  const makeSelectChain = () => {
    const result = dbQueue.shift() ?? [];
    const chain = {
      from: () => chain,
      where: () => chain,
      limit: () => chain,
      orderBy: () => chain,
      then: (resolve: (val: unknown) => unknown) =>
        Promise.resolve(result).then(resolve),
    };
    return chain;
  };

  const makeInsertChain = () => ({
    values: (val: Record<string, unknown>) => {
      dbInserts.push(val);
      return {
        returning: () =>
          Promise.resolve([{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }]),
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve([]).then(resolve),
      };
    },
  });

  const makeUpdateChain = () => ({
    set: () => ({
      where: () => ({
        returning: () => Promise.resolve([]),
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve([]).then(resolve),
      }),
    }),
  });

  return {
    db: {
      select: () => makeSelectChain(),
      insert: () => makeInsertChain(),
      update: () => makeUpdateChain(),
    },
  };
});

import { POST } from "@/app/api/chats/[chatId]/stream/route";

const VALID_CHAT_ID = "22222222-2222-4222-8222-222222222222";

describe("POST /api/chats/[chatId]/stream", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbQueue.length = 0;
    dbInserts.length = 0;
  });

  it("returns 404 for non-UUID chatId", async () => {
    const req = new Request(
      "http://localhost:3000/api/chats/not-a-uuid/stream",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Hello" }),
      },
    );
    const res = await POST(req as never, {
      params: Promise.resolve({ chatId: "not-a-uuid" }),
    });
    expect(res.status).toBe(404);
  });

  it("returns 400 for empty message payload", async () => {
    const req = new Request(
      `http://localhost:3000/api/chats/${VALID_CHAT_ID}/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "   " }),
      },
    );
    const res = await POST(req as never, {
      params: Promise.resolve({ chatId: VALID_CHAT_ID }),
    });
    expect(res.status).toBe(400);
  });

  it("streams text chunks from OpenRouter and persists assistant reply", async () => {
    // Select order: chat, requested model, default model, history rows
    dbQueue.push(
      [
        {
          id: VALID_CHAT_ID,
          userId: "11111111-1111-4111-8111-111111111111",
          title: "Physics",
          course: null,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "What is F=ma?" }],
        },
      ],
    );

    mockStreamText.mockReturnValueOnce({
      fullStream: (async function* () {
        yield { type: "text-delta", text: "Force equals " };
        yield { type: "text-delta", text: "mass times acceleration." };
      })(),
    });

    const req = new Request(
      `http://localhost:3000/api/chats/${VALID_CHAT_ID}/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "What is F=ma?",
          modelId: "nemotron-3-5-super-vl",
        }),
      },
    );

    const res = await POST(req as never, {
      params: Promise.resolve({ chatId: VALID_CHAT_ID }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    expect(res.headers.get("Cache-Control")).toContain("no-cache");
    const bodyText = await res.text();
    expect(bodyText).toBe("Force equals mass times acceleration.");
    expect(mockStreamText.mock.calls[0]?.[0]?.model).toEqual({
      id: "nvidia/nemotron-3.5-super-vl:free",
    });
    expect(dbInserts.some((row) => row.role === "assistant")).toBe(true);
  });

  it("fast-exits on OpenRouter daily free-tier limit without burning fallback calls", async () => {
    dbQueue.push(
      [
        {
          id: VALID_CHAT_ID,
          userId: "11111111-1111-4111-8111-111111111111",
          title: "Physics",
          course: null,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [{ id: "m1", role: "user", parts: [{ type: "text", text: "Hi" }] }],
    );

    mockStreamText.mockReturnValueOnce({
      fullStream: (async function* () {
        yield {
          type: "error",
          error: new Error("Rate limit exceeded: free-models-per-day"),
        };
      })(),
    });

    const req = new Request(
      `http://localhost:3000/api/chats/${VALID_CHAT_ID}/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Hi" }),
      },
    );

    const res = await POST(req as never, {
      params: Promise.resolve({ chatId: VALID_CHAT_ID }),
    });

    const bodyText = await res.text();
    expect(bodyText).toContain("__STUDYBOT_ERROR__:");
    expect(bodyText).toContain("50 requests/day");
    expect(mockStreamText).toHaveBeenCalledTimes(1);
    expect(mockGenerateTextWithFallback).not.toHaveBeenCalled();
  });

  it("returns __STUDYBOT_ERROR__ marker when all free candidates fail", async () => {
    dbQueue.push(
      [
        {
          id: VALID_CHAT_ID,
          userId: "11111111-1111-4111-8111-111111111111",
          title: "Physics",
          course: null,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [
        {
          id: "nemotron-3-5-super-vl",
          openrouterId: "nvidia/nemotron-3.5-super-vl:free",
          costTier: 1,
          isEnabled: true,
        },
      ],
      [{ id: "m1", role: "user", parts: [{ type: "text", text: "Hi" }] }],
    );

    mockStreamText.mockImplementation(() => {
      throw new Error("Upstream 429");
    });
    mockGenerateTextWithFallback.mockRejectedValueOnce(new Error("All failed"));

    const req = new Request(
      `http://localhost:3000/api/chats/${VALID_CHAT_ID}/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Hi" }),
      },
    );

    const res = await POST(req as never, {
      params: Promise.resolve({ chatId: VALID_CHAT_ID }),
    });

    const bodyText = await res.text();
    expect(bodyText.startsWith("__STUDYBOT_ERROR__:")).toBe(true);
  });

  const CHAT = {
    id: VALID_CHAT_ID,
    userId: "11111111-1111-4111-8111-111111111111",
    title: "Tides",
    course: "ENV 301",
  };
  const MODEL = {
    id: "nemotron-3-5-super-vl",
    openrouterId: "nvidia/nemotron-3.5-super-vl:free",
    costTier: 1,
    isEnabled: true,
  };
  const send = (body: Record<string, unknown>) =>
    POST(
      new Request(`http://localhost:3000/api/chats/${VALID_CHAT_ID}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }) as never,
      { params: Promise.resolve({ chatId: VALID_CHAT_ID }) },
    );
  const words = (n: number) =>
    Array.from({ length: n }, () => "tide").join(" ");
  const answer = (text: string, finishReason: string) => ({
    fullStream: (async function* () {
      yield { type: "text-delta", text };
      yield { type: "finish", finishReason };
    })(),
  });

  it("writes an assignment, going on when the model runs out of tokens", async () => {
    const asked = {
      id: "m1",
      role: "user",
      parts: [{ type: "text", text: "Tides" }],
    };
    dbQueue.push([CHAT], [MODEL], [MODEL], [asked]);
    mockCreateAssignment.mockResolvedValueOnce({ row: { id: "asg-1" } });
    const start = `# Tides\n\n## One\n\n${words(80)}`;
    mockStreamText
      .mockReturnValueOnce(answer(`${start}\n\nThis part is cut o`, "length"))
      .mockReturnValueOnce(answer("## Two\n\nThe end.", "stop"));

    const res = await send({ text: "Tides", command: "assignment" });
    await res.text();

    expect(mockStreamText).toHaveBeenCalledTimes(2);
    expect(mockStreamText.mock.calls[1][0].messages.at(-2)).toEqual({
      role: "assistant",
      content: `${start}\n\n`,
    });
    const text = `${start}\n\n## Two\n\nThe end.`;
    expect(mockCreateAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Tides",
        course: "ENV 301",
        chatId: VALID_CHAT_ID,
        markdown: text,
      }),
    );
    const saved = dbInserts.find((row) => row.role === "assistant");
    expect(saved?.parts).toEqual([
      { type: "text", text },
      { type: "assignment", assignmentId: "asg-1", isCutOff: false },
    ]);
    const question = dbInserts.find((row) => row.role === "user");
    expect(question?.parts).toContainEqual({
      type: "command",
      command: "assignment",
    });
  });

  it("keeps a question back to the student as a normal answer", async () => {
    const asked = {
      id: "m1",
      role: "user",
      parts: [{ type: "text", text: "Do it" }],
    };
    dbQueue.push([CHAT], [MODEL], [MODEL], [asked]);
    mockStreamText.mockReturnValueOnce(
      answer("What is the assignment about?", "stop"),
    );
    await (await send({ text: "Do it", command: "assignment" })).text();
    expect(mockCreateAssignment).not.toHaveBeenCalled();
    const saved = dbInserts.find((row) => row.role === "assistant");
    expect(saved?.parts).toEqual([
      { type: "text", text: "What is the assignment about?" },
    ]);
  });

  it("answers again with the command of the original message", async () => {
    dbQueue.push(
      [CHAT],
      [
        {
          id: "m1",
          role: "user",
          parts: [
            { type: "text", text: "Tides" },
            { type: "command", command: "assignment" },
          ],
        },
        { id: "m2", role: "assistant", parts: [{ type: "text", text: "Old" }] },
      ],
      [MODEL],
      [MODEL],
    );
    mockCreateAssignment.mockResolvedValueOnce({ row: { id: "asg-2" } });
    mockStreamText.mockReturnValueOnce(
      answer(`# Tides\n\n${words(80)}`, "stop"),
    );
    await (await send({ text: "Tides", regenerate: true })).text();
    expect(mockCreateAssignment).toHaveBeenCalledTimes(1);
    expect(mockStreamText.mock.calls[0][0].messages).toHaveLength(1);
  });
});
