import {
  HandNote,
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import { ThemePicture } from "@/components/landing/shared/theme-picture";
import { DECK_IMAGES } from "@/public/landing/asset";

// Answer on the left, and the slide it came from standing up in the deck
export function Sources() {
  return (
    <section className="overflow-x-clip px-5 pt-4 md:px-10 md:pt-6 xl:pt-10">
      <SectionHeading>
        <HandNote className="rotate-2">so where did that come from?</HandNote>
        <SectionTitle>
          Every answer
          <br />
          shows its slides.
        </SectionTitle>
        <SectionLead>
          Ask about a file and StudyBot names the pages it used, so you can
          check them yourself.
        </SectionLead>
        <SoonTag feature="files" />
      </SectionHeading>

      <div className="relative mx-auto mt-10 max-w-[480px] md:mt-13 md:h-[480px] md:max-w-[754px] xl:mt-16 xl:h-[570px] xl:max-w-[1120px]">
        <div className="relative z-10 flex flex-col items-center gap-3 text-center md:absolute md:top-0 md:left-0 md:items-start md:text-left xl:-top-1 xl:gap-3.5">
          <p className="rounded-[17px] rounded-br-[5px] bg-mn-quiet px-3.5 py-2 text-base leading-[1.4] tracking-[-0.01em] text-mn-ink md:rounded-br-[17px] md:rounded-bl-[5px]">
            What does mitosis do?
          </p>
          <p className="max-w-[310px] text-[23px] leading-[1.22] font-semibold tracking-[-0.03em] text-balance text-mn-ink md:max-w-[220px] md:text-2xl md:text-wrap xl:max-w-[310px] xl:text-[34px]">
            Mitosis makes two identical cells, for growth and repair.
          </p>
          <p className="rounded-full bg-mn-ink px-3 py-[5px] text-sm leading-[1.4] font-medium tracking-[-0.01em] text-mn-on-ink xl:px-[13px] xl:py-1.5 xl:text-[15px]">
            Slide 8
          </p>
        </div>

        {/* The deck runs on behind the black section below */}
        <div className="relative -mx-5 -mt-[20%] -mb-8 md:absolute md:top-[-60px] md:left-1/2 md:m-0 md:w-[834px] md:-translate-x-1/2 xl:w-[1440px]">
          <ThemePicture
            alt="A deck of 24 lecture slides on cell division, with slide 8, Mitosis, pulled up above the rest"
            sizes="(min-width: 80rem) 1440px, (min-width: 48rem) 834px, 100vw"
            image={DECK_IMAGES.phone}
            md={DECK_IMAGES.tablet}
            xl={DECK_IMAGES.desktop}
          />
        </div>

        {/* Hand-drawn pointer to slide 8 */}
        <div aria-hidden className="text-mn-amber">
          <HandNote className="absolute top-[31%] -left-2 rotate-6 text-[25px] leading-[1.05] whitespace-nowrap md:-top-px md:left-[calc(50%+260px)] md:rotate-4 md:text-[27px] xl:top-[23px] xl:left-[calc(50%+279px)]">
            right here
          </HandNote>
          <svg
            viewBox="-1 -1 46 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute top-[38%] left-10 w-[46px] md:hidden"
          >
            <path d="M0 0C4 18 22 30 44 26M35.5 23.2 44 26 37 31.7" />
          </svg>
          <svg
            viewBox="-1 -1 52 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute top-6 left-[calc(50%+212px)] hidden w-[41px] md:block xl:top-12 xl:left-[calc(50%+220px)] xl:w-[52px]"
          >
            <path d="M50 0C26 2 8 10 0 24M7.7 19.3 0 24 .2 15" />
          </svg>
        </div>
      </div>
    </section>
  );
}
