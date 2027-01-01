import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// App window frame. The screen inside is cut off by whatever box holds it.
export function MacWindow({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-t-[14px] bg-mn-win shadow-mn-window",
        className,
      )}
    >
      <div
        aria-hidden
        className="relative flex h-[34px] items-center justify-center border-b border-mn-win-line bg-mn-win-bar px-20"
      >
        <span className="absolute left-3.5 flex gap-2">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </span>
        <span className="truncate text-xs font-semibold tracking-[-0.01em] text-mn-body">
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}
