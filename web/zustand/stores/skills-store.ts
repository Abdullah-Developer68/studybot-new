import { create } from "zustand";
import { skills as initialSkills } from "@/components/chat/data";
import type { Skill } from "@/types/skill";

type SkillDraft = Pick<Skill, "name" | "command"> & { instructions: string };

type SkillsStore = {
  skills: Skill[];
  actions: {
    // Adds the new skill at the top and marks it as new
    skillCreated: (draft: SkillDraft) => void;
  };
};

// Store
const useSkillsStore = create<SkillsStore>()((set) => ({
  skills: initialSkills,
  actions: {
    skillCreated: (draft) =>
      set((s) => ({
        skills: [
          {
            id: crypto.randomUUID(),
            name: draft.name,
            command: draft.command,
            description: draft.instructions.split("\n")[0],
            instructions: draft.instructions,
            isNew: true,
          },
          ...s.skills.map((skill) =>
            skill.isNew ? { ...skill, isNew: false } : skill,
          ),
        ],
      })),
  },
}));

// State selectors
export const useSkills = () => useSkillsStore((s) => s.skills);

// Actions
export const useSkillsActions = () => useSkillsStore((s) => s.actions);

// Computed selectors
export const useSkill = (id: string | null) =>
  useSkillsStore((s) => s.skills.find((skill) => skill.id === id));
