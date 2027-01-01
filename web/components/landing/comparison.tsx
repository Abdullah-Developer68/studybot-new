"use client";

import { COMPARED_APPS, COMPARISON } from "@/components/landing/data";
import {
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import { cn } from "@/lib/utils";
import {
  useComparedApp,
  useLandingActions,
} from "@/zustand/stores/landing-store";

// StudyBot next to three other kinds of app. Phones show one rival at a time.
export function Comparison() {
  const comparedApp = useComparedApp();
  const { comparedAppPicked } = useLandingActions();

  return (
    <section className="relative z-10 overflow-hidden rounded-[28px] border border-mn-z-edge bg-mn-zone px-5 pt-24 pb-20 md:rounded-[36px] md:px-10 md:pt-[130px] md:pb-[110px] xl:rounded-[44px] xl:pt-[170px] xl:pb-[150px]">
      <div
        aria-hidden
        className="absolute -top-75 left-1/2 h-[700px] w-[700px] -translate-x-1/2 bg-[radial-gradient(closest-side,var(--mn-z-glow),transparent)] md:-top-105 md:h-[1000px] md:w-full md:min-w-[1200px]"
      />

      <SectionHeading className="relative">
        <SectionTitle size="giant" className="text-mn-z-ink">
          Built for <br className="md:hidden" />
          coursework.
          <br />
          <span className="text-mn-z-mute">
            Not for <br className="md:hidden" />
            everything.
          </span>
        </SectionTitle>
        <SectionLead className="text-mn-z-body">
          For anyone with a reading list, a deadline and a course code.
        </SectionLead>
      </SectionHeading>

      <div className="relative mx-auto mt-14 max-w-[480px] md:mt-18 md:max-w-[754px] xl:mt-22 xl:max-w-[1120px]">
        <div
          role="group"
          aria-label="Compare StudyBot with"
          className="mb-6 flex justify-center gap-1.5 md:hidden"
        >
          {COMPARED_APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              aria-pressed={app.id === comparedApp}
              onClick={() => comparedAppPicked(app.id)}
              className="h-9 rounded-full bg-mn-z-card px-3.5 text-sm font-semibold tracking-[-0.01em] whitespace-nowrap text-mn-z-body transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/40 aria-pressed:bg-white aria-pressed:text-[#0f1116] max-[360px]:px-2.5"
            >
              {app.shortName}
            </button>
          ))}
        </div>

        <table className="w-full table-fixed border-separate border-spacing-0 text-left text-[15px] leading-[1.45] md:text-base">
          <colgroup>
            <col className="w-[26%] md:w-[16%]" />
            <col className="w-[43%] md:w-[26.5%] xl:w-[25%]" />
          </colgroup>
          <thead>
            <tr className="h-[62px] md:h-16 xl:h-18">
              <td />
              <th
                scope="col"
                className="rounded-t-[18px] bg-white px-3.5 font-semibold text-[#0f1116] md:rounded-t-[20px] md:px-4 xl:rounded-t-3xl xl:px-6"
              >
                StudyBot
              </th>
              {COMPARED_APPS.map((app) => (
                <th
                  key={app.id}
                  scope="col"
                  className={cn(
                    "pr-2 pl-3.5 font-semibold text-mn-z-ink md:pl-4 xl:pl-6",
                    app.id !== comparedApp && "max-md:hidden",
                  )}
                >
                  {app.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map((row) => (
              <tr key={row.label} className="group h-18 xl:h-[68px]">
                <th
                  scope="row"
                  className="border-t border-mn-z-line pr-2 font-normal text-mn-z-body"
                >
                  {row.label}
                </th>
                <td className="border-t border-[#dde2ea] bg-white px-3.5 py-2.5 font-semibold tracking-[-0.01em] text-[#0f1116] group-last:rounded-b-[18px] md:px-4 md:group-last:rounded-b-[20px] xl:px-6 xl:group-last:rounded-b-3xl">
                  <span className="flex flex-col items-start gap-1">
                    {row.studyBot}
                    {/* This column stays white in dark mode, so the label does too */}
                    <SoonTag
                      feature={row.soon}
                      className="bg-[#8a5a00]/10 text-[#8a5a00]"
                    />
                  </span>
                </td>
                {COMPARED_APPS.map((app) => (
                  <td
                    key={app.id}
                    className={cn(
                      "border-t border-mn-z-line pr-2 pl-3.5 text-mn-z-body md:pl-4 xl:pl-6",
                      app.id !== comparedApp && "max-md:hidden",
                    )}
                  >
                    {row[app.id]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
