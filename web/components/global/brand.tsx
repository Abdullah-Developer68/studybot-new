import Image from "next/image";
import { PenToolIcon, SparklesIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { MODEL_ICONS } from "@/public/asset";
import type { ProviderId } from "@/types/model";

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

// LobeHub icons that are monochrome and should adapt to light/dark foreground
const monochromeProviders = new Set<ProviderId>(["openai"]);

// Renders the LobeHub SVG for a model provider
export function ProviderLogo({
  provider,
  className,
}: {
  provider: ProviderId;
  className?: string;
}) {
  const icon = MODEL_ICONS[provider];
  if (!icon) {
    return (
      <SparklesIcon
        aria-hidden
        className={cn("size-5 shrink-0", className)}
        strokeWidth={1.75}
      />
    );
  }

  if (monochromeProviders.has(provider)) {
    return (
      <span
        aria-hidden
        className={cn("inline-block size-5 shrink-0 bg-foreground", className)}
        style={{
          maskImage: `url(${icon.src})`,
          maskSize: "contain",
          maskRepeat: "no-repeat",
          maskPosition: "center",
        }}
      />
    );
  }

  return (
    <Image
      src={icon}
      alt=""
      aria-hidden
      width={20}
      height={20}
      className={cn("size-5 shrink-0", className)}
    />
  );
}
