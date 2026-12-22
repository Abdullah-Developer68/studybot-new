"use client";

import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { Reveal, Scene, fadeIn } from "./motion";
import { Band, Kicker, Meta, TwoToneHeading, windowClass } from "./parts";

const facts = [
  { label: "Files per message", value: "Up to 10" },
  { label: "Documents", value: "PDF · DOCX · PPTX · XLSX" },
  { label: "Also reads", value: "Images · Audio · Video" },
];

const files = [
  { name: "Week 6 — Cell division.pdf", size: "24 slides" },
  { name: "BIO 210 past paper.pdf", size: "9 pages" },
];

const answer = [
  "Crossing over needs homologous chromosomes to sit side by side. That pairing, called synapsis, only happens in prophase I of meiosis. In mitosis each chromosome lines up on its own at the metaphase plate, so there is no partner to swap segments with.",
  "That is also why mitosis gives identical cells and meiosis does not. For the exam, name both steps in order: first synapsis, then crossing over at the chiasmata.",
];

const followUps = [
  "Make 10 quiz questions from this",
  "Explain it more simply",
  "Turn it into an essay outline",
];

// Seconds between two words of the answer
const WORD_GAP = 0.035;
const ANSWER_START = 0.9;
const wordsBefore = (part: number) =>
  answer.slice(0, part).reduce((n, text) => n + text.split(" ").length, 0);
const ANSWER_END = ANSWER_START + wordsBefore(answer.length) * WORD_GAP;

export function AskSection() {
  return (
    <Band
      id="ask"
      innerClassName="grid items-start gap-12 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-14 xl:grid-cols-[minmax(0,404px)_minmax(0,1fr)] xl:gap-16"
    >
      <Reveal className="flex flex-col gap-6 lg:pt-2">
        <Kicker number="02">Ask</Kicker>
        <TwoToneHeading
          first="Ask your own course,"
          second="not the whole internet."
        />
        <p className="text-base leading-[1.55] text-muted-foreground">
          Attach slides, notes or past papers and ask the way you would ask a
          friend. StudyBot reads the files first, then answers from what your
          lecturer actually taught.
        </p>
        <dl className="border-t border-border">
          {facts.map(({ label, value }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-4 border-b border-border py-3 text-sm"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-mono text-[12.5px]">{value}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
      <Reveal delay={0.1}>
        <Scene
          amount={0.35}
          className={cn(
            windowClass,
            "@container rounded-xl p-5 sm:p-8 xl:p-11",
          )}
        >
          <ul className="flex flex-wrap gap-2.5">
            {files.map((file, i) => (
              <m.li
                key={file.name}
                variants={fadeIn(0.15 + i * 0.12, { y: 10 })}
                className="flex items-center gap-2.5 rounded-lg border border-border py-2 pr-4 pl-2 text-[13px]"
              >
                <span className="rounded-sm bg-destructive/10 px-1.5 py-1 font-mono text-[10px] font-medium text-destructive">
                  PDF
                </span>
                {file.name}
                <Meta className="max-sm:hidden">{file.size}</Meta>
              </m.li>
            ))}
          </ul>
          <m.div variants={fadeIn(0.45, { y: 10 })}>
            <Meta className="mt-7 block uppercase">You</Meta>
            <p className="mt-2 text-xl font-medium tracking-[-0.02em] text-balance sm:text-2xl">
              Why can’t crossing over happen in mitosis?
            </p>
          </m.div>
          <div className="mt-6 border-t border-border pt-6">
            <Meta className="block uppercase">StudyBot · 2 files read</Meta>
            <div className="mt-3 grid gap-x-9 gap-y-4 text-[15px] leading-[1.65] @xl:grid-cols-2">
              {answer.map((part, i) => (
                <WrittenText
                  key={part}
                  text={part}
                  delay={ANSWER_START + wordsBefore(i) * WORD_GAP}
                />
              ))}
            </div>
          </div>
          <ul className="mt-7 flex flex-wrap gap-2">
            {followUps.map((text, i) => (
              <m.li
                key={text}
                variants={fadeIn(ANSWER_END + 0.1 + i * 0.1, { y: 8 })}
                className="rounded-full border border-input px-3.5 py-1.5 text-[13px]"
              >
                {text}
              </m.li>
            ))}
          </ul>
        </Scene>
      </Reveal>
    </Band>
  );
}

// Words appear one after another, like an answer being written in the chat
function WrittenText({ text, delay }: { text: string; delay: number }) {
  return (
    <m.p
      variants={{
        shown: {
          transition: { delayChildren: delay, staggerChildren: WORD_GAP },
        },
      }}
    >
      {text.split(" ").map((word, i) => (
        <m.span
          key={i}
          variants={{
            hidden: { opacity: 0 },
            shown: { opacity: 1, transition: { duration: 0.3 } },
          }}
        >
          {word}{" "}
        </m.span>
      ))}
    </m.p>
  );
}
