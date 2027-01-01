import { PlusIcon, ScanTextIcon } from "lucide-react";
import type { ReactNode } from "react";
import { MacWindow } from "@/components/landing/shared/mac-window";
import {
  HandNote,
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import { ThemePicture } from "@/components/landing/shared/theme-picture";
import { Wallpaper } from "@/components/landing/shared/wallpaper";
import { cn } from "@/lib/utils";
import { ASK_IMAGES } from "@/public/landing/asset";
import type { LandingFeature, WallpaperName } from "@/types/landing";

const examples: {
  id: string;
  title: [string, string];
  keyIcon: ReactNode;
  step: string;
  text: string;
  soon: LandingFeature;
  wallpaper: WallpaperName;
  windowTitle: string;
  image: keyof typeof ASK_IMAGES;
  alt: string;
}[] = [
  {
    id: "quizzes",
    title: ["Quiz me on", "mitosis."],
    keyIcon: <PlusIcon className="size-6" />,
    step: "Add the file, then ask",
    text: "Ten questions, marked as you answer. Get one wrong and you see why before you move on.",
    soon: "quizzes",
    wallpaper: "teal",
    windowTitle: "Quiz",
    image: "quiz",
    alt: "A quiz question about meiosis, answered correctly",
  },
  {
    id: "ai-score",
    title: ["Does this", "sound like AI?"],
    keyIcon: <ScanTextIcon className="size-6" />,
    step: "Press Scan in the editor",
    text: "Flagged sentences are marked on the page, so you can put them in your own words.",
    soon: "score",
    wallpaper: "crimson",
    windowTitle: "HIST 102 assignment",
    image: "score",
    alt: "A history assignment with one sentence flagged by the AI score check",
  },
  {
    id: "skills",
    title: ["Check my", "lab report."],
    keyIcon: "/",
    step: "Type a slash, pick a skill",
    text: "Save the instructions you use most, give them a name, and run them in any chat.",
    soon: "skills",
    wallpaper: "forest",
    windowTitle: "Skills",
    image: "skills",
    alt: "A menu of saved skills, such as Exam revision and Lab report checker",
  },
];

// Pen ring and a handwritten rewrite, drawn over the flagged sentence
function RewriteMarks() {
  return (
    <div aria-hidden>
      <svg
        viewBox="0 0 427 122"
        fill="none"
        stroke="#f4c55f"
        strokeWidth="3.5"
        strokeLinecap="round"
        className="absolute top-[25.6%] left-[1%] w-[97%]"
      >
        <path d="M313 12C323 14 355 19 372 24C388 29 402 35 411 42C420 48 425 55 425 62C425 68 421 76 413 82C404 88 391 95 375 100C359 105 339 110 317 113C296 116 271 119 246 120C222 121 195 121 171 120C147 118 122 115 101 112C80 108 60 103 45 98C30 92 18 86 11 79C4 72 1 65 2 58C4 51 10 44 21 37C31 31 46 25 64 20C81 15 103 11 126 8C149 5 175 3 200 2C226 2 252 2 276 4C300 5 325 8 345 11C365 15 383 19 396 24" />
      </svg>
    </div>
  );
}

export function AskExamples() {
  return (
    <section className="relative overflow-x-clip px-5 pt-[110px] pb-[30px] md:px-10 md:pt-[150px] md:pb-10 xl:pt-[190px] xl:pb-15">
      <div aria-hidden className="mn-grid absolute inset-0" />

      <SectionHeading className="relative">
        <SectionTitle className="md:text-[72px] md:leading-none md:tracking-[-0.05em] xl:text-[92px]">
          Ask the way
          <br />
          you’d ask a friend.
        </SectionTitle>
        <SectionLead>
          No prompt tricks. Say what you need and attach the file.
        </SectionLead>
      </SectionHeading>

      <div className="relative mx-auto mt-14 flex max-w-[480px] flex-col gap-20 md:mt-21 md:max-w-[754px] md:gap-24 xl:mt-26 xl:max-w-[1120px] xl:gap-[150px]">
        {/* Cable that runs from one picture to the next */}
        <svg
          aria-hidden
          viewBox="0 0 754 1338"
          fill="none"
          strokeWidth="3.5"
          className="absolute top-0 left-0 hidden w-[754px] max-w-none stroke-mn-ink md:block xl:hidden"
        >
          <path d="M227 376C227 442 267 434 337 430C417 426 600 412 600 484M600 854C600 920 560 912 490 908C410 904 227 890 227 962" />
        </svg>
        <svg
          aria-hidden
          viewBox="0 0 1120 1740"
          fill="none"
          strokeWidth="4"
          className="absolute top-0 left-0 hidden w-[1120px] max-w-none stroke-mn-ink xl:block"
        >
          <path d="M384 474C384 550 444 584 534 572C634 558 642 496 590 498C534 500 552 576 646 576C734 576 860 560 860 636M860 1104C860 1180 800 1214 710 1202C610 1188 602 1126 654 1128C710 1130 692 1206 598 1206C510 1206 324 1190 324 1266" />
        </svg>

        {examples.map((example, index) => {
          const isFlipped = index % 2 === 1;
          return (
            <article
              key={example.id}
              id={example.id}
              className={cn(
                "flex scroll-mt-24 flex-col gap-[26px] md:flex-row md:items-center md:justify-between md:gap-10",
                !isFlipped && "md:flex-row-reverse",
              )}
            >
              <div className="flex flex-col items-start gap-[18px] md:max-w-[322px] md:flex-1 md:gap-5 xl:max-w-[390px] xl:gap-6">
                <h3 className="text-[32px] leading-[1.08] font-semibold tracking-[-0.04em] text-mn-ink md:text-[40px] md:leading-[1.06] lg:text-[46px]">
                  {example.title[0]}
                  <br />
                  {example.title[1]}
                </h3>
                <div className="flex items-center gap-4">
                  <span
                    aria-hidden
                    className="mn-key flex size-16 shrink-0 items-center justify-center rounded-[14px] border border-mn-key-line text-[26px] leading-none font-semibold text-white"
                  >
                    {example.keyIcon}
                  </span>
                  <span className="text-base leading-[1.45] font-semibold tracking-[-0.01em] text-mn-ink">
                    {example.step}
                  </span>
                </div>
                <p className="text-base leading-[1.5] tracking-normal text-mn-body">
                  {example.text}
                </p>
                <SoonTag feature={example.soon} />
              </div>

              <div className="relative h-[372px] w-full shrink-0 overflow-hidden rounded-[22px] shadow-mn-picture md:h-[382px] md:w-[366px] md:rounded-3xl xl:h-[480px] xl:w-[620px] xl:rounded-[28px]">
                <Wallpaper name={example.wallpaper} />
                <MacWindow
                  title={example.windowTitle}
                  className="absolute inset-x-6 top-6 h-full md:inset-x-[25px] xl:inset-x-[90px] xl:top-[34px]"
                >
                  <div className="relative">
                    <ThemePicture
                      alt={example.alt}
                      sizes="(min-width: 80rem) 440px, (min-width: 48rem) 316px, 432px"
                      image={ASK_IMAGES[example.image]}
                    />
                    {example.image === "score" && <RewriteMarks />}
                  </div>
                </MacWindow>
                {example.image === "score" && (
                  <div className="absolute right-3 bottom-1 w-[214px] overflow-hidden rounded-xl border border-mn-win-line bg-mn-win shadow-mn-window xl:right-[34px] xl:-bottom-1 xl:w-64">
                    <p className="flex h-7 items-center justify-center bg-mn-win-bar text-xs font-semibold tracking-[-0.01em] text-mn-body">
                      Your version
                    </p>
                    <HandNote className="px-3 pt-2.5 pb-3 text-[23px] leading-[1.05] whitespace-nowrap text-mn-ink xl:px-4 xl:text-[27px] xl:leading-[1.05]">
                      It didn’t cause the war.
                      <br />
                      It set it off.
                    </HandNote>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
