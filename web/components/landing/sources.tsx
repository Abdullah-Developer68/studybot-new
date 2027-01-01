import {
  HandNote,
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";
import { ThemePicture } from "@/components/landing/shared/theme-picture";
import { DECK_IMAGES } from "@/public/landing/asset";

// A deck of documents with one white card pulled up as the answer
export function Sources() {
  return (
    <section className="overflow-x-clip px-5 pt-4 md:px-10 md:pt-6 xl:pt-10">
      <SectionHeading>
        <HandNote className="rotate-2">search</HandNote>
        <SectionTitle>
          Get answers from
          <br />a mountain of docs.
        </SectionTitle>
        <SectionLead>
          Ask about a file and StudyBot names the pages it used, so you can
          check them yourself.
        </SectionLead>
      </SectionHeading>

      <div className="relative mx-auto -mt-6 max-w-[480px] md:mt-13 md:h-[480px] md:max-w-[754px] xl:mt-13 xl:h-[570px] xl:max-w-[1120px]">
        {/* The deck runs on behind the black section below */}
        <div className="relative -mx-5 -mb-8 min-[520px]:max-md:mask-x-from-96% md:absolute md:top-[-60px] md:left-1/2 md:m-0 md:w-[834px] md:-translate-x-1/2 xl:w-[1440px]">
          <ThemePicture
            alt="A deck of 24 dark StudyBot cards, with card 8 in white pulled up above the rest"
            sizes="(min-width: 80rem) 1440px, (min-width: 48rem) 834px, 100vw"
            image={DECK_IMAGES.phone}
            md={DECK_IMAGES.tablet}
            xl={DECK_IMAGES.desktop}
          />
        </div>

        {/* Hand-drawn pointer to the white card */}
        <div aria-hidden className="text-mn-amber">
          <HandNote className="absolute top-[19%] -left-2 rotate-6 text-[min(6.4vw,25px)] leading-[1.05] whitespace-nowrap md:-top-px md:left-[calc(50%+260px)] md:rotate-4 md:text-[27px] xl:top-[23px] xl:left-[calc(50%+279px)]">
            right here
          </HandNote>
          <svg
            viewBox="-1 -1 46 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute top-[26%] left-[min(10.2vw,40px)] w-[min(11.5vw,46px)] md:hidden"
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
