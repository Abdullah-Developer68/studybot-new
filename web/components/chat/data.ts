// Sample skills from the StudyBot designs. Replace once skills are saved in the database.

import type { Skill } from "@/types/skill";

export const skills: Skill[] = [
  {
    id: "s1",
    name: "Exam revision",
    description: "Flashcards and a 7-day plan from your notes",
    command: "revise",
  },
  {
    id: "s2",
    name: "Harvard referencing",
    description: "Checks and formats every citation",
    command: "cite",
  },
  {
    id: "s3",
    name: "Explain like a tutor",
    description: "Step by step, with a check question at the end",
    command: "tutor",
  },
  {
    id: "s4",
    name: "Lab report checker",
    description: "Method, results and units against IMRaD",
    command: "labcheck",
  },
  {
    id: "s5",
    name: "Essay feedback",
    description: "Argument, structure and clarity notes",
    command: "feedback",
  },
];
