import { cn } from "@/lib/utils";
import type { WallpaperName } from "@/types/landing";

const wallpapers: Record<WallpaperName, string> = {
  violet: "bg-[url(/landing/wallpaper-violet.svg)]",
  teal: "bg-[url(/landing/wallpaper-teal.svg)]",
  crimson: "bg-[url(/landing/wallpaper-crimson.svg)]",
  forest: "bg-[url(/landing/wallpaper-forest.svg)]",
  amber: "bg-[url(/landing/wallpaper-amber.svg)]",
};

// Layered waves that fill the parent box
export function Wallpaper({
  name,
  className,
}: {
  name: WallpaperName;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "absolute inset-0 bg-size-[100%_100%] bg-no-repeat",
        wallpapers[name],
        className,
      )}
    />
  );
}
