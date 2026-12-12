import { create } from "zustand";
import type { Skill } from "@/types/skill";

type SkillsStore = {
  skills: Skill[];
  actions: {
    skillsLoaded: (skills: Skill[]) => void;
    skillAdded: (skill: Skill) => void;
    skillRemoved: (id: string) => void;
  };
};

const useSkillsStore = create<SkillsStore>()((set) => ({
  skills: [],
  actions: {
    skillsLoaded: (skills) => set({ skills }),
    skillAdded: (skill) =>
      set((s) => ({
        skills: [
          { ...skill, isNew: true },
          ...s.skills.map((item) =>
            item.isNew ? { ...item, isNew: false } : item,
          ),
        ],
      })),
    skillRemoved: (id) =>
      set((s) => ({ skills: s.skills.filter((item) => item.id !== id) })),
  },
}));

export const useSkills = () => useSkillsStore((s) => s.skills);
export const useSkillsActions = () => useSkillsStore((s) => s.actions);
export const useSkill = (id: string | null) =>
  useSkillsStore((s) => s.skills.find((skill) => skill.id === id));
