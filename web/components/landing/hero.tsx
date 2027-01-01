import { ClockIcon, FlaskConicalIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { COMING_SOON } from "@/components/landing/data";
import { SectionLead } from "@/components/landing/shared/section-heading";
import { StartFree } from "@/components/landing/shared/start-free";
import { PLAN_CREDITS } from "@/lib/plan-credits";
import { cn } from "@/lib/utils";
import { FILE_ICONS } from "@/public/asset";

const fileIcon = (src: typeof FILE_ICONS.pdf) => (
  <Image src={src} alt="" className="size-6 md:size-[27px]" />
);

// Coursework cards around the headline. Tablet and desktop places are measured
// from the middle of the screen, phone places from its edges.
const cards: {
  title: string;
  detail: string;
  icon: ReactNode;
  iconClassName: string;
  className: string;
}[] = [
  {
    title: "Week 6 slides",
    detail: "24 pages, unread",
    icon: fileIcon(FILE_ICONS.pdf),
    iconClassName: "bg-mn-win-bar",
    className:
      "top-[146px] right-2.5 rotate-[5deg] max-[350px]:top-[162px] md:top-[166px] md:right-auto md:left-[calc(50%-364px)] xl:top-[232px] xl:left-[calc(50%-623px)]",
  },
  {
    title: "BIO 210 quiz",
    detail: "Thursday, 9:00",
    icon: <ClockIcon className="size-[19px] md:size-[21px]" />,
    iconClassName: "bg-linear-to-b from-[#ff9f6b] to-[#d9531e] text-white",
    className:
      "top-[96px] left-2 -rotate-4 [animation-delay:-3s] md:top-[154px] md:left-[calc(50%+128px)] xl:top-[216px] xl:left-[calc(50%+389px)]",
  },
  {
    title: "HIST 102 assignment",
    detail: "1,500 words, due Friday",
    icon: fileIcon(FILE_ICONS.word),
    iconClassName: "bg-mn-win-bar",
    className:
      "top-[738px] right-2.5 rotate-3 [animation-delay:-5s] md:top-[769px] md:right-auto md:left-[calc(50%+78px)] xl:top-[631px] xl:left-[calc(50%+351px)]",
  },
  {
    title: "Lab report",
    detail: "Method still missing",
    icon: <FlaskConicalIcon className="size-[19px] md:size-[21px]" />,
    iconClassName: "bg-linear-to-b from-[#5ec7a0] to-[#1d7759] text-white",
    className:
      "top-[663px] left-2.5 -rotate-4 [animation-delay:-1.5s] md:top-[794px] md:left-[calc(50%-350px)] xl:top-[656px] xl:left-[calc(50%-595px)]",
  },
];

export function Hero() {
  const hasSoonFeatures = Object.values(COMING_SOON).some(Boolean);

  return (
    <section className="relative h-[871px] overflow-x-clip pt-[250px] md:h-[960px] md:pt-[300px] xl:h-[900px] xl:pt-[262px]">
      {/* Dots at the sides, light in the middle */}
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        <div className="mn-dots absolute inset-y-0 left-0 w-1/2 max-w-[195px] mask-top-left md:max-w-[417px] xl:max-w-[720px]" />
        <div className="mn-dots absolute inset-y-0 right-0 w-1/2 max-w-[195px] mask-top-right md:max-w-[417px] xl:max-w-[720px]" />
        <div className="absolute top-[-380px] left-1/2 h-[760px] w-[560px] -translate-x-1/2 bg-[radial-gradient(closest-side,var(--mn-glow),transparent)] dark:opacity-60 md:top-[-450px] md:h-[900px] md:w-[900px] xl:w-[1200px]" />
      </div>

      <div
        aria-hidden
        className="absolute inset-0 mx-auto max-w-[480px] md:max-w-none"
      >
        {cards.map((card) => (
          <div
            key={card.title}
            className={cn(
              "absolute flex items-center gap-[13px] rounded-[20px] border border-mn-float-line bg-mn-float py-3.5 pr-[22px] pl-3.5 shadow-mn-float motion-safe:animate-mn-drift",
              card.className,
            )}
          >
            <span
              className={cn(
                "flex size-[34px] items-center justify-center rounded-[11px] md:size-[38px]",
                card.iconClassName,
              )}
            >
              {card.icon}
            </span>
            <span className="flex flex-col gap-0.5 whitespace-nowrap">
              <span className="text-[15px] leading-[1.25] font-semibold tracking-[-0.01em] text-mn-ink md:text-base">
                {card.title}
              </span>
              <span className="text-[13px] leading-[1.3] text-mn-body md:text-sm">
                {card.detail}
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="relative flex flex-col items-center gap-6 px-5 text-center md:gap-7 xl:gap-[30px]">
        <h1 className="text-[clamp(40px,12.3vw,48px)] leading-[1.02] font-semibold tracking-[-0.04em] text-mn-ink md:text-[72px] md:leading-none md:tracking-[-0.05em] xl:text-[92px]">
          Get through
          <br />
          everything <br className="md:hidden" />
          that’s due.
        </h1>
        <SectionLead className="md:max-w-[600px] xl:max-w-[600px]">
          Add your slides, notes and briefs. StudyBot explains them, quizzes you
          on them, and gives you a proper editor to write in.
        </SectionLead>
        <div className="flex flex-col items-center gap-3.5">
          <StartFree />
          <p className="text-sm leading-[1.45] text-balance text-mn-body">
            {PLAN_CREDITS.free.monthly} free credits every month
            {hasSoonFeatures && (
              <>
                <br />
                Study chat is open now. The rest is coming soon.
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
