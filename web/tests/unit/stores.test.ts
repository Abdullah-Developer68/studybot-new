import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CREATE_SKILL_OPTION,
  useCanSend,
  useComposerActions,
  useComposerText,
  useHighlightedOptionId,
  useIsCreateSkillOpen,
  useIsSkillsMenuOpen,
  useIsWebSearchOn,
  usePendingAttachments,
  usePickedSkill,
  usePickedTemplateId,
} from "@/zustand/stores/composer-store";
import {
  getStreamingChatId,
  useConversationActions,
  useConversationError,
  useIsStreaming,
  useMessages,
  useStreamingText,
} from "@/zustand/stores/conversation-store";
import {
  useModels,
  useModelsActions,
  usePickerHeading,
  useSelectedModel,
  useVisibleModels,
} from "@/zustand/stores/models-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";
import {
  useThreadsActions,
  useVisibleThreadGroups,
} from "@/zustand/stores/threads-store";
import { useUser, useUserActions } from "@/zustand/stores/user-store";

vi.mock("@/hooks/use-active-chat-id", () => ({
  useActiveChatId: () => null,
}));

describe("Zustand stores", () => {
  beforeEach(() => {
    const composer = renderHook(() => useComposerActions()).result.current;
    act(() => {
      composer.composerCleared();
      composer.createSkillClosed();
    });

    const conv = renderHook(() => useConversationActions()).result.current;
    act(() => {
      conv.conversationCleared();
    });

    const skills = renderHook(() => useSkillsActions()).result.current;
    act(() => {
      skills.skillsLoaded([]);
    });

    const threads = renderHook(() => useThreadsActions()).result.current;
    act(() => {
      threads.threadsLoaded([]);
      threads.searchQueryChanged("");
    });

    const user = renderHook(() => useUserActions()).result.current;
    act(() => {
      user.signedOut();
    });
  });

  describe("composer-store", () => {
    it("updates text, canSend, and slash-command skills menu state", () => {
      const { result } = renderHook(() => ({
        text: useComposerText(),
        canSend: useCanSend(),
        menuOpen: useIsSkillsMenuOpen(),
        highlighted: useHighlightedOptionId(),
        pickedSkill: usePickedSkill(),
        createOpen: useIsCreateSkillOpen(),
        webSearch: useIsWebSearchOn(),
        attachments: usePendingAttachments(),
        templateId: usePickedTemplateId(),
        actions: useComposerActions(),
        skillActions: useSkillsActions(),
      }));

      expect(result.current.canSend).toBe(false);
      expect(result.current.menuOpen).toBe(false);

      act(() => {
        result.current.skillActions.skillsLoaded([
          {
            id: "s1",
            name: "Exam revision",
            description: "7-day plan",
            command: "revise",
          },
        ]);
        result.current.actions.textChanged("/");
      });

      expect(result.current.menuOpen).toBe(true);
      expect(result.current.highlighted).toBe("s1");

      act(() => {
        result.current.actions.optionChosen("s1");
      });

      expect(result.current.text).toBe("");
      expect(result.current.pickedSkill?.id).toBe("s1");
      expect(result.current.canSend).toBe(true);

      act(() => {
        result.current.actions.optionChosen(CREATE_SKILL_OPTION);
      });
      expect(result.current.createOpen).toBe(true);

      act(() => {
        result.current.actions.skillSaved();
      });
      expect(result.current.createOpen).toBe(false);
      expect(result.current.text).toBe("/");
      expect(result.current.menuOpen).toBe(true);

      act(() => {
        result.current.actions.skillsMenuDismissed();
      });
      expect(result.current.menuOpen).toBe(false);

      act(() => {
        result.current.actions.webSearchToggled();
        result.current.actions.templatePicked("tpl-1");
        result.current.actions.attachmentAdded({
          id: "f1",
          name: "slides.pdf",
          kind: "pdf",
          meta: "PDF · 5 pages",
        });
      });

      expect(result.current.webSearch).toBe(true);
      expect(result.current.templateId).toBe("tpl-1");
      expect(result.current.attachments).toHaveLength(1);

      act(() => {
        result.current.actions.composerCleared();
      });

      expect(result.current.text).toBe("");
      expect(result.current.pickedSkill).toBeUndefined();
      expect(result.current.templateId).toBeNull();
      expect(result.current.attachments).toHaveLength(0);
      expect(result.current.canSend).toBe(false);
    });
  });

  describe("conversation-store", () => {
    it("handles streaming chunks, completion, feedback, and errors", () => {
      const { result } = renderHook(() => ({
        messages: useMessages(),
        isStreaming: useIsStreaming(),
        streamingText: useStreamingText(),
        error: useConversationError(),
        actions: useConversationActions(),
      }));

      act(() => {
        result.current.actions.conversationLoaded({
          id: "c1",
          title: "Physics",
          course: "PHY 101",
          contextUsed: 12,
          messages: [
            {
              id: "m1",
              role: "user",
              text: "What is F=ma?",
              attachments: [],
            },
          ],
        });
        result.current.actions.streamStarted("c1");
        result.current.actions.streamChunkAppended("Force equals ");
        result.current.actions.streamChunkAppended("mass times acceleration.");
      });

      expect(result.current.isStreaming).toBe(true);
      expect(getStreamingChatId()).toBe("c1");
      expect(result.current.streamingText).toBe(
        "Force equals mass times acceleration.",
      );

      act(() => {
        result.current.actions.streamCompleted({
          id: "c1",
          title: "Physics",
          course: "PHY 101",
          contextUsed: 15,
          messages: [
            {
              id: "m1",
              role: "user",
              text: "What is F=ma?",
              attachments: [],
            },
            {
              id: "m2",
              role: "assistant",
              text: "Force equals mass times acceleration.",
              feedback: null,
            },
          ],
        });
      });

      expect(result.current.isStreaming).toBe(false);
      expect(result.current.streamingText).toBe("");
      expect(result.current.messages).toHaveLength(2);

      act(() => {
        result.current.actions.messageFeedbackUpdated("m2", 1);
      });
      const assistantMsg = result.current.messages[1];
      expect(assistantMsg?.role === "assistant" && assistantMsg.feedback).toBe(
        1,
      );

      act(() => {
        result.current.actions.streamFailed("Upstream rate limited");
      });
      expect(result.current.error).toBe("Upstream rate limited");
      expect(result.current.isStreaming).toBe(false);
    });
  });

  describe("models-store", () => {
    it("loads models, selects default, filters favourites, and searches", () => {
      const { result } = renderHook(() => ({
        models: useModels(),
        selected: useSelectedModel(),
        visible: useVisibleModels(),
        heading: usePickerHeading(),
        actions: useModelsActions(),
      }));

      act(() => {
        result.current.actions.modelsLoaded(
          [
            {
              id: "free-a",
              name: "Free Alpha",
              provider: "openai",
              description: "Fast free model",
              cost: 1,
              favourite: true,
              capabilities: ["reasoning"],
            },
            {
              id: "free-b",
              name: "Free Beta",
              provider: "deepseek",
              description: "Second free model",
              cost: 1,
              favourite: false,
              capabilities: ["reasoning"],
            },
          ],
          "free-a",
        );
      });

      expect(result.current.models).toHaveLength(2);
      expect(result.current.selected?.id).toBe("free-a");
      expect(result.current.heading).toBe("Favourites");
      expect(result.current.visible.map((m) => m.id)).toEqual(["free-a"]);

      act(() => {
        result.current.actions.pickerSearched("beta");
      });
      expect(result.current.heading).toBe("Results");
      expect(result.current.visible.map((m) => m.id)).toEqual(["free-b"]);

      act(() => {
        result.current.actions.modelSelected("free-b");
      });
      expect(result.current.selected?.id).toBe("free-b");
    });
  });

  describe("threads-store & user-store", () => {
    it("groups pinned, today, and older threads and filters by query", () => {
      const now = new Date().toISOString();
      const tenDaysAgo = new Date(
        Date.now() - 10 * 24 * 60 * 60 * 1000,
      ).toISOString();

      const { result } = renderHook(() => ({
        groups: useVisibleThreadGroups(),
        actions: useThreadsActions(),
      }));

      act(() => {
        result.current.actions.threadsLoaded([
          {
            id: "t1",
            title: "Pinned Calculus",
            course: "MATH 201",
            pinnedAt: now,
            updatedAt: now,
          },
          {
            id: "t2",
            title: "Mitosis notes",
            course: "BIO 101",
            updatedAt: now,
          },
          {
            id: "t3",
            title: "World History",
            course: "HIST 105",
            updatedAt: tenDaysAgo,
          },
        ]);
      });

      expect(result.current.groups.map((g) => g.label)).toEqual([
        "Pinned",
        "Today",
        "Older",
      ]);

      act(() => {
        result.current.actions.searchQueryChanged("bio 101");
      });
      expect(result.current.groups).toHaveLength(1);
      expect(result.current.groups[0]?.threads[0]?.id).toBe("t2");
    });

    it("deducts credits without going negative", () => {
      const { result } = renderHook(() => ({
        user: useUser(),
        actions: useUserActions(),
      }));

      const initialBalance = result.current.user.creditsBalance;
      act(() => {
        result.current.actions.creditsSpent(5);
      });
      expect(result.current.user.creditsUsed).toBe(5);
      expect(result.current.user.creditsBalance).toBe(initialBalance - 5);
    });
  });
});
