import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AnnotatedSlide } from "./annotated-slide";
import { Band, Kicker } from "./parts";

// The headline animates with CSS, so it shows before any JavaScript has loaded
const rise =
  "animate-in fill-mode-both ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none";

function HeadlineLine({
  delay,
  className,
  children,
}: {
  delay: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className="-mb-[0.16em] block overflow-hidden pb-[0.16em]">
      <span
        className={cn(
          rise,
          "slide-in-from-bottom block duration-900",
          className,
        )}
        style={{ animationDelay: `${delay}ms` }}
      >
        {children}{" "}
      </span>
    </span>
  );
}

function HeroText({
  delay,
  className,
  children,
}: {
  delay: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        rise,
        "fade-in slide-in-from-bottom-4 duration-800",
        className,
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export function LandingHero() {
  return (
    <Band innerClassName="grid items-center gap-14 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,524px)] lg:gap-10 xl:gap-12">
      <div className="flex flex-col gap-7 sm:gap-8">
        <HeroText delay={0}>
          <Kicker number="00">For university students</Kicker>
        </HeroText>
        <h1 className="text-[clamp(44px,14vw,88px)] leading-[0.98] font-medium tracking-[-0.045em] lg:text-[clamp(56px,6.2vw,88px)]">
          <HeadlineLine delay={80} className="text-faint">
            Read it once.
          </HeadlineLine>
          <HeadlineLine delay={180}>Know it by</HeadlineLine>
          <HeadlineLine delay={280}>exam week.</HeadlineLine>
        </h1>
        <HeroText delay={420}>
          <p className="max-w-[500px] text-base leading-[1.55] text-muted-foreground sm:text-lg">
            StudyBot reads your lecture decks, explains them in plain words,
            quizzes you before the exam and helps you write the essay in your
            own voice.
          </p>
        </HeroText>
        <HeroText delay={520} className="flex flex-wrap gap-3">
          <Button asChild className="h-11 rounded-full px-6 sm:h-10 sm:px-5">
            <Link href="/sign-up">Start free</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-11 rounded-full bg-card px-6 sm:h-10 sm:px-5"
          >
            <a href="#ask">See a study session</a>
          </Button>
        </HeroText>
        <HeroText delay={620}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-muted-foreground">
            <li>200 free credits a month</li>
            <li>No card</li>
            <li>Any email works</li>
          </ul>
        </HeroText>
      </div>
      <AnnotatedSlide />
    </Band>
  );
}
