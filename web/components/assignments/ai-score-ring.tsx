"use client";

import { cn } from "@/lib/utils";

// Circular donut ring matching the Figcraft AI / Mixed / Human breakdown
export function AiScoreRing({
  aiPct,
  mixedPct = 0,
  size = 24,
  strokeWidth = 3.5,
  showLabel = false,
  className,
}: {
  aiPct: number;
  mixedPct?: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
  className?: string;
}) {
  const clampedAi = Math.max(0, Math.min(100, aiPct));
  const clampedMixed = Math.max(0, Math.min(100 - clampedAi, mixedPct));
  const clampedHuman = Math.max(0, 100 - clampedAi - clampedMixed);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const aiLen = (clampedAi / 100) * circumference;
  const mixedLen = (clampedMixed / 100) * circumference;
  const humanLen = (clampedHuman / 100) * circumference;

  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-muted"
          strokeWidth={strokeWidth}
        />
        {clampedHuman > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#16a34a"
            strokeWidth={strokeWidth}
            strokeDasharray={`${humanLen} ${circumference}`}
            strokeDashoffset={-(aiLen + mixedLen)}
          />
        )}
        {clampedMixed > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#eab308"
            strokeWidth={strokeWidth}
            strokeDasharray={`${mixedLen} ${circumference}`}
            strokeDashoffset={-aiLen}
          />
        )}
        {clampedAi > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#dc2626"
            strokeWidth={strokeWidth}
            strokeDasharray={`${aiLen} ${circumference}`}
            strokeDashoffset={0}
          />
        )}
      </svg>
      {showLabel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="text-xl font-semibold tracking-tight">
            {Math.round(clampedAi)}%
          </span>
          <span className="mt-0.5 text-[11px] text-muted-foreground">AI</span>
        </div>
      )}
    </div>
  );
}
