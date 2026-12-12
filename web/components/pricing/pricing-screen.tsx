"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { CheckIcon, GraduationCapIcon, XIcon } from "lucide-react";
import { StudyBotMark } from "@/components/global/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import type {
  BillingInterval,
  PlanTier,
  User,
  UserSettingsData,
} from "@/types/user";
import {
  useIsWorkspaceHydrated,
  useUser,
  useUserActions,
} from "@/zustand/stores/user-store";

const PLANS: Array<{
  tier: PlanTier;
  name: string;
  tagline: string;
  monthlyPrice: string;
  yearlyPrice: string;
  yearlyTotal: string;
  badge?: string;
  features: Array<{ text: string; included: boolean }>;
}> = [
  {
    tier: "free",
    name: "Free",
    tagline: "Try StudyBot on a few assignments.",
    monthlyPrice: "£0",
    yearlyPrice: "£0",
    yearlyTotal: "forever",
    features: [
      { text: "200 credits a month", included: true },
      { text: "Chat with 1 file at a time", included: true },
      { text: "APA and MLA templates", included: true },
      { text: "Humanizer", included: false },
      { text: "Custom templates", included: false },
    ],
  },
  {
    tier: "pro",
    name: "Pro",
    tagline: "For a full term of essays and lab reports.",
    monthlyPrice: "£6.99",
    yearlyPrice: "£5.59",
    yearlyTotal: "£67 billed yearly",
    features: [
      { text: "2,000 credits a month", included: true },
      { text: "Chat with up to 10 files", included: true },
      { text: "All 12 templates and exports", included: true },
      { text: "Humanizer, balanced strength", included: true },
      { text: "Upload 5 custom templates", included: true },
    ],
  },
  {
    tier: "max",
    name: "Max",
    tagline: "Dissertations, group projects and exam season.",
    monthlyPrice: "£14.99",
    yearlyPrice: "£11.99",
    yearlyTotal: "£144 billed yearly",
    badge: "Most credits",
    features: [
      { text: "6,000 credits a month", included: true },
      { text: "Unlimited files per chat", included: true },
      { text: "Every model, incl. top reasoning models", included: true },
      { text: "Humanizer, all strengths", included: true },
      { text: "Unlimited custom templates", included: true },
    ],
  },
];

const COMPARE_ROWS = [
  {
    label: "Exports to Word and PDF",
    free: "3 / month",
    pro: "Unlimited",
    max: "Unlimited",
  },
  { label: "AI detection score", free: "✓", pro: "✓", max: "✓" },
  { label: "Web search with citations", free: "—", pro: "✓", max: "✓" },
  { label: "Credits roll over", free: "—", pro: "1 month", max: "3 months" },
  { label: "Shared course workspaces", free: "—", pro: "1", max: "Unlimited" },
  { label: "Priority support", free: "—", pro: "—", max: "✓" },
];

function getApiErrorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.error?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

// Full-screen plans & pricing page matching Figcraft 05 Pricing
export function PricingScreen() {
  const router = useRouter();
  const user = useUser();
  const hydrated = useIsWorkspaceHydrated();
  const { planChanged, workspaceHydrated } = useUserActions();
  const [interval, setInterval] = useState<BillingInterval>("year");
  const [switching, setSwitching] = useState<PlanTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated) return;
    let active = true;
    authClient
      .getSession()
      .then((session) => {
        if (!active || !session.data?.user) return;
        return api
          .get<{ user: User; settings: UserSettingsData }>("/bootstrap")
          .then(({ data }) => {
            if (active && data.user) {
              workspaceHydrated(data.user, data.settings);
            }
          });
      })
      .catch(() => {
        // Signed-out visitors stay on public pricing view
      });
    return () => {
      active = false;
    };
  }, [hydrated, workspaceHydrated]);

  const selectPlan = async (tier: PlanTier) => {
    if (!user.id) {
      router.push("/sign-up");
      return;
    }
    setError(null);
    setNotice(null);
    setSwitching(tier);
    try {
      const { data } = await api.post<{
        planTier: PlanTier;
        billingInterval: BillingInterval;
        creditsLimit: number;
      }>("/billing/plan", {
        planTier: tier,
        billingInterval: interval,
      });
      planChanged(data.planTier, data.billingInterval, data.creditsLimit);
      const selectedPlan = PLANS.find((p) => p.tier === data.planTier);
      setNotice(
        `Switched to ${selectedPlan?.name ?? data.planTier} (${data.billingInterval === "year" ? "yearly" : "monthly"}).`,
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not update your plan."));
    } finally {
      setSwitching(null);
    }
  };

  const backHref = user.id ? "/chat" : "/";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5">
        <Link href={backHref} className="flex items-center gap-2.5">
          <StudyBotMark />
          <span className="text-base font-semibold tracking-[-0.02em]">
            StudyBot
          </span>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          asChild
          aria-label="Close pricing"
          className="text-muted-foreground"
        >
          <Link href={backHref}>
            <XIcon className="size-5" strokeWidth={1.75} />
          </Link>
        </Button>
      </header>

      <main className="mx-auto max-w-[1040px] px-5 pt-4 pb-16">
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-[34px]">
            Plans & pricing
          </h1>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <GraduationCapIcon className="size-4" strokeWidth={1.75} />
            Prices for verified students · cancel any time
          </p>

          <div className="mt-6 flex justify-center">
            <div className="inline-flex items-center rounded-lg border border-border bg-card p-1">
              <button
                type="button"
                onClick={() => setInterval("month")}
                className={cn(
                  "h-8 rounded-md px-3.5 text-xs font-medium transition-colors",
                  interval === "month"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setInterval("year")}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-md px-3.5 text-xs font-medium transition-colors",
                  interval === "year"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Yearly
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                  Save 20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-center text-xs text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-center text-xs text-emerald-700 dark:text-emerald-400">
            {notice}
          </p>
        )}

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const isCurrent = Boolean(
              user.id &&
              user.planTier === plan.tier &&
              (plan.tier === "free" || user.billingInterval === interval),
            );
            const price =
              interval === "year" ? plan.yearlyPrice : plan.monthlyPrice;

            return (
              <div
                key={plan.tier}
                className={cn(
                  "flex flex-col rounded-2xl border bg-card p-6",
                  isCurrent ? "border-2 border-foreground" : "border-border",
                )}
              >
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">{plan.name}</h2>
                  {isCurrent && (
                    <Badge className="rounded-full bg-primary px-2.5 text-[11px] text-primary-foreground">
                      Current plan
                    </Badge>
                  )}
                  {!isCurrent && plan.badge && (
                    <Badge
                      variant="secondary"
                      className="rounded-full text-[11px]"
                    >
                      {plan.badge}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {plan.tagline}
                </p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold tracking-tight">
                    {price}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {plan.tier === "free"
                      ? "forever"
                      : interval === "year"
                        ? `/ month · ${plan.yearlyTotal}`
                        : "/ month"}
                  </span>
                </div>

                <Button
                  disabled={Boolean(isCurrent) || switching === plan.tier}
                  variant={
                    isCurrent
                      ? "secondary"
                      : plan.tier === "max"
                        ? "default"
                        : "outline"
                  }
                  onClick={() => selectPlan(plan.tier)}
                  className="mt-5 h-10 w-full rounded-full text-sm"
                >
                  {isCurrent
                    ? "Current plan"
                    : switching === plan.tier
                      ? "Updating…"
                      : plan.tier === "free"
                        ? "Downgrade"
                        : `Switch to ${plan.name}`}
                </Button>

                <ul className="mt-6 flex flex-col gap-2.5 text-[13px]">
                  {plan.features.map((f) => (
                    <li
                      key={f.text}
                      className={cn(
                        "flex items-center gap-2.5",
                        !f.included && "text-muted-foreground/60",
                      )}
                    >
                      {f.included ? (
                        <CheckIcon
                          className="size-4 shrink-0"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <XIcon className="size-4 shrink-0" strokeWidth={1.75} />
                      )}
                      {f.text}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-border bg-background/70 text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3.5 font-medium">Compare plans</th>
                  <th className="px-4 py-3.5 text-center font-medium">Free</th>
                  <th className="px-4 py-3.5 text-center font-medium">Pro</th>
                  <th className="px-4 py-3.5 text-center font-medium">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARE_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3.5 font-medium">{row.label}</td>
                    <td className="px-4 py-3.5 text-center text-muted-foreground">
                      {row.free}
                    </td>
                    <td className="px-4 py-3.5 text-center text-muted-foreground">
                      {row.pro}
                    </td>
                    <td className="px-4 py-3.5 text-center text-muted-foreground">
                      {row.max}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-5 text-xs text-muted-foreground">
          Prices include VAT. Switching plans is prorated to the day.
        </p>
      </main>
    </div>
  );
}
