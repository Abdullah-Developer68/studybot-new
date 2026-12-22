"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { faqs } from "./data";
import { EASE, Reveal } from "./motion";
import { Band, Kicker, Meta, TwoToneHeading } from "./parts";

export function PricingSection() {
  return (
    <Band innerClassName="grid py-0 sm:py-0 lg:grid-cols-2 lg:px-0 xl:px-0">
      <div
        id="pricing"
        className="scroll-mt-16 border-border py-16 max-lg:border-b sm:py-24 lg:border-r lg:px-12 xl:px-16"
      >
        <Reveal className="flex flex-col gap-6">
          <Kicker number="07">Pricing</Kicker>
          <TwoToneHeading first="Less than a coffee" second="a week." />
        </Reveal>
        <Reveal delay={0.1} className="mt-9">
          <PlanList />
          <Meta className="mt-6 block text-xs leading-relaxed">
            Paid plans billed yearly · Prices include VAT ·{" "}
            <Link
              href="/pricing"
              className="whitespace-nowrap text-link underline-offset-4 hover:underline"
            >
              Compare all plans
            </Link>
          </Meta>
        </Reveal>
      </div>
      <div
        id="questions"
        className="scroll-mt-16 py-16 sm:py-24 lg:px-12 xl:px-16"
      >
        <Reveal>
          <Kicker number="08">Questions</Kicker>
          <h2 className="sr-only">Questions</h2>
          <QuestionList />
        </Reveal>
      </div>
    </Band>
  );
}

function PlanList() {
  return (
    <ul className="border-t border-border">
      {PLANS.map((plan) => {
        const main = plan.tier === "pro";
        const summary = plan.features
          .slice(0, 2)
          .map((f) => f.text)
          .join(" · ");
        return (
          <li
            key={plan.tier}
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-b border-border py-5 sm:grid-cols-[minmax(0,1fr)_110px_112px]",
              main && "-mx-5 bg-card px-5",
            )}
          >
            <div>
              <h3 className="text-[17px] font-medium tracking-[-0.015em]">
                {plan.name}
              </h3>
              <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                {summary}
              </p>
            </div>
            <p className="text-[26px] font-medium tracking-[-0.03em] max-sm:text-right">
              {plan.yearlyPrice}
              {plan.tier !== "free" && (
                <span className="ml-0.5 text-[13px] font-normal tracking-normal text-muted-foreground">
                  /mo
                </span>
              )}
            </p>
            <Button
              asChild
              variant={main ? "default" : "outline"}
              className={cn(
                "h-9 rounded-full max-sm:col-span-2",
                !main && "bg-card",
              )}
            >
              <Link href="/sign-up">
                {plan.tier === "free" ? "Start free" : `Get ${plan.name}`}
              </Link>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function QuestionList() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <ul className="mt-6 border-t border-border">
      {faqs.map(({ q, a }, i) => {
        const isOpen = open === i;
        return (
          <li key={q} className="border-b border-border">
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`faq-${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-6 rounded-sm py-[22px] text-left text-[17px] font-medium tracking-[-0.02em] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-lg"
              >
                {q}
                <span aria-hidden className="relative size-3.5 shrink-0">
                  <span className="absolute top-1.5 left-0 h-[1.5px] w-3.5 bg-foreground" />
                  <span
                    className={cn(
                      "absolute top-1.5 left-0 h-[1.5px] w-3.5 bg-foreground transition-transform duration-300",
                      !isOpen && "rotate-90",
                    )}
                  />
                </span>
              </button>
            </h3>
            <div id={`faq-${i}`}>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <m.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.35, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <p className="max-w-[620px] pb-6 text-base leading-[1.55] text-muted-foreground">
                      {a}
                    </p>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
