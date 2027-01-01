import { SMALL_THINGS } from "@/components/landing/data";
import { SectionTitle } from "@/components/landing/shared/section-heading";
import { SoonTag } from "@/components/landing/shared/soon-tag";

export function SmallThings() {
  return (
    <section className="px-5 pt-25 pb-24 md:px-10 md:py-[130px] xl:py-[170px]">
      <SectionTitle className="text-center">
        And the small
        <br />
        stuff, sorted.
      </SectionTitle>
      <ul className="mx-auto mt-10 grid max-w-[480px] grid-cols-2 gap-x-5 gap-y-[34px] border-t border-mn-line pt-[34px] md:mt-13 md:max-w-[754px] md:gap-x-7 xl:mt-16 xl:max-w-[1120px] xl:grid-cols-4">
        {SMALL_THINGS.map(({ title, text, soon }) => (
          <li key={title} className="flex flex-col items-start gap-1.5">
            <h3 className="text-lg leading-[1.3] font-semibold tracking-[-0.02em] text-mn-ink">
              {title}
            </h3>
            <p className="text-base leading-[1.5] tracking-normal text-mn-body">
              {text}
            </p>
            <SoonTag feature={soon} className="mt-1" />
          </li>
        ))}
      </ul>
    </section>
  );
}
