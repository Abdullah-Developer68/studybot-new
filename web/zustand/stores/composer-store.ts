import { create } from "zustand";
import type { Attachment } from "@/types/chat";
import { useSkill, useSkills } from "./skills-store";

export const CREATE_SKILL_OPTION = "create-skill";

type ComposerStore = {
  text: string;
  pickedSkillId: string | null;
  pickedTemplateId: string | null;
  pendingAttachments: Attachment[];
  isUploadingFile: boolean;
  isWebSearchOn: boolean;
  isSkillsMenuDismissed: boolean;
  highlightedOptionId: string | null;
  isCreateSkillOpen: boolean;
  actions: {
    textChanged: (text: string) => void;
    optionHighlighted: (optionId: string) => void;
    optionChosen: (optionId: string) => void;
    skillsMenuDismissed: () => void;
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
    composerRestored: (draft: {
      text: string;
      pickedSkillId: string | null;
      pickedTemplateId: string | null;
      pendingAttachments: Attachment[];
    }) => void;
  };
};

const isSlashCommand = (text: string) => /^\/\S*$/.test(text);

const canSend = (s: ComposerStore) =>
  s.text.trim().length > 0 ||
  s.pickedSkillId !== null ||
  s.pendingAttachments.length > 0;

const useComposerStore = create<ComposerStore>()((set) => ({
  text: "",
  pickedSkillId: null,
  pickedTemplateId: null,
  pendingAttachments: [],
  isUploadingFile: false,
  isWebSearchOn: false,
  isSkillsMenuDismissed: false,
  highlightedOptionId: null,
  isCreateSkillOpen: false,
  actions: {
    textChanged: (text) =>
      set({ text, isSkillsMenuDismissed: false, highlightedOptionId: null }),
    optionHighlighted: (optionId) => set({ highlightedOptionId: optionId }),
    optionChosen: (optionId) =>
      set(
        optionId === CREATE_SKILL_OPTION
          ? { text: "", isCreateSkillOpen: true }
          : { text: "", pickedSkillId: optionId },
      ),
    skillsMenuDismissed: () => set({ isSkillsMenuDismissed: true }),
    skillRemoved: () => set({ pickedSkillId: null }),
    templatePicked: (pickedTemplateId) => set({ pickedTemplateId }),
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
        pickedSkillId: null,
        pickedTemplateId: null,
        pendingAttachments: [],
      }),
    composerRestored: (draft) =>
      set({
        text: draft.text,
        pickedSkillId: draft.pickedSkillId,
        pickedTemplateId: draft.pickedTemplateId,
        pendingAttachments: draft.pendingAttachments,
      }),
  },
}));

export const useComposerText = () => useComposerStore((s) => s.text);
export const usePickedTemplateId = () =>
  useComposerStore((s) => s.pickedTemplateId);
export const usePendingAttachments = () =>
  useComposerStore((s) => s.pendingAttachments);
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

export function useHighlightedOptionId() {
  const skills = useFilteredSkills();
  const chosen = useComposerStore((s) => s.highlightedOptionId);
  if (chosen === CREATE_SKILL_OPTION || skills.some((s) => s.id === chosen)) {
    return chosen as string;
  }
  return skills[0]?.id ?? CREATE_SKILL_OPTION;
}
