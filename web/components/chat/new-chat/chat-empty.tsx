"use client";

import {
  FileTextIcon,
  LightbulbIcon,
  ListChecksIcon,
  PencilLineIcon,
} from "lucide-react";
import { StudyBotMark } from "@/components/global/brand";
import { useComposerActions } from "@/zustand/stores/composer-store";
import { useUser } from "@/zustand/stores/user-store";

const suggestions = [
  {
    title: "Summarise a lecture",
    description: "Upload slides, get key points to revise.",
    prompt:
      "Summarise my lecture notes into 5 concise revision bullet points with key definitions.",
    Icon: FileTextIcon,
  },
  {
    title: "Explain a concept",
    description: "Step by step, at your level.",
    prompt:
      "Explain mitosis vs meiosis step by step for an undergraduate biology exam.",
    Icon: LightbulbIcon,
  },
  {
    title: "Quiz me",
    description: "Practice questions from your notes.",
    prompt:
      "Quiz me on the causes of World War I with 4 multiple-choice questions.",
    Icon: ListChecksIcon,
  },
  {
    title: "Outline an essay",
    description: "Turn a prompt into a plan in Write.",
    prompt:
      "Create an APA 7th essay outline on the causes of the First World War (1,500 words).",
    Icon: PencilLineIcon,
  },
];

export function ChatGreeting() {
  const { firstName } = useUser();

  return (
    <div className="flex flex-col items-center gap-3.5 text-center">
      <StudyBotMark className="size-12 rounded-xl" iconClassName="size-6" />
      <div>
        <h1 className="text-[22px] font-medium tracking-[-0.03em] text-balance sm:text-2xl">
          What are we studying today, {firstName}?
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Ask a question, or drop in lecture slides, notes or a reading
          <span className="hidden sm:inline"> to get started</span>.
        </p>
      </div>
    </div>
  );
}

export function ChatSuggestions() {
  const { textChanged } = useComposerActions();

  return (
    <div className="grid gap-2 sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-4">
      {suggestions.map(({ title, description, prompt, Icon }) => (
        <button
          key={title}
          type="button"
          onClick={() => textChanged(prompt)}
          className="flex items-center gap-3 rounded-lg border border-border bg-card p-3.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-col sm:items-start sm:gap-2.5"
        >
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-md text-foreground sm:bg-muted">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
          <span>
            <span className="block text-[13.5px] font-medium">{title}</span>
            <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-muted-foreground">
              {description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function ChatDisclaimer() {
  return (
    <p className="text-center text-xs text-muted-foreground">
      StudyBot can make mistakes. Check important facts against your course
      materials.
    </p>
  );
}
