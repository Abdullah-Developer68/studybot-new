import { GOOD_TO_KNOW } from "@/components/landing/data";

export function GoodToKnow() {
  return (
    <section
      aria-label="Good to know"
      className="px-5 py-22 md:px-10 md:py-[110px] xl:py-35"
    >
      <ul className="mx-auto grid max-w-[480px] gap-9 md:max-w-[754px] md:grid-cols-3 md:gap-8 xl:max-w-[1120px] xl:gap-14">
        {GOOD_TO_KNOW.map(({ title, text }) => (
          <li key={title} className="flex flex-col gap-2">
            <h3 className="text-lg leading-[1.3] font-semibold tracking-[-0.02em] text-mn-ink">
              {title}
            </h3>
            <p className="text-base leading-[1.5] tracking-normal text-mn-body">
              {text}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
