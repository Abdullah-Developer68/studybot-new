import Image from "next/image";
import { SectionLead } from "@/components/landing/shared/section-heading";
import { MODEL_BLOCKS } from "@/public/landing/asset";

const makers: {
  name: string;
  icon: keyof typeof MODEL_BLOCKS;
  models: [string, string];
}[] = [
  { name: "Meta", icon: "meta", models: ["Muse Ember 1.1", "on every plan"] },
  {
    name: "OpenAI",
    icon: "openai",
    models: ["GPT-6 Luna", "GPT-6.3 Astra"],
  },
  {
    name: "Anthropic",
    icon: "anthropic",
    models: ["Claude Sonnet 5.6", "Claude Opus 5.6"],
  },
  {
    name: "Google",
    icon: "google",
    models: ["Gemini 3.8 Flash", "Gemini 4 Carbon"],
  },
  { name: "DeepSeek", icon: "deepseek", models: ["V4.1 Flash", "V4 Pro"] },
];

export function Models() {
  return (
    <section className="relative z-10 rounded-[28px] border border-mn-z-edge bg-mn-zone px-5 pt-22 pb-20 md:rounded-[36px] md:px-10 md:pt-30 md:pb-[110px] xl:rounded-[44px] xl:pt-[150px] xl:pb-35">
      <div className="mx-auto max-w-[480px] md:max-w-[754px] xl:max-w-[1120px]">
        <h2 className="text-[clamp(34px,calc((100vw-48px)/7.65),46px)] leading-none font-semibold tracking-[-0.05em] text-mn-z-ink md:text-[80px] md:leading-[0.97] min-[834px]:text-[88px] xl:text-[132px] xl:leading-[0.96] xl:tracking-[-0.06em]">
          Every model.
          <br />
          <span className="whitespace-nowrap md:ml-15 xl:ml-30">
            One subscription.
          </span>
        </h2>
        <SectionLead className="mt-9 text-mn-z-body md:mt-12 md:max-w-[400px] xl:mt-14 xl:max-w-[400px]">
          Pick the model for each question. They all spend the same credits.
        </SectionLead>
        <ul className="mt-9 flex flex-col gap-[22px] md:mt-12 md:grid md:grid-cols-5 md:gap-4 xl:mt-14 xl:gap-10">
          {makers.map(({ name, icon, models }) => (
            <li
              key={name}
              className="flex items-center gap-[18px] md:flex-col md:items-start md:even:pt-[34px] xl:even:pt-10"
            >
              <Image
                src={MODEL_BLOCKS[icon]}
                alt=""
                sizes="112px"
                className="size-17 md:size-24 xl:size-28"
              />
              <div className="flex flex-col gap-0.5 md:gap-[3px]">
                <h3 className="text-base leading-[1.45] font-semibold tracking-[-0.01em] text-mn-z-ink">
                  {name}
                </h3>
                <p className="text-sm leading-[1.45] text-mn-z-body">
                  {models[0]}
                  <span className="md:hidden">, </span>
                  <br className="max-md:hidden" />
                  {models[1]}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
