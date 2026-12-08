import { create } from "zustand";
import { useSkill, useSkills } from "./skills-store";

// Id for the "Create skill" row at the top of the skills menu
export const CREATE_SKILL_OPTION = "create-skill";

type ComposerStore = {
  text: string;
  pickedSkillId: string | null;
  isWebSearchOn: boolean;
  // Stays true after Esc so the "/" menu stays closed until the user types
  isSkillsMenuDismissed: boolean;
  // Highlighted "/" menu row; null means the first skill
  highlightedOptionId: string | null;
  isCreateSkillOpen: boolean;
  actions: {
    textChanged: (text: string) => void;
    optionHighlighted: (optionId: string) => void;
    // Runs when the user picks a "/" menu row
    optionChosen: (optionId: string) => void;
    skillsMenuDismissed: () => void;
    skillRemoved: () => void;
    createSkillClosed: () => void;
    // Reopens the "/" menu after saving a new skill
    skillSaved: () => void;
    webSearchToggled: () => void;
    messageSent: () => void;
  };
};

// Helpers
// True while typing a slash command: "/" then no spaces
const isSlashCommand = (text: string) => /^\/\S*$/.test(text);

const canSend = (s: ComposerStore) =>
  s.text.trim().length > 0 || s.pickedSkillId !== null;

// Store
const useComposerStore = create<ComposerStore>()((set) => ({
  text: "",
  pickedSkillId: null,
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
    createSkillClosed: () => set({ isCreateSkillOpen: false }),
    skillSaved: () =>
      set({
        isCreateSkillOpen: false,
        text: "/",
        isSkillsMenuDismissed: false,
        highlightedOptionId: null,
      }),
    webSearchToggled: () => set((s) => ({ isWebSearchOn: !s.isWebSearchOn })),
    messageSent: () =>
      set((s) => (canSend(s) ? { text: "", pickedSkillId: null } : s)),
  },
}));

// State selectors
export const useComposerText = () => useComposerStore((s) => s.text);
export const useIsWebSearchOn = () => useComposerStore((s) => s.isWebSearchOn);
export const useIsCreateSkillOpen = () =>
  useComposerStore((s) => s.isCreateSkillOpen);

// Actions
export const useComposerActions = () => useComposerStore((s) => s.actions);

// Computed selectors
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

// Highlighted "/" menu row, defaulting to the first skill
export function useHighlightedOptionId() {
  const skills = useSkills();
  const chosen = useComposerStore((s) => s.highlightedOptionId);
  if (chosen === CREATE_SKILL_OPTION || skills.some((s) => s.id === chosen)) {
    return chosen as string;
  }
  return skills[0]?.id ?? CREATE_SKILL_OPTION;
}
