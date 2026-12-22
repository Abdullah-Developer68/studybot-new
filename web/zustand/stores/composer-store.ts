import { create } from "zustand";
import type { Attachment } from "@/types/chat";
import type { TemplateItem } from "@/types/template";
import { useSkill, useSkills } from "./skills-store";
import { useTemplates } from "./templates-store";

export const CREATE_SKILL_OPTION = "create-skill";
export const ASSIGNMENT_OPTION = "assignment-command";
export const NO_TEMPLATE_OPTION = "no-template";

// The "@" menu shows everything first, then only templates once the command is picked
type MentionMenu = { step: "all" | "template"; query: string };

type ComposerStore = {
  text: string;
  // Where the student is typing, to find the "@" word there
  caret: number;
  isAssignmentPicked: boolean;
  isTemplateStepOpen: boolean;
  isMentionDismissed: boolean;
  pickedSkillId: string | null;
  pickedTemplateId: string | null;
  pendingAttachments: Attachment[];
  isUploadingFile: boolean;
  isWebSearchOn: boolean;
  isSkillsMenuDismissed: boolean;
  highlightedOptionId: string | null;
  isCreateSkillOpen: boolean;
  actions: {
    textChanged: (text: string, caret?: number) => void;
    caretMoved: (caret: number) => void;
    optionHighlighted: (optionId: string) => void;
    optionChosen: (optionId: string) => void;
    skillsMenuDismissed: () => void;
    mentionChosen: (optionId: string) => void;
    mentionsDismissed: () => void;
    assignmentPicked: () => void;
    assignmentRemoved: () => void;
    templateStepOpened: () => void;
    skillRemoved: () => void;
    templatePicked: (templateId: string | null) => void;
    uploadStarted: () => void;
    attachmentAdded: (file: Attachment) => void;
    uploadFailed: () => void;
    attachmentRemoved: (id: string) => void;
    createSkillClosed: () => void;
    skillSaved: () => void;
    webSearchToggled: () => void;
    composerCleared: () => void;
    composerRestored: (draft: ComposerDraft) => void;
  };
};

type ComposerDraft = Pick<
  ComposerStore,
  | "text"
  | "pickedSkillId"
  | "pickedTemplateId"
  | "isAssignmentPicked"
  | "pendingAttachments"
>;

const isSlashCommand = (text: string) => /^\/\S*$/.test(text);

// The "@word" being typed at the caret
const MENTION = /(^|\s)@([^\s@]*)$/;
const mentionAt = (text: string, caret: number) =>
  text.slice(0, caret).match(MENTION);

// The text without the "@word" at the caret
function withoutMention(text: string, caret: number) {
  const found = mentionAt(text, caret);
  if (!found) return { text, caret };
  const start = caret - found[2].length - 1;
  const after = text.slice(caret);
  return {
    text: text.slice(0, start) + (start === 0 ? after.trimStart() : after),
    caret: start,
  };
}

// The command typed out in full works like picking it
const TYPED_COMMAND = /(^|\s)@assignment\s/i;

function readText(text: string, caret: number) {
  const typed = text.match(TYPED_COMMAND);
  if (!typed) return { text, caret };
  const start = typed.index! + typed[1].length;
  const end = typed.index! + typed[0].length;
  return {
    text: text.slice(0, start) + text.slice(end),
    caret: Math.max(start, caret - (end - start)),
    isAssignmentPicked: true,
  };
}

const canSend = (s: ComposerStore) =>
  s.text.trim().length > 0 ||
  s.pickedSkillId !== null ||
  s.pendingAttachments.length > 0;

const useComposerStore = create<ComposerStore>()((set) => ({
  text: "",
  caret: 0,
  isAssignmentPicked: false,
  isTemplateStepOpen: false,
  isMentionDismissed: false,
  pickedSkillId: null,
  pickedTemplateId: null,
  pendingAttachments: [],
  isUploadingFile: false,
  isWebSearchOn: false,
  isSkillsMenuDismissed: false,
  highlightedOptionId: null,
  isCreateSkillOpen: false,
  actions: {
    textChanged: (text, caret = text.length) =>
      set({
        ...readText(text, caret),
        isSkillsMenuDismissed: false,
        isMentionDismissed: false,
        isTemplateStepOpen: false,
        highlightedOptionId: null,
      }),
    caretMoved: (caret) => set((s) => (s.caret === caret ? s : { caret })),
    optionHighlighted: (optionId) => set({ highlightedOptionId: optionId }),
    optionChosen: (optionId) =>
      set(
        optionId === CREATE_SKILL_OPTION
          ? { text: "", isCreateSkillOpen: true }
          : { text: "", pickedSkillId: optionId },
      ),
    skillsMenuDismissed: () => set({ isSkillsMenuDismissed: true }),
    mentionChosen: (optionId) =>
      set((s) => {
        const rest = {
          ...withoutMention(s.text, s.caret),
          highlightedOptionId: null,
          isTemplateStepOpen: false,
        };
        if (optionId === NO_TEMPLATE_OPTION) return rest;
        if (optionId !== ASSIGNMENT_OPTION) {
          return { ...rest, pickedTemplateId: optionId };
        }
        return {
          ...rest,
          isAssignmentPicked: true,
          // The template comes next unless one is there already
          isTemplateStepOpen: s.pickedTemplateId === null,
        };
      }),
    mentionsDismissed: () =>
      set({ isMentionDismissed: true, isTemplateStepOpen: false }),
    assignmentPicked: () =>
      set((s) => ({
        isAssignmentPicked: true,
        isTemplateStepOpen: s.pickedTemplateId === null,
        highlightedOptionId: null,
      })),
    assignmentRemoved: () =>
      set({ isAssignmentPicked: false, isTemplateStepOpen: false }),
    templateStepOpened: () =>
      set({ isTemplateStepOpen: true, highlightedOptionId: null }),
    skillRemoved: () => set({ pickedSkillId: null }),
    templatePicked: (pickedTemplateId) =>
      set({ pickedTemplateId, isTemplateStepOpen: false }),
    uploadStarted: () => set({ isUploadingFile: true }),
    attachmentAdded: (file) =>
      set((s) => ({
        isUploadingFile: false,
        pendingAttachments: [...s.pendingAttachments, file],
      })),
    uploadFailed: () => set({ isUploadingFile: false }),
    attachmentRemoved: (id) =>
      set((s) => ({
        pendingAttachments: s.pendingAttachments.filter((a) => a.id !== id),
      })),
    createSkillClosed: () => set({ isCreateSkillOpen: false }),
    skillSaved: () =>
      set({
        isCreateSkillOpen: false,
        text: "/",
        isSkillsMenuDismissed: false,
        highlightedOptionId: null,
      }),
    webSearchToggled: () => set((s) => ({ isWebSearchOn: !s.isWebSearchOn })),
    composerCleared: () =>
      set({
        text: "",
        caret: 0,
        isAssignmentPicked: false,
        isTemplateStepOpen: false,
        pickedSkillId: null,
        pickedTemplateId: null,
        pendingAttachments: [],
      }),
    composerRestored: (draft) => set({ ...draft, caret: draft.text.length }),
  },
}));

export const useComposerText = () => useComposerStore((s) => s.text);
export const usePickedTemplateId = () =>
  useComposerStore((s) => s.pickedTemplateId);
export const usePendingAttachments = () =>
  useComposerStore((s) => s.pendingAttachments);
export const useIsAssignmentPicked = () =>
  useComposerStore((s) => s.isAssignmentPicked);
export const useComposerCaret = () => useComposerStore((s) => s.caret);
export const useIsUploadingFile = () =>
  useComposerStore((s) => s.isUploadingFile);
export const useIsWebSearchOn = () => useComposerStore((s) => s.isWebSearchOn);
export const useIsCreateSkillOpen = () =>
  useComposerStore((s) => s.isCreateSkillOpen);
export const useComposerActions = () => useComposerStore((s) => s.actions);
export const useCanSend = () => useComposerStore(canSend);

export const usePickedSkill = () =>
  useSkill(useComposerStore((s) => s.pickedSkillId));

export const useIsSkillsMenuOpen = () =>
  useComposerStore(
    (s) =>
      isSlashCommand(s.text) &&
      !s.isSkillsMenuDismissed &&
      !s.isCreateSkillOpen,
  );

export function useFilteredSkills() {
  const skills = useSkills();
  const text = useComposerText();
  if (!isSlashCommand(text)) return skills;
  const query = text.slice(1).trim().toLowerCase();
  if (!query) return skills;
  return skills.filter(
    (s) =>
      s.command.toLowerCase().includes(query) ||
      s.name.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query),
  );
}

function useMentionMenu(): MentionMenu | null {
  const query = useComposerStore((s) =>
    s.isMentionDismissed ? undefined : mentionAt(s.text, s.caret)?.[2],
  );
  const isTemplateStep = useComposerStore((s) => s.isTemplateStepOpen);
  if (isTemplateStep) return { step: "template", query: "" };
  return query === undefined ? null : { step: "all", query };
}

export const useIsTemplateStep = () =>
  useComposerStore((s) => s.isTemplateStepOpen);

const matches = (query: string, ...texts: Array<string | null>) =>
  texts.some((t) => t?.toLowerCase().includes(query));

// Own templates first, the default one on top
function sortedTemplates(templates: TemplateItem[]) {
  const rank = (t: TemplateItem) =>
    Number(t.isDefault) * 2 + Number(!!t.userId);
  return [...templates].sort((a, b) => rank(b) - rank(a));
}

// What the "@" menu offers for the typed word
export function useMentionOptions(): {
  hasAssignment: boolean;
  templates: TemplateItem[];
} {
  const menu = useMentionMenu();
  const templates = sortedTemplates(useTemplates());
  const query = menu?.query.toLowerCase() ?? "";
  if (!query) return { hasAssignment: menu?.step === "all", templates };
  return {
    hasAssignment: matches(query, "assignment", "write an assignment"),
    // "@template" lists all of them
    templates: "template".startsWith(query)
      ? templates
      : templates.filter((t) => matches(query, t.name)),
  };
}

function useMentionOptionIds(): string[] {
  const menu = useMentionMenu();
  const { hasAssignment, templates } = useMentionOptions();
  if (!menu) return [];
  return [
    ...(hasAssignment ? [ASSIGNMENT_OPTION] : []),
    ...templates.map((t) => t.id),
    ...(menu.step === "template" ? [NO_TEMPLATE_OPTION] : []),
  ];
}

// Closed when nothing matches, so "@someone" stays normal text
export const useIsMentionMenuOpen = () => useMentionOptionIds().length > 0;

// Options of the open menu, top to bottom
export function useMenuOptionIds(): string[] {
  const mentions = useMentionOptionIds();
  const skills = useFilteredSkills();
  if (mentions.length) return mentions;
  return [CREATE_SKILL_OPTION, ...skills.map((s) => s.id)];
}

export function useHighlightedOptionId(): string | undefined {
  const isMention = useIsMentionMenuOpen();
  const options = useMenuOptionIds();
  const chosen = useComposerStore((s) => s.highlightedOptionId);
  if (chosen && options.includes(chosen)) return chosen;
  // "Create skill" stands first but a found skill is the better guess
  if (!isMention) return options[1] ?? options[0];
  // While templates load, Enter must not skip them
  return options[0] === NO_TEMPLATE_OPTION ? undefined : options[0];
}
