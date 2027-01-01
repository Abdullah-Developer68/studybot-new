"use client";

import { CheckIcon } from "lucide-react";
import { RadioGroup } from "radix-ui";
import { COMING_SOON, PLANS } from "@/components/landing/data";
import {
  HandNote,
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { StartFree } from "@/components/landing/shared/start-free";
import { Wallpaper } from "@/components/landing/shared/wallpaper";
import { cn } from "@/lib/utils";
import type { BillingPeriod } from "@/types/landing";
import {
  useBillingPeriod,
  useLandingActions,
} from "@/zustand/stores/landing-store";

const periods: { id: BillingPeriod; label: string }[] = [
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly, save 20%" },
];

export function Pricing() {
  const billingPeriod = useBillingPeriod();
  const { billingPeriodPicked } = useLandingActions();

  return (
    <section
      id="pricing"
      className="scroll-mt-0 px-5 pt-26 md:px-10 md:pt-34 xl:pt-44"
    >
      <SectionHeading>
        <SectionTitle>
          Start free.
          <br />
          Upgrade near exams.
        </SectionTitle>
        <SectionLead>
          Credits pay for the models. Longer answers and larger models use more
          of them.
        </SectionLead>
      </SectionHeading>

      <RadioGroup.Root
        aria-label="Billing period"
        orientation="horizontal"
        value={billingPeriod}
        onValueChange={(period) => billingPeriodPicked(period as BillingPeriod)}
        className="mx-auto mt-8 flex w-fit rounded-full bg-mn-quiet p-1 md:mt-10 xl:mt-11"
      >
        {periods.map((period) => (
          <RadioGroup.Item
            key={period.id}
            value={period.id}
            className="h-[38px] rounded-full px-[18px] text-[15px] font-medium tracking-[-0.01em] text-mn-body transition-colors outline-none hover:text-mn-ink focus-visible:ring-3 focus-visible:ring-mn-ink/30 data-[state=checked]:bg-mn-surface data-[state=checked]:text-mn-ink data-[state=checked]:shadow-mn-card"
          >
            {period.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>

      <ul className="mx-auto mt-8 grid max-w-[420px] gap-4 md:mt-10 md:max-w-[754px] md:grid-cols-2 md:gap-5 xl:mt-11 xl:max-w-[1120px] xl:grid-cols-4">
        {PLANS.map((plan) => {
          // Pro is the featured card, in the opposite colours
          const isBest = plan.tier === "pro";
          const isFree = plan.tier === "free";
          return (
            <li
              key={plan.tier}
              className={cn(
                "flex min-h-[492px] flex-col rounded-[30px] border p-2.5 shadow-mn-card md:min-h-[512px]",
                isBest
                  ? "border-mn-best bg-mn-best text-mn-best-ink"
                  : "border-mn-line bg-mn-surface text-mn-ink",
              )}
            >
              <div className="relative h-35 shrink-0 overflow-hidden rounded-[20px] xl:h-32">
                <Wallpaper name={plan.wallpaper} />
                <HandNote className="absolute bottom-3 left-4 rotate-3 text-[23px] leading-[1.05] text-white">
                  {plan.note}
                </HandNote>
              </div>

              <div className="flex flex-1 flex-col px-3 pt-[22px] pb-2.5">
                <h3 className="text-lg leading-[1.3] font-semibold tracking-[-0.02em]">
                  {plan.name}
                </h3>
                <p className="mt-[18px] flex items-end gap-1.5">
                  <span className="text-[56px] leading-none font-semibold tracking-[-0.05em]">
                    ${plan.prices[billingPeriod]}
                  </span>
                  <span
                    className={cn(
                      "pb-[3px] text-sm leading-[1.35]",
                      isBest ? "text-mn-best-body" : "text-mn-body",
                    )}
                  >
                    a month
                    {billingPeriod === "yearly" && !isFree && (
                      <>
                        ,<br />
                        paid yearly
                      </>
                    )}
                  </span>
                </p>
                <ul
                  className={cn(
                    "mt-[18px] mb-6 flex flex-col gap-2.5 border-t pt-[18px] text-[15px] leading-[1.5]",
                    isBest ? "border-mn-best-line" : "border-mn-line",
                  )}
                >
                  {plan.points.map((point) => (
                    <li key={point} className="flex items-center gap-[9px]">
                      <CheckIcon
                        className={cn(
                          "size-4 shrink-0",
                          !isBest && "text-mn-accent",
                        )}
                      />
                      {point}
                    </li>
                  ))}
                </ul>

                {/* Paid plans open once checkout is ready */}
                {isFree || !COMING_SOON.paidPlans ? (
                  <StartFree
                    className={cn(
                      "mt-auto h-[50px] w-full",
                      isBest &&
                        "bg-mn-best-ink text-mn-best hover:bg-mn-best-ink/85",
                    )}
                  />
                ) : (
                  <p
                    className={cn(
                      "mt-auto flex h-[50px] items-center justify-center rounded-full border text-base font-semibold tracking-[-0.01em]",
                      isBest
                        ? "border-mn-best-line text-mn-best-body"
                        : "border-mn-line text-mn-body",
                    )}
                  >
                    Coming soon
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
