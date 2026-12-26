// Sample data from the StudyBot designs. Replace once the backend is ready.

import type { Conversation, ThreadGroup } from "@/types/chat";
import type { Model, Provider } from "@/types/model";
import type { Skill } from "@/types/skill";
import type { User } from "@/types/user";

export const threadGroups: ThreadGroup[] = [
  {
    label: "Today",
    threads: [
      { id: "t1", title: "Mitosis vs meiosis, key differences" },
      { id: "t2", title: "Binary search in Python, explained" },
      { id: "t3", title: "Quiz: mitosis and meiosis" },
      { id: "t4", title: "Essay outline: causes of WWI" },
    ],
  },
  {
    label: "Previous 7 days",
    threads: [
      { id: "t5", title: "Krebs cycle summary for BIO 210" },
      { id: "t6", title: "Supply and demand shift practice" },
      { id: "t7", title: "Themes of ambition in Macbeth" },
      { id: "t8", title: "Thermodynamics problem set 4" },
      { id: "t9", title: "Integration by parts, worked steps" },
    ],
  },
  {
    label: "October",
    threads: [
      { id: "t10", title: "Lab report: enzyme kinetics" },
      { id: "t11", title: "French revolution timeline" },
    ],
  },
];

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

export const providers: Provider[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "gemini", name: "Google Gemini" },
  { id: "meta", name: "Meta" },
  { id: "deepseek", name: "DeepSeek" },
  { id: "mistral", name: "Mistral" },
  { id: "qwen", name: "Qwen" },
  { id: "grok", name: "Grok" },
];

export const models: Model[] = [
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    provider: "openai",
    description: "Balanced default for study help and essays",
    cost: 2,
    favourite: true,
    capabilities: ["images", "reasoning", "web"],
    reasoningLevels: ["low", "medium", "high", "extra-high"],
    defaultReasoning: "medium",
  },
  {
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    provider: "anthropic",
    description: "Careful writing, coding and long feedback",
    cost: 2,
    favourite: true,
    capabilities: ["images", "reasoning"],
    reasoningLevels: ["low", "medium", "high", "extra-high"],
    defaultReasoning: "medium",
  },
  {
    id: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    provider: "anthropic",
    description: "Deepest reasoning for dissertations and research",
    cost: 3,
    favourite: true,
    capabilities: ["images", "reasoning"],
    reasoningLevels: ["low", "medium", "high", "extra-high", "max"],
    defaultReasoning: "medium",
    locked: true,
  },
  {
    id: "gemini-3-8-flash",
    name: "Gemini 3.8 Flash",
    provider: "gemini",
    description: "Reads long PDFs and full slide decks fast",
    cost: 1,
    favourite: true,
    capabilities: ["images", "reasoning", "web"],
    reasoningLevels: ["low", "medium", "high"],
    defaultReasoning: "medium",
  },
  {
    id: "gemini-3-5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    provider: "gemini",
    description: "Quick answers at the lowest credit cost",
    cost: 1,
    favourite: false,
    capabilities: ["images"],
    reasoningLevels: ["low", "medium"],
    defaultReasoning: "low",
  },
  {
    id: "deepseek-v4",
    name: "DeepSeek V4",
    provider: "deepseek",
    description: "Strong at maths and step-by-step working",
    cost: 1,
    favourite: true,
    capabilities: ["reasoning"],
    reasoningLevels: ["low", "medium", "high", "extra-high"],
    defaultReasoning: "high",
  },
  {
    id: "grok-5",
    name: "Grok 5",
    provider: "grok",
    description: "Live web knowledge for current-events essays",
    cost: 3,
    favourite: true,
    capabilities: ["web"],
    reasoningLevels: ["low", "medium", "high"],
    defaultReasoning: "medium",
    locked: true,
  },
];

export const sampleConversation: Conversation = {
  course: "BIO 210",
  contextUsed: 18,
  messages: [
    {
      id: "m1",
      role: "user",
      text: "Using my lecture slides, compare mitosis and meiosis. Keep it short enough to revise from before Thursday's quiz.",
      attachments: [
        {
          id: "a1",
          name: "Week 6 — Cell division.pdf",
          kind: "pdf",
          meta: "PDF · 24 pages",
        },
        {
          id: "a2",
          name: "My lecture notes.docx",
          kind: "docx",
          meta: "DOCX · 3 pages",
        },
      ],
    },
    { id: "m2", role: "assistant", meta: "GPT-6 Luna · 2 sources · Humanized" },
  ],
};

export const user: User = {
  name: "Sara Malik",
  firstName: "Sara",
  email: "sara@uni.edu",
  initials: "SM",
  plan: "Pro",
};
