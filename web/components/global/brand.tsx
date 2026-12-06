import { PenToolIcon } from "lucide-react";
import { cn } from "@/lib/utils";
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

// Uses CSS mask so the logo matches the current text color
export function ProviderLogo({
  provider,
  className,
}: {
  provider: ProviderId;
  className?: string;
}) {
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
