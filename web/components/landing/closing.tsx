import { COMING_SOON } from "@/components/landing/data";
import { SectionTitle } from "@/components/landing/shared/section-heading";
import { StartFree } from "@/components/landing/shared/start-free";

const steps = [
  // Files cannot be added yet, but pasted notes work
  COMING_SOON.files ? "Paste your notes" : "Add a file",
  "Ask what lost you",
  "Get on with your week",
];

export function Closing() {
  return (
    <section className="flex flex-col items-center gap-[26px] px-5 pt-28 pb-25 text-center md:gap-[30px] md:px-10 md:pt-[150px] md:pb-[130px] xl:gap-[34px] xl:pt-[190px] xl:pb-[170px]">
      <SectionTitle size="giant">
        Your notes <br className="md:hidden" />
        are ready.
        <br />
        So is StudyBot.
      </SectionTitle>
      <ol className="flex flex-col items-center gap-2 text-base leading-[1.5] md:flex-row md:gap-7 xl:gap-9">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-2 text-mn-body">
            <span className="font-semibold text-mn-ink">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <StartFree />
    </section>
  );
}
