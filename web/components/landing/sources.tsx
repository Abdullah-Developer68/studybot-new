import { Deck } from "@/components/landing/deck";
import {
  HandNote,
  SectionHeading,
  SectionLead,
  SectionTitle,
} from "@/components/landing/shared/section-heading";

// A deck of documents. The white card slides up with the answer while scrolling.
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
        <Deck />
      </div>
    </section>
  );
}
