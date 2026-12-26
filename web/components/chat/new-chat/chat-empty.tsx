"use client";

import { StudyBotMark } from "@/components/global/brand";
import { useFirstName } from "@/zustand/stores/user-store";

export function ChatGreeting() {
  const firstName = useFirstName();

  return (
    <div className="flex flex-col items-center gap-3.5 text-center">
      <StudyBotMark className="size-12 rounded-xl" iconClassName="size-6" />
      <div>
        <h1 className="text-[22px] font-medium tracking-[-0.03em] text-balance sm:text-2xl">
          What are we studying today{firstName && `, ${firstName}`}?
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Ask a question, or drop in lecture slides, notes or a reading
          <span className="hidden sm:inline"> to get started</span>.
        </p>
      </div>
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
