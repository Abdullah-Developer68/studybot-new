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

export const DEFAULT_MODEL_ID = "nemotron-3-5-super-vl";

export const FREE_EMBEDDING_MODELS = [
  "nvidia/nemotron-3.5-embed-1b:free",
  "nvidia/nemotron-3.5-embed-8b:free",
] as const;

export const PROVIDER_NAMES: Record<Provider["id"], string> = {
  meta: "Meta",
  nvidia: "NVIDIA",
  openrouter: "OpenRouter",
  liquid: "Liquid AI",
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
  deepseek: "DeepSeek",
  mistral: "Mistral",
  qwen: "Qwen",
  grok: "Grok",
};

export const providers: Provider[] = [
  { id: "nvidia", name: "NVIDIA" },
  { id: "openrouter", name: "OpenRouter" },
  { id: "liquid", name: "Liquid AI" },
  { id: "meta", name: "Meta" },
];

// Free OpenRouter models first (the first is the default), then optional Muse Ember
export const models: Model[] = [
  {
    id: "nemotron-3-5-super-vl",
    name: "Nemotron 3.5 Super VL (Free)",
    provider: "nvidia",
    description:
      "Balanced multimodal default for study help, slides and essays",
    cost: 1,
    favourite: true,
    capabilities: ["images", "reasoning"],
  },
  {
    id: "nemotron-3-5-lightning",
    name: "Nemotron 3.5 Lightning (Free)",
    provider: "nvidia",
    description: "Fast responses for quick questions and revision notes",
    cost: 1,
    favourite: true,
    capabilities: ["reasoning"],
  },
  {
    id: "nemotron-3-ultra",
    name: "Nemotron 3 Ultra 550B (Free)",
    provider: "nvidia",
    description: "Deep reasoning for complex maths, proofs and essays",
    cost: 2,
    favourite: true,
    capabilities: ["reasoning"],
  },
  {
    id: "openrouter-free",
    name: "OpenRouter Auto (Free)",
    provider: "openrouter",
    description: "Automatically routes to an available free model",
    cost: 1,
    favourite: true,
    capabilities: ["images", "reasoning"],
  },
  {
    id: "nemotron-3-nano-omni",
    name: "Nemotron 3 Nano Omni (Free)",
    provider: "nvidia",
    description: "Compact multimodal model for everyday coursework",
    cost: 1,
    favourite: false,
    capabilities: ["images", "reasoning"],
  },
  {
    id: "lfm-3-1-7b",
    name: "Liquid LFM3 1.7B (Free)",
    provider: "liquid",
    description: "Lightweight model for quick summaries and practice drills",
    cost: 1,
    favourite: false,
    capabilities: ["reasoning"],
  },
  {
    id: "muse-ember-1-1",
    name: "Muse Ember 1.1",
    provider: "meta",
    description:
      "Meta's 1M-context model that reads PDFs, images, audio and video",
    cost: 1,
    favourite: true,
    capabilities: ["images", "reasoning"],
  },
];

export const sampleConversation: Conversation = {
  id: "sample",
  title: "Mitosis vs meiosis, key differences",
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
    {
      id: "m2",
      role: "assistant",
      text: "Mitosis makes 2 identical diploid cells; meiosis makes 4 haploid gametes.",
      meta: "Nemotron 3.5 Super VL (Free) · 2 sources · Humanized",
    },
  ],
};

export const user: User = {
  id: "demo",
  name: "Sara Malik",
  firstName: "Sara",
  email: "sara@uni.edu",
  emailVerified: true,
  initials: "SM",
  plan: "Pro",
  planTier: "pro",
  billingInterval: "year",
  creditsUsed: 0,
  creditsLimit: 2000,
  creditsBalance: 2000,
};
