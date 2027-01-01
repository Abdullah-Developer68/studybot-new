import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Main call to action
export function StartFree({ className }: { className?: string }) {
  return (
    <Button
      asChild
      className={cn(
        "h-14 rounded-full bg-mn-ink px-7 text-base font-semibold tracking-[-0.01em] text-mn-on-ink hover:bg-mn-ink/85",
        className,
      )}
    >
      <Link href="/sign-up">Start free</Link>
    </Button>
  );
}
