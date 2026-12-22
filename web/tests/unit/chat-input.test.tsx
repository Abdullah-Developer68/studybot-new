import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatInput } from "@/components/chat/composer/chat-input";
import { api } from "@/lib/api-client";
import { useComposerActions } from "@/zustand/stores/composer-store";
import { useConversationActions } from "@/zustand/stores/conversation-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";
import { useTemplatesActions } from "@/zustand/stores/templates-store";
import type { TemplateItem } from "@/types/template";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
  usePathname: () => "/chat",
  useParams: () => ({}),
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe("ChatInput component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const composer = renderHook(() => useComposerActions()).result.current;
    const conv = renderHook(() => useConversationActions()).result.current;
    const skills = renderHook(() => useSkillsActions()).result.current;
    act(() => {
      composer.composerCleared();
      composer.createSkillClosed();
      conv.conversationCleared();
      skills.skillsLoaded([
        {
          id: "s1",
          name: "Exam revision",
          description: "7-day plan",
          command: "revise",
        },
      ]);
    });
  });

  it("allows typing freely into the chat textarea and enables the Send button", async () => {
    const user = userEvent.setup();
    render(<ChatInput />);

    const textarea = screen.getByRole("combobox", {
      name: "Message StudyBot",
    }) as HTMLTextAreaElement;
    const sendButton = screen.getByRole("button", { name: "Send message" });

    expect(textarea).toBeEnabled();
    expect(textarea).not.toHaveAttribute("readonly");
    expect(sendButton).toBeDisabled();

    await user.click(textarea);
    await user.type(textarea, "Explain Newton's second law");

    expect(textarea.value).toBe("Explain Newton's second law");
    expect(sendButton).toBeEnabled();
  });

  it("opens the skills menu on slash command and toggles web search", async () => {
    const user = userEvent.setup();
    render(<ChatInput />);

    const textarea = screen.getByRole("combobox", { name: "Message StudyBot" });
    await user.type(textarea, "/");
    expect(textarea).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Exam revision")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(textarea).toHaveAttribute("aria-expanded", "false");

    const searchBtn = screen.getByRole("button", { name: /Search/i });
    expect(searchBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(searchBtn);
    expect(searchBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("creates a chat, streams reply, and clears the composer on submit", async () => {
    const user = userEvent.setup();

    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        chat: {
          id: "chat-123",
          title: "Explain gravity",
          course: null,
          pinnedAt: null,
          updatedAt: new Date().toISOString(),
        },
      },
    });

    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        conversation: {
          id: "chat-123",
          title: "Explain gravity",
          course: null,
          contextUsed: 10,
          messages: [
            {
              id: "u1",
              role: "user",
              text: "Explain gravity",
              attachments: [],
            },
            {
              id: "a1",
              role: "assistant",
              text: "Gravity attracts objects with mass.",
            },
          ],
        },
      },
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("Gravity attracts "));
        controller.enqueue(encoder.encode("objects with mass."));
        controller.close();
      },
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }),
    );

    render(<ChatInput />);

    const textarea = screen.getByRole("combobox", { name: "Message StudyBot" });
    await user.type(textarea, "Explain gravity");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/chats", {
        title: "Explain gravity",
      });
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/chat/chat-123");
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/chats/chat-123/stream",
        expect.objectContaining({ method: "POST" }),
      );
    });

    expect((textarea as HTMLTextAreaElement).value).toBe("");
    fetchMock.mockRestore();
  });

  it("sends the @ command with the picked template", async () => {
    const user = userEvent.setup();
    const templates = renderHook(() => useTemplatesActions()).result.current;
    act(() =>
      templates.templatesLoaded([
        { id: "tpl-1", name: "Lab report", userId: null } as TemplateItem,
      ]),
    );
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { chat: { id: "chat-9", title: "Tides", course: null } },
    });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("", { status: 500 }));

    render(<ChatInput />);
    const textarea = screen.getByRole("combobox", { name: "Message StudyBot" });
    await user.type(textarea, "@ass{Enter}");
    expect(screen.getByText("Which template should it use?")).toBeVisible();
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Remove template")).toBeVisible();
    await user.type(textarea, "Tides{Enter}");

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).toMatchObject({
      text: "Tides",
      command: "assignment",
      templateId: "tpl-1",
    });
    fetchMock.mockRestore();
  });

  it("removes picked chips with Backspace, last one first", async () => {
    const user = userEvent.setup();
    const composer = renderHook(() => useComposerActions()).result.current;
    act(() => {
      composer.assignmentPicked();
      composer.templatePicked("tpl-1");
    });
    render(<ChatInput />);
    const textarea = screen.getByRole("combobox", { name: "Message StudyBot" });
    await user.type(textarea, "{Backspace}");
    expect(screen.queryByLabelText("Remove template")).toBeNull();
    expect(
      screen.getByLabelText("Remove the assignment command"),
    ).toBeVisible();
    await user.type(textarea, "{Backspace}");
    expect(screen.queryByLabelText("Remove the assignment command")).toBeNull();
  });
});
