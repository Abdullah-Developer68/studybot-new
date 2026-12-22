"use client";

import Link from "next/link";
import * as m from "motion/react-m";
import { Button } from "@/components/ui/button";
import { EASE, Reveal, Scene, fadeIn } from "./motion";
import { Band } from "./parts";

const lines = [
  { text: "Week 1 starts", className: "block text-faint" },
  { text: "whenever you do.", className: "block" },
];

export function ClosingSection() {
  return (
    <Band innerClassName="flex flex-col items-center py-24 text-center sm:py-32">
      <Scene amount={0.6}>
        <h2 className="text-[clamp(38px,11vw,88px)] leading-none font-medium tracking-[-0.045em]">
          {lines.map(({ text, className }, i) => (
            <span
              key={text}
              className="-mb-[0.16em] block overflow-hidden pb-[0.16em]"
            >
              <m.span
                className={className}
                variants={{
                  hidden: { y: "110%" },
                  shown: {
                    y: 0,
                    transition: { duration: 0.9, ease: EASE, delay: i * 0.1 },
                  },
                }}
              >
                {text}{" "}
              </m.span>
            </span>
          ))}
        </h2>
      </Scene>
      <Reveal
        delay={0.15}
        className="mt-10 flex flex-wrap justify-center gap-3"
      >
        <Button asChild className="h-11 rounded-full px-6 sm:h-10 sm:px-5">
          <Link href="/sign-up">Start free</Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-11 rounded-full bg-card px-6 sm:h-10 sm:px-5"
        >
          <Link href="/pricing">Compare plans</Link>
        </Button>
      </Reveal>
      <Scene amount={1} className="mt-14 w-full max-w-[480px]">
        <RewindRuler />
      </Scene>
    </Band>
  );
}

// The dot runs back from the last week to the first one
function RewindRuler() {
  return (
    <div aria-hidden className="relative h-9 font-mono text-[10px]">
      <div className="absolute inset-x-0 top-[5px] grid grid-cols-12 border-t border-border">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="h-2 w-px bg-faint" />
        ))}
      </div>
      <m.div
        className="absolute inset-x-0 top-0"
        variants={{
          hidden: { x: "91.7%" },
          shown: {
            x: 0,
            transition: { duration: 1.8, ease: [0.6, 0, 0.2, 1], delay: 0.2 },
          },
        }}
      >
        <span className="absolute left-[4.17%] -ml-[5px] size-2.5 rounded-full bg-link" />
      </m.div>
      <m.span
        variants={fadeIn(1.8)}
        className="absolute bottom-0 left-[4.17%] -translate-x-1/2 text-link"
      >
        W1
      </m.span>
      <span className="absolute right-[4.17%] bottom-0 translate-x-1/2 text-faint">
        W12
      </span>
    </div>
  );
}
