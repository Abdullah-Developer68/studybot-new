import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Main call to action. Every button leads to sign up, paid plans only change the label.
export function StartFree({
  label = "Start free",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Button
      asChild
      className={cn(
        "h-14 rounded-full bg-mn-ink px-7 text-base font-semibold tracking-[-0.01em] text-mn-on-ink hover:bg-mn-ink/85",
        className,
      )}
    >
      <Link href="/sign-up">{label}</Link>
    </Button>
  );
}
