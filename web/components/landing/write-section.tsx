"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useEssayTemplate,
  useLandingActions,
  useRewrite,
} from "@/zustand/stores/landing-store";
import { essayTemplates } from "./data";
import { EASE, Mark, Reveal, Scene, fadeIn } from "./motion";
import { Band, Kicker, Meta, TwoToneHeading, windowClass } from "./parts";

const ORIGINAL =
  "In today’s rapidly evolving landscape, it is crucial to delve into the multifaceted implications of this transformative technology.";
const REWRITE =
  "Before weighing the risks, it helps to ask who has to carry them.";

// AI score of the sample essay, before and after the rewrite
const SCORE = { before: 38, after: 9 };

const swap = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.2, ease: EASE },
};

export function WriteSection() {
  return (
    <Band id="write">
      <Reveal className="grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-16">
        <div className="flex flex-col gap-6">
          <Kicker number="04">Write</Kicker>
          <TwoToneHeading
            first="You write the essay."
            second="We keep it sounding like you."
          />
        </div>
        <p className="text-base leading-[1.55] text-muted-foreground">
          Draft in a real editor with 12 academic templates. StudyBot marks the
          sentences that read machine-made and offers a rewrite, and it can
          leave every citation and quote as it is.
        </p>
      </Reveal>
      <Reveal delay={0.1} className="mt-10 sm:mt-14">
        <Scene
          amount={0.35}
          className={cn(
            windowClass,
            "grid overflow-hidden rounded-xl lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]",
          )}
        >
          <Essay />
          <ScorePanel />
        </Scene>
      </Reveal>
    </Band>
  );
}

function Essay() {
  return (
    <div className="p-5 sm:p-8 xl:px-14 xl:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <Meta className="text-foreground">Germline editing essay</Meta>
        <Meta>1,842 / 2,000 words · Saved</Meta>
      </div>
      <EssayTop />
      <div className="mt-5 space-y-4 font-serif text-[17px] leading-[1.7]">
        <p>
          Editing an embryo’s genome changes a person who cannot yet agree to
          it. Critics argue that this alone should pause clinical use until
          there is wide public agreement{" "}
          <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
            (Okafor, 2021)
          </span>
          .
        </p>
        <p>
          <FlaggedSentence /> Yet the strongest objection is not about safety at
          all.
        </p>
      </div>
      <Suggestion />
    </div>
  );
}

// Title and name lines, set the way the picked citation style wants them
function EssayTop() {
  const picked = useEssayTemplate();
  const template =
    essayTemplates.find((t) => t.name === picked) ?? essayTemplates[0];
  const lines = (
    <div className={cn("text-[13px] leading-[1.6]", template.top)}>
      {template.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );

  return (
    <div className="mt-6 flex min-h-[140px] flex-col justify-center font-serif sm:min-h-[122px]">
      <AnimatePresence mode="wait" initial={false}>
        <m.div key={template.name} {...swap} className="space-y-2">
          {template.linesFirst && lines}
          <h3
            className={cn(
              "text-xl leading-tight text-balance sm:text-2xl",
              template.title,
            )}
          >
            Germline editing and the limits of consent
          </h3>
          {!template.linesFirst && lines}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

function FlaggedSentence() {
  const rewrite = useRewrite();
  if (rewrite === "kept") return <span>{ORIGINAL}</span>;
  if (rewrite === "offered") {
    return (
      <Mark delay={0.5} color="caution">
        {ORIGINAL}
      </Mark>
    );
  }
  return (
    <m.span
      initial="hidden"
      animate="shown"
      variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
    >
      <Mark delay={0.05} color="success">
        {REWRITE}
      </Mark>
    </m.span>
  );
}

function Suggestion() {
  const rewrite = useRewrite();
  const { rewriteUsed, originalKept, rewriteUndone } = useLandingActions();

  return (
    <m.div
      variants={fadeIn(1.1, { y: 14 })}
      className="mt-6 min-h-[136px] max-w-[560px] rounded-lg border border-input p-4 sm:px-5"
    >
      <AnimatePresence mode="wait" initial={false}>
        {rewrite === "offered" ? (
          <m.div key="offer" {...swap}>
            <Meta className="flex items-center gap-2 text-foreground uppercase">
              <span className="size-[7px] rounded-full bg-caution" />
              Flagged · reads AI-written
            </Meta>
            <p className="mt-2.5 font-serif text-base leading-snug">
              Suggested: “{REWRITE}”
            </p>
            <div className="mt-3.5 flex gap-1.5">
              <Button onClick={rewriteUsed} className="rounded-full px-4">
                Use rewrite
              </Button>
              <Button
                onClick={originalKept}
                variant="ghost"
                className="rounded-full px-4"
              >
                Keep mine
              </Button>
            </div>
          </m.div>
        ) : (
          <m.div key={rewrite} {...swap}>
            <Meta className="flex items-center gap-2 text-foreground uppercase">
              <span
                className={cn(
                  "size-[7px] rounded-full",
                  rewrite === "used" ? "bg-success" : "bg-faint",
                )}
              />
              {rewrite === "used" ? "Rewritten" : "Kept as you wrote it"}
            </Meta>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              {rewrite === "used"
                ? "One sentence changed. The citation above it was not touched."
                : "It is your essay. StudyBot only suggests."}
            </p>
            <Button
              onClick={rewriteUndone}
              variant="outline"
              className="mt-3.5 rounded-full px-4"
            >
              Undo
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </m.div>
  );
}

function ScorePanel() {
  const rewrite = useRewrite();
  const picked = useEssayTemplate();
  const { essayTemplatePicked } = useLandingActions();
  const rows = [
    { label: "Passages flagged", value: rewrite === "offered" ? "1" : "0" },
    { label: "Citations changed", value: "0" },
    { label: "Exports", value: "Word · PDF" },
  ];

  return (
    <div className="flex flex-col gap-6 border-border p-5 max-lg:border-t sm:p-8 lg:border-l">
      <Meta className="uppercase">AI score</Meta>
      <Gauge score={rewrite === "used" ? SCORE.after : SCORE.before} />
      <dl className="border-t border-border">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="flex justify-between border-b border-border py-2.5 text-sm"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono text-[13px]">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <Meta className="uppercase">Template</Meta>
        <div
          role="radiogroup"
          aria-label="Essay template"
          className="mt-3 flex flex-wrap items-center gap-1.5"
        >
          {essayTemplates.map(({ name }) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={picked === name}
              onClick={() => essayTemplatePicked(name)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[13px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                picked === name
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:border-foreground",
              )}
            >
              {name}
            </button>
          ))}
          <span className="px-2 text-[13px] text-muted-foreground">
            +8 more
          </span>
        </div>
      </div>
    </div>
  );
}

// Arc of the dial between two scores (0 to 100)
function arc(from: number, to: number) {
  const point = (score: number) => {
    const angle = Math.PI * (1 - score / 100);
    const x = 120 + 100 * Math.cos(angle);
    const y = 110 - 100 * Math.sin(angle);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  return `M${point(from)}A100 100 0 0 1 ${point(to)}`;
}

const zones = [
  { d: arc(0, 32.5), className: "stroke-success" },
  { d: arc(33.5, 65.5), className: "stroke-caution" },
  { d: arc(66.5, 100), className: "stroke-destructive" },
];

// 0% points left, 100% points right
const needleAt = (score: number) => -90 + score * 1.8;

function Gauge({ score }: { score: number }) {
  return (
    <div className="flex flex-col items-center">
      <div aria-hidden className="relative w-[220px]">
        <svg viewBox="0 0 240 118" fill="none" strokeWidth="10">
          {zones.map((zone) => (
            <path key={zone.d} d={zone.d} className={zone.className} />
          ))}
        </svg>
        <div className="absolute bottom-[7.5px] left-1/2 -ml-px h-[74px] w-0.5">
          <m.div
            className="size-full origin-bottom rounded-full bg-foreground"
            initial={{ rotate: needleAt(0) }}
            whileInView={{ rotate: needleAt(score) }}
            viewport={{ once: true }}
            transition={{ type: "spring", stiffness: 55, damping: 11 }}
          />
        </div>
        <span className="absolute bottom-[3px] left-1/2 -ml-[5px] size-2.5 rounded-full bg-foreground" />
      </div>
      <p aria-live="polite" className="mt-3 flex items-baseline gap-2">
        <span className="overflow-hidden text-[44px] leading-none font-medium tracking-[-0.04em] tabular-nums">
          <AnimatePresence mode="wait" initial={false}>
            <m.span
              key={score}
              className="block"
              initial={{ y: "60%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-60%", opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE }}
            >
              {score}%
            </m.span>
          </AnimatePresence>
        </span>
        <span className="text-[13px] text-muted-foreground">
          reads as AI
          {score === SCORE.after && ` · was ${SCORE.before}%`}
        </span>
      </p>
    </div>
  );
}
