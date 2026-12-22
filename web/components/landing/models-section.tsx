import { models } from "@/components/chat/data";
import { ProviderLogo } from "@/components/global/brand";
import { cn } from "@/lib/utils";
import { Reveal } from "./motion";
import { Band, Kicker, Meta, TwoToneHeading, windowClass } from "./parts";

const FREE = " (Free)";
const columns =
  "grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-4 px-4 @xl:grid-cols-[20px_minmax(0,226px)_minmax(0,1fr)_32px] @xl:gap-x-5 @xl:px-6";

const prices = [
  { sign: "£", text: "1 credit a message" },
  { sign: "££", text: "2 credits a message" },
];

export function ModelsSection() {
  return (
    <Band
      id="models"
      innerClassName="grid items-start gap-12 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-14 xl:grid-cols-[minmax(0,404px)_minmax(0,1fr)] xl:gap-16"
    >
      <Reveal className="flex flex-col gap-6">
        <Kicker number="05">Models</Kicker>
        <TwoToneHeading
          first="A model for every task."
          second="One credit balance."
        />
        <p className="text-base leading-[1.55] text-muted-foreground">
          Quick question or long essay, pick the model that suits it. The cost
          shows before you send, and you can switch in the middle of a chat.
        </p>
        <ul className="space-y-2 font-mono text-xs text-muted-foreground">
          {prices.map(({ sign, text }) => (
            <li key={sign}>
              <span className="mr-2 inline-block w-5 text-foreground">
                {sign}
              </span>
              {text}
            </li>
          ))}
        </ul>
      </Reveal>
      <div className={cn(windowClass, "@container overflow-hidden rounded-xl")}>
        <div
          aria-hidden
          className={cn(columns, "border-b border-border bg-muted py-3")}
        >
          <Meta className="col-start-2 uppercase">Model</Meta>
          <Meta className="uppercase @max-xl:hidden">Best for</Meta>
          <Meta className="text-right uppercase">Cost</Meta>
        </div>
        <ul>
          {models.map((model, i) => (
            <li
              key={model.id}
              className="border-b border-border transition-colors last:border-b-0 hover:bg-muted"
            >
              <Reveal delay={i * 0.05} className={cn(columns, "py-4")}>
                <ProviderLogo provider={model.provider} />
                <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium tracking-[-0.015em]">
                  {model.name.replace(FREE, "")}
                  {model.name.endsWith(FREE) && (
                    <span className="rounded-full bg-success/12 px-2 py-0.5 text-[10.5px] font-medium tracking-normal text-success">
                      Free
                    </span>
                  )}
                </span>
                <span className="text-sm leading-snug text-muted-foreground @max-xl:order-1 @max-xl:col-start-2 @max-xl:mt-1">
                  {model.description}
                </span>
                <span className="text-right font-mono text-[13px]">
                  {"£".repeat(model.cost)}
                </span>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </Band>
  );
}
