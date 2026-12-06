"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useMounted } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", label: "Light mode", Icon: SunIcon },
  { value: "dark", label: "Dark mode", Icon: MoonIcon },
] as const;

// Light/dark toggle: pill on desktop/tablet, single icon on phones
export function ThemeToggle({
  variant = "segmented",
  className,
}: {
  variant?: "segmented" | "icon";
  className?: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const current = mounted ? resolvedTheme : undefined;

  if (variant === "icon") {
    const isDark = current === "dark";
    return (
      <Button
        variant="ghost"
        size="icon"
        className={cn("text-foreground", className)}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        onClick={() => setTheme(isDark ? "light" : "dark")}
      >
        {isDark ? (
          <SunIcon className="size-[18px]" />
        ) : (
          <MoonIcon className="size-[18px]" />
        )}
      </Button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn(
        "flex gap-0.5 rounded-full border border-input bg-card p-0.5",
        className,
      )}
    >
      {options.map(({ value, label, Icon }) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              "flex h-[26px] w-7 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
              on && "bg-muted text-foreground",
            )}
          >
            <Icon className="size-4" strokeWidth={1.75} />
          </button>
        );
      })}
    </div>
  );
}
