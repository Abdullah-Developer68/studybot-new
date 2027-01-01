import { MinusIcon, PlusIcon } from "lucide-react";
import { QUESTIONS } from "@/components/landing/data";
import { SectionTitle } from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function Questions() {
  return (
    <section className="px-5 pt-26 md:px-10 md:pt-34 xl:pt-44">
      <SectionTitle className="text-center">Fair questions.</SectionTitle>
      <Accordion
        type="single"
        collapsible
        defaultValue={QUESTIONS[0].id}
        className="mx-auto mt-9 max-w-[480px] border-y border-mn-line md:mt-11 md:max-w-[680px] xl:mt-13 xl:max-w-[760px]"
      >
        {QUESTIONS.map(({ id, question, answer, soon }) => (
          <AccordionItem key={id} value={id} className="border-mn-line">
            {/* The design uses plus and minus, so the default arrows are hidden */}
            <AccordionTrigger className="items-center gap-4 px-0.5 py-[22px] text-[17px] aria-expanded:pb-2.5 leading-[1.45] font-semibold tracking-[-0.01em] text-mn-ink hover:no-underline focus-visible:border-transparent focus-visible:ring-mn-ink/30 **:data-[slot=accordion-trigger-icon]:hidden">
              {question}
              <PlusIcon className="size-[18px] shrink-0 text-mn-body group-aria-expanded/accordion-trigger:hidden" />
              <MinusIcon className="hidden size-[18px] shrink-0 text-mn-body group-aria-expanded/accordion-trigger:block" />
            </AccordionTrigger>
            <AccordionContent className="flex h-auto max-w-[600px] flex-col items-start gap-3 px-0.5 pr-8 pb-[22px] text-base leading-[1.5] tracking-normal text-mn-body">
              {answer}
              <SoonTag feature={soon} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
