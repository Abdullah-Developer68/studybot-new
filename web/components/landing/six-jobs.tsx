"use client";

import { useEffect, useRef } from "react";
import { JOBS } from "@/components/landing/data";
import { MacWindow } from "@/components/landing/shared/mac-window";
import { SectionTitle } from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import { ThemePicture } from "@/components/landing/shared/theme-picture";
import { Wallpaper } from "@/components/landing/shared/wallpaper";
import { cn } from "@/lib/utils";
import { JOB_IMAGES } from "@/public/landing/asset";
import type { JobId } from "@/types/landing";
import {
  useActiveJob,
  useLandingActions,
} from "@/zustand/stores/landing-store";

// The section is much taller than the screen and its content sticks in place.
// Hidden markers, one per job, split that height into steps. The marker at the
// top of the screen decides which job is in focus.
export function SixJobs() {
  const activeJob = useActiveJob();
  const { jobReached } = useLandingActions();
  const markersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const markers = markersRef.current;
    if (!markers) return;

    // Only a thin line at the top of the screen counts
    const observer = new IntersectionObserver(
      (entries) => {
        // Markers have no height when the screen is too short to pin
        const reached = entries.find(
          (entry) =>
            entry.isIntersecting && entry.boundingClientRect.height > 0,
        );
        const job = reached?.target.getAttribute("data-job");
        if (job) jobReached(job as JobId);
      },
      { rootMargin: "-1px 0px -98% 0px" },
    );
    for (const marker of markers.children) observer.observe(marker);
    return () => observer.disconnect();
  }, [jobReached]);

  // Jump to the job's step, so scrolling carries on from there
  const showJob = (job: JobId) => {
    jobReached(job);
    document
      .getElementById(`job-${job}`)
      ?.scrollIntoView({ behavior: "instant" });
  };

  return (
    <section className="relative z-10 rounded-[28px] border border-mn-z-edge bg-mn-zone [--lead-in:130px] [--step:0svh] md:rounded-[36px] md:[--lead-in:0px] xl:rounded-[44px] pin:h-[calc(380svh+var(--lead-in))] pin:[--step:50svh]">
      <div ref={markersRef} aria-hidden>
        {JOBS.map((job, index) => (
          <div
            key={job.id}
            id={`job-${job.id}`}
            data-job={job.id}
            className="pointer-events-none absolute inset-x-0 h-(--step) last:h-[calc(var(--step)*1.6)]"
            style={{ top: `calc(var(--lead-in) + var(--step) * ${index})` }}
          />
        ))}
      </div>

      {/* On phones the heading scrolls away first, then the rest sticks */}
      <div className="flex flex-col items-center gap-10 px-5 pt-21 pb-8 md:gap-13 md:px-10 md:pt-[86px] md:pb-10 xl:justify-center xl:gap-16 short:gap-6 short:pb-6 pin:sticky pin:top-[calc(var(--lead-in)*-1)] pin:h-[calc(100svh+var(--lead-in))] md:pin:justify-center">
        <SectionTitle className="shrink-0 text-center text-mn-z-ink short:text-[44px]">
          Six jobs, <br className="short:hidden" />
          one study space.
        </SectionTitle>

        <div className="flex w-full max-w-[480px] flex-1 flex-col gap-4 md:max-h-[738px] md:max-w-[754px] md:gap-7 xl:max-h-[520px] xl:max-w-[1120px] xl:flex-row-reverse xl:items-center xl:gap-[38px] pin:min-h-0">
          {/* App window on a wallpaper, one per job, stacked */}
          <div className="relative min-h-[150px] w-full flex-1 overflow-hidden rounded-[22px] max-md:max-h-[330px] max-md:not-pin:h-[330px] max-md:not-pin:flex-none md:max-h-[500px] md:rounded-[28px] md:not-pin:h-[460px] md:max-xl:not-pin:flex-none xl:max-h-none xl:pin:h-full">
            {JOBS.map((job) => {
              const isActive = job.id === activeJob;
              return (
                <div
                  key={job.id}
                  aria-hidden={!isActive}
                  className={cn(
                    "absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
                    !isActive && "opacity-0",
                  )}
                >
                  <Wallpaper name={job.wallpaper} />
                  <MacWindow
                    title={job.windowTitle}
                    className="absolute inset-x-[17px] top-9 md:inset-x-[67px] md:top-[58px] xl:inset-x-[61px] short:top-8"
                  >
                    <ThemePicture
                      alt={job.alt}
                      sizes="(min-width: 48rem) 630px, 446px"
                      image={JOB_IMAGES[job.id].phone}
                      md={JOB_IMAGES[job.id].desktop}
                    />
                  </MacWindow>
                </div>
              );
            })}
          </div>

          <ul className="flex w-full shrink-0 flex-col gap-1 md:block md:columns-2 md:gap-5 xl:flex xl:w-[330px] xl:gap-[5px]">
            {JOBS.map((job) => {
              const isActive = job.id === activeJob;
              return (
                <li key={job.id} className="break-inside-avoid md:pb-1 xl:pb-0">
                  <button
                    type="button"
                    aria-current={isActive || undefined}
                    onClick={() => showJob(job.id)}
                    className={cn(
                      "group flex w-full items-center gap-3.5 rounded-[18px] px-3.5 py-[5px] text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/40 md:py-[9px]",
                      isActive && "items-start bg-mn-z-card py-3 md:py-4",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-linear-to-b text-xl leading-none font-semibold text-white md:size-9",
                        job.iconClassName,
                      )}
                    >
                      {job.Icon ? <job.Icon className="size-5" /> : "/"}
                    </span>
                    <span className="flex flex-col gap-[3px]">
                      <span
                        className={cn(
                          "flex flex-wrap items-center gap-2 text-base leading-[1.45] font-medium tracking-[-0.01em] text-mn-z-body transition-colors group-hover:text-mn-z-ink",
                          isActive && "font-semibold text-mn-z-ink",
                        )}
                      >
                        {job.name}
                        <SoonTag feature={job.soon} tone="zone" />
                      </span>
                      {isActive && (
                        <span className="max-w-[270px] text-sm leading-[1.45] text-mn-z-body">
                          {job.text}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
