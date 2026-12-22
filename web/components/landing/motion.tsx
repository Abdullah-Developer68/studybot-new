"use client";

import { useEffect, useState } from "react";
import { LazyMotion, MotionConfig, type Variants } from "motion/react";
import * as m from "motion/react-m";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

// Fast start, soft landing
export const EASE = [0.22, 1, 0.36, 1] as const;

const loadFeatures = () => import("./motion-features").then((f) => f.default);

// Motion for the whole page. People who ask for less motion get fades only.
export function LandingMotion({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

// Lifts its content into place the first time it scrolls into view
export function Reveal({
  delay = 0,
  className,
  children,
}: {
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.8, ease: EASE, delay }}
    >
      {children}
    </m.div>
  );
}

// Starts the "shown" step of everything inside it once it is in view
export function Scene({
  amount = 0.3,
  className,
  children,
}: {
  amount?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <m.div
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount }}
    >
      {children}
    </m.div>
  );
}

// A step inside a Scene: fades in after `delay` seconds
export function fadeIn(delay: number, from: { x?: number; y?: number } = {}) {
  return {
    hidden: { opacity: 0, ...from },
    shown: {
      opacity: 1,
      x: 0,
      y: 0,
      transition: { duration: 0.6, ease: EASE, delay },
    },
  } satisfies Variants;
}

const markColors = {
  link: "[--mark:var(--link-tint)]",
  caution: "[--mark:color-mix(in_srgb,var(--caution)_28%,transparent)]",
  success: "[--mark:color-mix(in_srgb,var(--success)_20%,transparent)]",
};

// A highlighter drawn across the words. Used inside a Scene.
export function Mark({
  delay,
  color = "link",
  className,
  children,
}: {
  delay: number;
  color?: keyof typeof markColors;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <m.mark
      className={cn(
        "rounded-[3px] bg-transparent bg-linear-to-r from-(--mark) to-(--mark) bg-no-repeat px-0.5 text-inherit",
        markColors[color],
        className,
      )}
      variants={{
        hidden: { backgroundSize: "0% 100%" },
        shown: {
          backgroundSize: "100% 100%",
          transition: { duration: 0.7, ease: [0.6, 0, 0.2, 1], delay },
        },
      }}
    >
      {children}
    </m.mark>
  );
}

export function useReducedMotion() {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

// Types the text one letter at a time once `active` is on
export function useTyped(text: string, active: boolean, delay = 0) {
  const reduced = useReducedMotion();
  const [typed, setTyped] = useState({ text, length: 0 });
  // A new text starts from the beginning
  const length = typed.text === text ? typed.length : 0;
  const done = length >= text.length;

  useEffect(() => {
    if (!active || reduced || done) return;
    const timer = setTimeout(
      () => setTyped({ text, length: length + 1 }),
      length === 0 ? delay : 38,
    );
    return () => clearTimeout(timer);
  }, [active, reduced, done, text, length, delay]);

  return reduced ? text : text.slice(0, length);
}
