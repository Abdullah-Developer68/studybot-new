import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Look-only pieces for section titles, so every section keeps the same type scale

export function SectionHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 text-center md:gap-5 xl:gap-[22px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

// "giant" is used for the few biggest statements on the page
export function SectionTitle({
  size = "section",
  className,
  children,
}: {
  size?: "section" | "giant";
  className?: string;
  children: ReactNode;
}) {
  return (
    <h2
      className={cn(
        "font-semibold text-mn-ink",
        size === "section" &&
          "text-[clamp(30px,9.5vw,38px)] leading-[1.04] tracking-[-0.04em] md:text-[54px] md:leading-[1.02] xl:text-[68px] xl:tracking-[-0.05em]",
        size === "giant" &&
          "text-[clamp(38px,12.3vw,48px)] leading-[1.02] tracking-[-0.04em] md:text-[72px] md:leading-none md:tracking-[-0.05em] xl:text-[92px]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function SectionLead({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "max-w-[330px] text-[17px] leading-[1.52] tracking-normal text-balance text-mn-body md:max-w-[520px] md:text-xl md:leading-[1.5] md:tracking-[-0.01em] xl:max-w-[560px]",
        className,
      )}
    >
      {children}
    </p>
  );
}

// Handwritten note, tilted a little
export function HandNote({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "font-hand text-[27px] leading-[1.05] font-medium tracking-normal text-mn-amber",
        className,
      )}
    >
      {children}
    </p>
  );
}
