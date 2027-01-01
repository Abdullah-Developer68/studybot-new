"use client";

import { Tabs } from "radix-ui";
import { EDITOR_TABS } from "@/components/landing/data";
import { Landscape } from "@/components/landing/shared/landscape";
import { MacWindow } from "@/components/landing/shared/mac-window";
import {
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import { ThemePicture } from "@/components/landing/shared/theme-picture";
import { cn } from "@/lib/utils";
import { EDITOR_IMAGES } from "@/public/landing/asset";
import type { EditorTab } from "@/types/landing";
import {
  useEditorTab,
  useLandingActions,
} from "@/zustand/stores/landing-store";

// The app on a laptop, or on a phone for small screens
export function EditorShowcase() {
  const activeTab = useEditorTab();
  const { editorTabPicked } = useLandingActions();

  return (
    <section
      id="writing"
      className="scroll-mt-4 px-5 pt-24 md:px-10 md:pt-30 xl:pt-[150px]"
    >
      <SectionHeading>
        <SectionTitle>
          Your assignment
          <br />
          gets written here.
        </SectionTitle>
        <SectionLead>
          Start from a template, watch the word count, and export to Word or
          PDF.
        </SectionLead>
        <SoonTag feature="writing" />
      </SectionHeading>

      <Tabs.Root
        value={activeTab}
        onValueChange={(tab) => editorTabPicked(tab as EditorTab)}
        className="mt-[26px] flex flex-col items-center gap-[26px] md:mt-8 md:gap-8 xl:mt-9 xl:gap-9"
      >
        <Tabs.List
          aria-label="App screens"
          className="flex rounded-full bg-mn-quiet p-1"
        >
          {EDITOR_TABS.map((tab) => (
            <Tabs.Trigger
              key={tab.id}
              value={tab.id}
              className="h-[38px] rounded-full px-[18px] text-[15px] font-medium tracking-[-0.01em] text-mn-body transition-colors outline-none hover:text-mn-ink focus-visible:ring-3 focus-visible:ring-mn-ink/30 data-[state=active]:bg-mn-ink data-[state=active]:text-mn-on-ink"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Laptop */}
        <div className="relative hidden w-full md:block md:max-w-[754px] xl:max-w-[1120px]">
          <div className="relative mx-auto h-[450px] w-[90%] overflow-hidden rounded-t-3xl border border-b-0 border-mn-key-line bg-[#0f1116] px-[11px] pt-[11px] xl:h-[640px] xl:w-[1000px] xl:rounded-t-[30px] xl:px-3.5 xl:pt-3.5">
            <div className="relative h-full overflow-hidden rounded-t-[14px] xl:rounded-t-[18px]">
              <Landscape id="laptop" sunClassName="top-[42%] left-[30%]" />
              <MacWindow
                title="StudyBot"
                className="absolute inset-x-[5.5%] top-[38px] h-full xl:inset-x-14 xl:top-13"
              >
                {EDITOR_TABS.map((tab) => (
                  <Tabs.Content
                    key={tab.id}
                    value={tab.id}
                    forceMount
                    className={cn(
                      "absolute inset-x-0 transition-opacity duration-300 outline-none motion-reduce:transition-none",
                      "data-[state=inactive]:pointer-events-none data-[state=inactive]:opacity-0",
                    )}
                  >
                    <ThemePicture
                      alt={tab.alt}
                      sizes="(min-width: 80rem) 860px, 588px"
                      image={EDITOR_IMAGES[tab.id].desktop}
                    />
                  </Tabs.Content>
                ))}
              </MacWindow>
            </div>
          </div>
          <div
            aria-hidden
            className="relative h-[18px] rounded-t-[3px] rounded-b-2xl bg-linear-to-b from-mn-line to-mn-win-dot xl:h-6 xl:rounded-b-[18px]"
          >
            <span className="absolute left-1/2 h-[7px] w-[94px] -translate-x-1/2 rounded-b-[9px] bg-mn-win-dot brightness-90 xl:h-[9px] xl:w-35" />
          </div>
        </div>

        {/* Phone */}
        <div className="relative h-[430px] w-full max-w-[480px] overflow-hidden rounded-3xl md:hidden">
          <Landscape id="phone" sunClassName="top-[30%] left-[20%] size-16" />
          <div className="absolute top-11 left-1/2 h-full w-[260px] -translate-x-1/2 rounded-t-[44px] border border-mn-key-line bg-[#0f1116] p-2 shadow-mn-float">
            <div className="relative h-full overflow-hidden rounded-t-[36px] bg-mn-win">
              {EDITOR_TABS.map((tab) => (
                <div
                  key={tab.id}
                  aria-hidden={tab.id !== activeTab}
                  className={cn(
                    "absolute inset-x-0 transition-opacity duration-300 motion-reduce:transition-none",
                    tab.id !== activeTab && "opacity-0",
                  )}
                >
                  <ThemePicture
                    alt={tab.alt}
                    sizes="244px"
                    image={EDITOR_IMAGES[tab.id].phone}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Tabs.Root>
    </section>
  );
}
