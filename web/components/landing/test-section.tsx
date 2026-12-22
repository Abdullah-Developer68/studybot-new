"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useLandingActions,
  usePickedAnswer,
  useQuestionIndex,
} from "@/zustand/stores/landing-store";
import { demoQuestions } from "./data";
import { EASE, Reveal, Scene, fadeIn } from "./motion";
import { Band, Kicker, Meta, TwoToneHeading, windowClass } from "./parts";

const LETTERS = ["A", "B", "C", "D"];

const scores = [
  { week: "W2", score: 5 },
  { week: "W3", score: 6 },
  { week: "W4", score: 6 },
  { week: "W5", score: 8 },
  { week: "W6", score: 9 },
];

export function TestSection() {
  return (
    <Band
      id="test"
      innerClassName="grid py-0 sm:py-0 max-lg:px-0 sm:max-lg:px-0 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:pl-0 xl:pl-0"
    >
      <Reveal className="flex flex-col gap-6 px-5 py-16 sm:px-8 sm:py-20 lg:col-start-2 lg:row-start-2 lg:py-0 lg:pr-0 lg:pl-10 xl:pl-14">
        <Kicker number="03">Test</Kicker>
        <TwoToneHeading first="Find the gaps" second="before exams do." />
        <p className="text-base leading-[1.55] text-muted-foreground">
          Type “quiz me” and any topic or deck becomes multiple-choice
          questions, with an explanation for every answer. Try one here.
        </p>
      </Reveal>
      <div className="flex items-center justify-center border-border bg-muted px-5 py-14 sm:px-8 sm:py-20 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:border-r">
        <Reveal className="w-full max-w-[560px]">
          <QuizDeck />
        </Reveal>
      </div>
      <div className="px-5 py-10 sm:px-8 sm:py-14 lg:col-start-2 lg:row-start-3 lg:py-0 lg:pt-6 lg:pr-0 lg:pl-10 xl:pl-14">
        <ScoreBars />
      </div>
    </Band>
  );
}

// Question cards on a stack: the top one slides off when it is done
function QuizDeck() {
  const index = useQuestionIndex();

  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute inset-0 translate-x-2 translate-y-3 rotate-[1.5deg] rounded-xl border border-input bg-card sm:translate-x-3.5"
      />
      <div
        aria-hidden
        className="absolute inset-0 translate-x-1 translate-y-1.5 rotate-[0.6deg] rounded-xl border border-input bg-card sm:translate-x-[7px]"
      />
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={index}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1, x: 0, rotate: 0 }}
          exit={{ opacity: 0, x: 90, rotate: 5 }}
          transition={{ duration: 0.32, ease: EASE }}
          className={cn(windowClass, "relative rounded-xl p-5 sm:p-8")}
        >
          <QuestionCard questionIndex={index} />
        </m.div>
      </AnimatePresence>
    </div>
  );
}

// Takes its own number, so a card keeps its question while it slides off
function QuestionCard({ questionIndex: index }: { questionIndex: number }) {
  const picked = usePickedAnswer(index);
  const { nextQuestionOpened } = useLandingActions();
  const question = demoQuestions[index];
  const answered = picked !== null;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <Meta className="uppercase">
          BIO 210 · Question {index + 1} of {demoQuestions.length}
        </Meta>
        <div aria-hidden className="flex gap-1">
          {demoQuestions.map((q, i) => (
            <span
              key={q.text}
              className={cn(
                "h-[3px] w-[18px] rounded-full transition-colors",
                i < index && "bg-foreground",
                i === index && "bg-link",
                i > index && "bg-border",
              )}
            />
          ))}
        </div>
      </div>
      <p className="mt-5 text-xl leading-[1.3] font-medium tracking-[-0.02em] text-balance sm:min-h-[58px] sm:text-[22px]">
        {question.text}
      </p>
      <ul className="mt-5 flex flex-col gap-2">
        {question.options.map((option, i) => (
          <li key={option}>
            <AnswerButton questionIndex={index} option={i} />
          </li>
        ))}
      </ul>
      <div
        aria-live="polite"
        className="mt-5 flex min-h-[72px] items-center rounded-lg bg-muted px-4 py-3 text-sm leading-[1.55] text-muted-foreground"
      >
        <m.p
          key={answered ? "why" : "hint"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          {answered
            ? question.why
            : "Pick an answer. You get the explanation either way."}
        </m.p>
      </div>
      <div className="mt-5 flex items-center justify-between gap-4">
        <Meta className="text-xs">
          {!answered && "Your turn"}
          {answered && (picked === question.correct ? "Correct" : "Not quite")}
        </Meta>
        <Button
          onClick={nextQuestionOpened}
          variant={answered ? "default" : "outline"}
          className="rounded-full px-4"
        >
          {answered ? "Next question" : "Skip"}
        </Button>
      </div>
    </>
  );
}

function AnswerButton({
  questionIndex,
  option,
}: {
  questionIndex: number;
  option: number;
}) {
  const question = demoQuestions[questionIndex];
  const picked = usePickedAnswer(questionIndex);
  const { answerPicked } = useLandingActions();
  const answered = picked !== null;
  const isRight = answered && option === question.correct;
  const isWrong = picked === option && !isRight;

  return (
    <button
      type="button"
      disabled={answered}
      onClick={() => answerPicked(questionIndex, option)}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-lg border border-border px-3.5 py-3 text-left text-[15px] transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        !answered && "hover:border-foreground hover:bg-muted",
        isRight && "border-success bg-success/8 font-medium",
        isWrong && "border-destructive bg-destructive/6",
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-[6px] border border-border font-mono text-[11px] text-muted-foreground transition-colors duration-200",
          isRight && "border-success bg-success text-white",
          isWrong && "border-destructive bg-destructive text-white",
        )}
      >
        {isRight && <CheckIcon className="size-3.5" strokeWidth={3} />}
        {isWrong && <XIcon className="size-3.5" strokeWidth={3} />}
        {!isRight && !isWrong && LETTERS[option]}
      </span>
      {question.options[option]}
      {isRight && <Meta className="ml-auto text-success">Correct</Meta>}
    </button>
  );
}

// Quiz scores growing week by week
function ScoreBars() {
  return (
    <Scene amount={0.6} className="border-border lg:border-t lg:pt-4">
      <div className="flex justify-between">
        <Meta className="uppercase">Example · quiz scores</Meta>
        <Meta>/ 10</Meta>
      </div>
      <ol className="mt-4 grid grid-cols-5 gap-3 text-center font-mono text-[11px]">
        {scores.map(({ week, score }, i) => {
          const isLast = i === scores.length - 1;
          return (
            <li key={week} className="flex flex-col">
              <div className="flex h-[132px] flex-col justify-end gap-2">
                <m.span
                  variants={fadeIn(0.5 + i * 0.1)}
                  className={cn(isLast && "text-link")}
                >
                  {score}
                </m.span>
                <m.span
                  aria-hidden
                  className={cn(
                    "origin-bottom rounded-t-sm",
                    isLast && "bg-link",
                    i === scores.length - 2 && "bg-foreground",
                    i < scores.length - 2 && "bg-faint",
                  )}
                  style={{ height: score * 12 }}
                  variants={{
                    hidden: { scaleY: 0 },
                    shown: {
                      scaleY: 1,
                      transition: { duration: 0.8, ease: EASE, delay: i * 0.1 },
                    },
                  }}
                />
              </div>
              <span
                className={cn(
                  "border-t border-border pt-2.5",
                  isLast ? "text-foreground" : "text-faint",
                )}
              >
                {week}
              </span>
            </li>
          );
        })}
      </ol>
    </Scene>
  );
}
