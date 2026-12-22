"use client";

import { useRef, useState } from "react";
import { ArrowUpIcon } from "lucide-react";
import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import {
  EASE,
  Mark,
  Scene,
  fadeIn,
  useReducedMotion,
  useTyped,
} from "./motion";
import { Caret, Meta, windowClass } from "./parts";

const notes = [
  { delay: 1.5, text: "Same as the parent: 2n → 2n. Think “copy”." },
  { delay: 2.2, text: "Halves the chromosome count: 2n → n. Think “mix”." },
  {
    delay: 2.9,
    text: "Only meiosis pairs homologues, so only meiosis can swap segments.",
  },
];

const QUESTION = "Why can’t crossing over happen in mitosis?";

// A lecture slide that StudyBot marks up while you watch
export function AnnotatedSlide() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  // The sheets behind drift apart while scrolling away
  const near = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 26]);
  const far = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 52]);

  return (
    <div ref={ref} className="mx-auto w-full max-w-[540px] lg:max-w-none">
      <p className="sr-only">
        Example: a slide on mitosis and meiosis with StudyBot&apos;s notes
        beside the key phrases, and a follow-up question being typed.
      </p>
      <div aria-hidden>
        <Scene amount={0.15}>
          <div className="grid gap-7 sm:grid-cols-[330px_minmax(0,1fr)] sm:gap-[26px]">
            <div className="relative mr-4 sm:mr-0 sm:h-[480px]">
              <Sheet y={far} rotate={3} x={16} drop={18} />
              <Sheet y={near} rotate={-1.5} x={8} drop={9} />
              <Slide />
            </div>
            <ol className="grid gap-5 sm:block sm:space-y-[30px] sm:pt-[70px]">
              {notes.map((note, i) => (
                <m.li
                  key={note.text}
                  variants={fadeIn(note.delay, { x: -10 })}
                  className="relative pl-3"
                >
                  <m.span
                    className="absolute inset-y-0 left-0 w-px origin-top bg-link"
                    variants={{
                      hidden: { scaleY: 0 },
                      shown: {
                        scaleY: 1,
                        transition: {
                          duration: 0.5,
                          ease: EASE,
                          delay: note.delay,
                        },
                      },
                    }}
                  />
                  <span className="mb-1.5 block font-mono text-[10px] text-link">
                    {i + 1} · STUDYBOT
                  </span>
                  <span className="block text-[13px] leading-[1.45]">
                    {note.text}
                  </span>
                </m.li>
              ))}
            </ol>
          </div>
          <Composer />
        </Scene>
      </div>
    </div>
  );
}

// A page of the deck behind the slide. It fans out from underneath.
function Sheet({
  y,
  x,
  drop,
  rotate,
}: {
  y: ReturnType<typeof useTransform<number, number>>;
  x: number;
  drop: number;
  rotate: number;
}) {
  return (
    <m.div className="absolute inset-0" style={{ y }}>
      <m.div
        className="size-full rounded-lg border border-input bg-card"
        variants={{
          hidden: { x: 0, y: 0, rotate: 0 },
          shown: {
            x,
            y: drop,
            rotate,
            transition: { duration: 1, ease: EASE, delay: 0.35 },
          },
        }}
      />
    </m.div>
  );
}

function Slide() {
  return (
    <m.div
      variants={fadeIn(0.1, { y: 24 })}
      className={cn(
        windowClass,
        "relative flex h-full flex-col gap-4 rounded-lg p-5 sm:p-6",
      )}
    >
      <div className="flex justify-between">
        <Meta>BIO 210 · Week 6</Meta>
        <Meta>Slide 14 / 24</Meta>
      </div>
      <p className="text-[21px] font-medium tracking-[-0.02em]">
        Mitosis vs. meiosis
      </p>
      <CellDiagram />
      <div className="space-y-3 text-[13px] leading-[1.6]">
        <p>
          Mitosis produces{" "}
          <Mark delay={1.3}>two genetically identical diploid cells</Mark>
          <NoteNumber n={1} />, used for growth and repair.
        </p>
        <p>
          Meiosis runs two divisions and yields{" "}
          <Mark delay={2}>four haploid gametes</Mark>
          <NoteNumber n={2} />, each one unique.
        </p>
        <p>
          Variation comes from{" "}
          <Mark delay={2.7}>crossing over in prophase I</Mark>
          <NoteNumber n={3} /> and independent assortment.
        </p>
      </div>
      <div className="mt-auto border-t border-border pt-4">
        <Meta className="text-[10px] text-faint">
          Week 6 — Cell division.pdf
        </Meta>
      </div>
    </m.div>
  );
}

function NoteNumber({ n }: { n: number }) {
  return <sup className="ml-0.5 font-mono text-[9px] text-link">{n}</sup>;
}

// Where each new cell ends up, and the parent cell it splits from
const cells = [
  { x: 82, y: 32, r: 11, from: { x: 22, y: 44 }, delay: 0.6 },
  { x: 82, y: 58, r: 11, from: { x: 22, y: 44 }, delay: 0.6 },
  { x: 218, y: 30, r: 8, from: { x: 168, y: 44 }, delay: 0.8 },
  { x: 218, y: 58, r: 8, from: { x: 168, y: 44 }, delay: 0.8 },
  { x: 256, y: 22, r: 6, from: { x: 218, y: 30 }, delay: 1.3 },
  { x: 272, y: 36, r: 6, from: { x: 218, y: 30 }, delay: 1.3 },
  { x: 256, y: 52, r: 6, from: { x: 218, y: 58 }, delay: 1.3 },
  { x: 272, y: 66, r: 6, from: { x: 218, y: 58 }, delay: 1.3 },
];

const links = [
  { d: "M44 44h18", delay: 0.6 },
  { d: "M190 44h14", delay: 0.8 },
  { d: "M232 30h10M232 58h10", delay: 1.3 },
];

// The parent cells divide: once for mitosis, twice for meiosis
function CellDiagram() {
  return (
    <svg
      viewBox="0 0 282 84"
      fill="none"
      strokeWidth="1.2"
      className="w-full stroke-foreground"
    >
      <g className="fill-muted-foreground font-mono" stroke="none" fontSize="9">
        <text x="0" y="10">
          MITOSIS
        </text>
        <text x="146" y="10">
          MEIOSIS
        </text>
      </g>
      <circle cx="22" cy="44" r="16" />
      <circle cx="168" cy="44" r="16" />
      {links.map((link) => (
        <m.path
          key={link.d}
          d={link.d}
          className="stroke-faint"
          variants={{
            hidden: { pathLength: 0, opacity: 0 },
            shown: {
              pathLength: 1,
              opacity: 1,
              transition: { duration: 0.5, delay: link.delay },
            },
          }}
        />
      ))}
      {cells.map((cell) => (
        <m.circle
          key={`${cell.x}-${cell.y}`}
          cx={cell.x}
          cy={cell.y}
          r={cell.r}
          variants={{
            hidden: {
              x: cell.from.x - cell.x,
              y: cell.from.y - cell.y,
              opacity: 0,
            },
            shown: {
              x: 0,
              y: 0,
              opacity: 1,
              transition: { duration: 0.8, ease: EASE, delay: cell.delay },
            },
          }}
        />
      ))}
    </svg>
  );
}

// The question types itself after the notes are in. An invisible copy keeps its space,
// so nothing moves while typing.
function Composer() {
  const [active, setActive] = useState(false);
  const typed = useTyped(QUESTION, active);

  return (
    <m.div
      variants={fadeIn(3.3, { y: 14 })}
      onAnimationComplete={() => setActive(true)}
      className="mt-9 flex items-center gap-3 rounded-[27px] border border-input bg-card p-2 pl-5 shadow-[0_12px_30px_rgb(0_0_0/0.06)] dark:shadow-none"
    >
      <span className="grid min-w-0 flex-1 text-sm *:col-start-1 *:row-start-1">
        <span className="invisible">{QUESTION}</span>
        <span>
          {typed}
          <Caret />
        </span>
      </span>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <ArrowUpIcon className="size-4" strokeWidth={2} />
      </span>
    </m.div>
  );
}
