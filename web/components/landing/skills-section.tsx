"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, useInView } from "motion/react";
import * as m from "motion/react-m";
import { STARTER_SKILLS } from "@/lib/starter-skills";
import { cn } from "@/lib/utils";
import { EASE, Reveal, useReducedMotion, useTyped } from "./motion";
import {
  Band,
  Caret,
  Kicker,
  Meta,
  TwoToneHeading,
  windowClass,
} from "./parts";

// Height of a menu row, so the highlight can glide between them
const ROW = 48;
const SHOW_FOR = 3200;

export function SkillsSection() {
  return (
    <Band
      id="skills"
      className="bg-card"
      innerClassName="grid items-center gap-12 lg:grid-cols-2 lg:gap-20"
    >
      <Reveal className="flex flex-col gap-6">
        <Kicker number="06">Skills</Kicker>
        <TwoToneHeading
          first="Save the prompt once."
          second="Run it with a slash."
        />
        <p className="max-w-[440px] text-base leading-[1.55] text-muted-foreground">
          Type / in the chat to run a saved prompt. Five are ready when you sign
          up, and you can write your own for the things you ask every week.
        </p>
      </Reveal>
      <Reveal delay={0.1}>
        <SlashMenu />
      </Reveal>
    </Band>
  );
}

// Walks through the skills by itself until the visitor picks one
function SlashMenu() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(false);
  const skill = STARTER_SKILLS[index];
  const typed = useTyped(`/${skill.command}`, inView);
  const playing = inView && !reduced && !picked;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % STARTER_SKILLS.length),
      SHOW_FOR,
    );
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <div ref={ref} className="mx-auto w-full max-w-[540px]">
      <div className={cn(windowClass, "rounded-xl p-1.5")}>
        <ul className="relative">
          <m.li
            aria-hidden
            className="absolute inset-x-0 top-0 rounded-lg bg-muted"
            style={{ height: ROW }}
            initial={false}
            animate={{ y: index * ROW }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
          />
          {STARTER_SKILLS.map((s, i) => (
            <li key={s.command} className="relative">
              <button
                type="button"
                aria-pressed={i === index}
                onClick={() => {
                  setPicked(true);
                  setIndex(i);
                }}
                style={{ height: ROW }}
                className="flex w-full items-center justify-between gap-4 rounded-lg px-3.5 text-left text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {s.name}
                <span
                  className={cn(
                    "font-mono text-xs font-normal transition-colors",
                    i === index ? "text-skill" : "text-muted-foreground",
                  )}
                >
                  /{s.command}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mx-2 mt-1.5 flex min-h-[74px] items-center border-t border-border px-1.5 py-3 text-[13px] leading-[1.55] text-muted-foreground">
          <AnimatePresence mode="wait" initial={false}>
            <m.p
              key={skill.command}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE }}
            >
              {skill.instructions}
            </m.p>
          </AnimatePresence>
        </div>
      </div>
      <div
        aria-hidden
        className="mt-3 flex h-[52px] items-center justify-between rounded-full border border-input bg-card px-5 text-sm"
      >
        <span>
          <span className="rounded-sm bg-skill-tint px-1 py-0.5 text-skill">
            {typed || "/"}
          </span>
          <Caret />
        </span>
        <Meta>Enter to use</Meta>
      </div>
    </div>
  );
}
