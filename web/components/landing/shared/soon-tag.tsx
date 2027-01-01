import { COMING_SOON } from "@/components/landing/data";
import { cn } from "@/lib/utils";
import type { LandingFeature } from "@/types/landing";

// "Coming soon" label. Shows nothing once the feature is live (see COMING_SOON).
export function SoonTag({
  feature,
  tone = "page",
  className,
}: {
  feature?: LandingFeature;
  // "zone" is for the black sections
  tone?: "page" | "zone";
  className?: string;
}) {
  if (!feature || !COMING_SOON[feature]) return null;

  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center rounded-full px-2 align-middle text-xs font-medium tracking-normal whitespace-nowrap",
        tone === "zone"
          ? "bg-mn-z-amber/15 text-mn-z-amber"
          : "bg-mn-amber/10 text-mn-amber",
        className,
      )}
    >
      Coming soon
    </span>
  );
}
