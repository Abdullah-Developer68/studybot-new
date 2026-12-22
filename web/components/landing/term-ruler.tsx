"use client";

import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { EASE, Scene } from "./motion";
import { Band, Kicker, Meta } from "./parts";

const WEEKS = 12;
const NOW = 6;
// Seconds the line takes to reach this week
const LINE_TIME = 1.6;

const milestones = [
  { week: 2, label: "4 decks uploaded" },
  { week: 4, label: "First quiz · 6/10" },
  { week: NOW, label: "Mock quiz · 9/10" },
  { week: 9, label: "Essay due · APA 7th" },
  { week: 12, label: "Exams" },
];

// Middle of a week, as a share of the whole line
const place = (week: number) => (week - 0.5) / WEEKS;

// A mark appears when the line reaches it; what is still to come follows after
const delayOf = (week: number) =>
  week <= NOW
    ? 0.2 + LINE_TIME * (place(week) / place(NOW)) * 0.8
    : 0.3 + LINE_TIME + (week - NOW) * 0.05;

const pop = (week: number, from: { x?: number; y?: number }) => ({
  hidden: { opacity: 0, ...from },
  shown: {
    opacity: 1,
    x: 0,
    y: 0,
    transition: { duration: 0.5, ease: EASE, delay: delayOf(week) },
  },
});

const line = {
  hidden: { scaleX: 0, scaleY: 0 },
  shown: {
    scaleX: 1,
    scaleY: 1,
    transition: { duration: LINE_TIME, ease: [0.4, 0, 0.2, 1] as const },
  },
};

// A student's term as a ruler, drawn up to this week
export function TermRuler() {
  return (
    <Band className="bg-card" innerClassName="py-10 sm:py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Kicker number="01">Where StudyBot sits in your term</Kicker>
        <Meta className="text-xs">Example term · Week 6 of 12</Meta>
      </div>
      <Scene amount={0.4} className="hidden md:block">
        <WideRuler />
      </Scene>
      <Scene amount={0.4} className="md:hidden">
        <TallRuler />
      </Scene>
    </Band>
  );
}

function WideRuler() {
  return (
    <div className="relative h-[104px]">
      <div className="absolute inset-x-0 top-[62px] h-px bg-border" />
      <m.div
        variants={line}
        className="absolute top-[61px] left-0 h-[3px] origin-left rounded-full bg-foreground"
        style={{ width: `${place(NOW) * 100}%` }}
      />
      <ol className="absolute inset-x-0 top-[62px] grid grid-cols-12 text-center font-mono text-[11px] text-faint">
        {Array.from({ length: WEEKS }, (_, i) => (
          <li key={i} className="relative pt-6">
            <span className="absolute top-0 left-0 h-3 w-px bg-faint" />
            <span className={cn(i + 1 === NOW && "text-foreground")}>
              W{i + 1}
            </span>
          </li>
        ))}
      </ol>
      <ul>
        {milestones.map(({ week, label }) => (
          <li
            key={week}
            className="absolute top-0 -translate-x-1/2"
            style={{ left: `${place(week) * 100}%` }}
          >
            <m.div
              variants={pop(week, { y: -8 })}
              className="flex flex-col items-center"
            >
              <Label isNow={week === NOW}>{label}</Label>
              <span
                className={cn(
                  "mt-1.5 h-6 w-px",
                  week === NOW ? "bg-link" : "bg-border",
                )}
              />
              <Dot week={week} />
            </m.div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The same term from top to bottom, for phones
function TallRuler() {
  return (
    <ul className="relative space-y-5 pl-7">
      <li
        aria-hidden
        className="absolute inset-y-2 left-[5px] w-px bg-border"
      />
      <m.li
        aria-hidden
        variants={line}
        className="absolute top-2 left-1 h-[calc(50%-8px)] w-[3px] origin-top rounded-full bg-foreground"
      />
      {milestones.map(({ week, label }) => (
        <m.li
          key={week}
          variants={pop(week, { x: -8 })}
          className="relative flex h-7 items-center justify-between"
        >
          <span className="absolute -left-7 flex w-[11px] justify-center">
            <Dot week={week} />
          </span>
          <Label isNow={week === NOW}>{label}</Label>
          <Meta className={cn(week === NOW && "text-foreground")}>W{week}</Meta>
        </m.li>
      ))}
    </ul>
  );
}

function Label({
  isNow,
  children,
}: {
  isNow: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex h-7 items-center text-[13px] whitespace-nowrap text-muted-foreground",
        isNow && "rounded-full bg-link-tint px-3 font-medium text-link",
      )}
    >
      {children}
    </span>
  );
}

function Dot({ week }: { week: number }) {
  if (week === NOW) {
    return (
      <span className="relative flex size-[11px]">
        <span className="absolute inset-0 animate-ping rounded-full bg-link opacity-50 motion-reduce:hidden" />
        <span className="relative size-full rounded-full border-2 border-card bg-link" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "size-[7px] rounded-full",
        week < NOW ? "bg-foreground" : "border border-faint bg-card",
      )}
    />
  );
}
