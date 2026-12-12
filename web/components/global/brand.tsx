import {
  CpuIcon,
  DropletsIcon,
  PenToolIcon,
  RouteIcon,
  SparklesIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProviderId } from "@/types/model";

const MASK_PROVIDERS = new Set<ProviderId>([
  "openai",
  "anthropic",
  "gemini",
  "meta",
  "deepseek",
  "mistral",
  "qwen",
  "grok",
]);

// StudyBot logo mark
export function StudyBotMark({
  className,
  iconClassName,
}: {
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-[26px] shrink-0 items-center justify-center rounded-[7px] bg-primary text-primary-foreground",
        className,
      )}
    >
      <PenToolIcon className={cn("size-4", iconClassName)} strokeWidth={1.75} />
    </span>
  );
}

// Uses CSS mask for bundled SVG icons and inline icons for free OpenRouter providers
export function ProviderLogo({
  provider,
  className,
}: {
  provider: ProviderId;
  className?: string;
}) {
  if (provider === "nvidia") {
    return (
      <CpuIcon
        aria-hidden
        className={cn("size-5 shrink-0", className)}
        strokeWidth={1.75}
      />
    );
  }
  if (provider === "openrouter") {
    return (
      <RouteIcon
        aria-hidden
        className={cn("size-5 shrink-0", className)}
        strokeWidth={1.75}
      />
    );
  }
  if (provider === "liquid") {
    return (
      <DropletsIcon
        aria-hidden
        className={cn("size-5 shrink-0", className)}
        strokeWidth={1.75}
      />
    );
  }
  if (!MASK_PROVIDERS.has(provider)) {
    return (
      <SparklesIcon
        aria-hidden
        className={cn("size-5 shrink-0", className)}
        strokeWidth={1.75}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn("inline-block size-5 shrink-0 bg-current", className)}
      style={{
        maskImage: `url(/icons/models/${provider}.svg)`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
}
