import { cn } from "@/lib/utils";

// Floating windows on the page: demos, slides and cards
export const windowClass =
  "border border-input bg-card shadow-[0_24px_60px_rgb(0_0_0/0.08)] dark:shadow-[0_24px_60px_rgb(0_0_0/0.45)]";

// One band of the page: a line below it, and side rails on wide screens
export function Band({
  id,
  className,
  innerClassName,
  children,
}: {
  id?: string;
  className?: string;
  innerClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-16 border-b border-border", className)}
    >
      <div
        className={cn(
          "mx-auto w-full max-w-[1320px] border-border px-5 py-16 sm:px-8 sm:py-24 lg:px-12 min-[1360px]:border-x xl:px-16",
          innerClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

// The "[ 02 ] ASK" line above a heading
export function Kicker({
  number,
  children,
}: {
  number: string;
  children: React.ReactNode;
}) {
  return (
    <p className="font-mono text-xs tracking-[0.06em] text-muted-foreground uppercase">
      <span className="mr-2.5 text-foreground">[ {number} ]</span>
      {children}
    </p>
  );
}

// Section heading: a grey first line, then an ink second line
export function TwoToneHeading({
  first,
  second,
}: {
  first: string;
  second: string;
}) {
  return (
    <h2 className="text-[30px] leading-[1.14] font-medium tracking-[-0.03em] text-balance sm:text-[38px] lg:max-xl:text-[34px]">
      <span className="block text-faint">{first} </span>
      <span className="block">{second}</span>
    </h2>
  );
}

// Small label in the mono font
export function Meta({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn("font-mono text-[11px] text-muted-foreground", className)}
    >
      {children}
    </span>
  );
}

// Blinking text cursor
export function Caret() {
  return (
    <span className="ml-0.5 inline-block h-[15px] w-[1.5px] animate-caret-blink bg-foreground align-[-2px] motion-reduce:hidden" />
  );
}
