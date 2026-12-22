import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSIGNMENT_OPTION,
  CREATE_SKILL_OPTION,
  NO_TEMPLATE_OPTION,
  useCanSend,
  useComposerActions,
  useComposerText,
  useHighlightedOptionId,
  useIsAssignmentPicked,
  useIsCreateSkillOpen,
  useIsMentionMenuOpen,
  useIsSkillsMenuOpen,
  useIsWebSearchOn,
  useMenuOptionIds,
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
import {
  useExportActions,
  useExportTarget,
  useExportTemplateId,
  useExportValues,
} from "@/zustand/stores/export-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";
import { useTemplatesActions } from "@/zustand/stores/templates-store";
import type { TemplateItem } from "@/types/template";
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

  describe("@ menu", () => {
    const template = (id: string, name: string, more: Partial<TemplateItem>) =>
      ({ id, name, userId: null, isDefault: false, ...more }) as TemplateItem;

    const open = () => {
      const { result } = renderHook(() => ({
        text: useComposerText(),
        isOpen: useIsMentionMenuOpen(),
        options: useMenuOptionIds(),
        highlighted: useHighlightedOptionId(),
        isAssignment: useIsAssignmentPicked(),
        templateId: usePickedTemplateId(),
        actions: useComposerActions(),
        templates: useTemplatesActions(),
      }));
      act(() =>
        result.current.templates.templatesLoaded([
          template("apa", "APA 7th", {}),
          template("own", "My lab", { userId: "u1" }),
          template("std", "House style", { isDefault: true }),
        ]),
      );
      return result;
    };

    it("offers the command first, then the default and own templates", () => {
      const result = open();
      act(() => result.current.actions.textChanged("Tides @"));
      expect(result.current.options).toEqual([
        ASSIGNMENT_OPTION,
        "std",
        "own",
        "apa",
      ]);
      expect(result.current.highlighted).toBe(ASSIGNMENT_OPTION);
    });

    it("asks for a template after the command and takes the word out", () => {
      const result = open();
      act(() => result.current.actions.textChanged("Tides @ass now", 10));
      act(() => result.current.actions.mentionChosen(ASSIGNMENT_OPTION));
      expect(result.current.text).toBe("Tides  now");
      expect(result.current.isAssignment).toBe(true);
      expect(result.current.options.at(-1)).toBe(NO_TEMPLATE_OPTION);
      act(() => result.current.actions.mentionChosen("own"));
      expect(result.current.templateId).toBe("own");
      expect(result.current.isOpen).toBe(false);
    });

    it("takes the typed command, and leaves other @ words alone", () => {
      const result = open();
      act(() => result.current.actions.textChanged("@assignment Tides"));
      expect(result.current.isAssignment).toBe(true);
      expect(result.current.text).toBe("Tides");
      act(() => result.current.actions.textChanged("ask @someone"));
      expect(result.current.isOpen).toBe(false);
      act(() => result.current.actions.textChanged("me@example.test"));
      expect(result.current.isOpen).toBe(false);
    });
  });

  describe("export-store", () => {
    it("starts from the target's template and keeps values typed earlier", () => {
      const { result } = renderHook(() => ({
        target: useExportTarget(),
        templateId: useExportTemplateId(),
        values: useExportValues(),
        actions: useExportActions(),
      }));
      const target = {
        kind: "message" as const,
        id: "m1",
        title: "Tides",
        course: "ENV 301",
        templateId: "apa",
      };
      act(() => result.current.actions.exportOpened(target));
      expect(result.current.templateId).toBe("apa");
      act(() => result.current.actions.valueTyped("instructor", "Dr. Khan"));
      act(() => result.current.actions.exportClosed());
      expect(result.current.target).toBeNull();
      act(() => result.current.actions.exportOpened({ ...target, id: "m2" }));
      expect(result.current.values).toMatchObject({
        course: "ENV 301",
        instructor: "Dr. Khan",
      });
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
