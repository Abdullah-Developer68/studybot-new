"use client";

import { useContextUsed } from "@/zustand/stores/conversation-store";

// Ring showing how much of the context window is used
export function ContextMeter() {
  const value = useContextUsed();
  if (value === undefined) return null;

  const r = 6;
  const circumference = 2 * Math.PI * r;
  return (
    <span
      className="inline-flex h-8 items-center gap-1.5 px-2 font-mono text-xs font-medium text-muted-foreground"
      title={`${value}% of the context window used`}
    >
      <svg viewBox="0 0 16 16" className="size-3.5 -rotate-90" aria-hidden>
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.25}
          strokeWidth={2}
        />
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          strokeLinecap="round"
        />
      </svg>
      {value}%
    </span>
  );
}
