import {
  ArrowRightIcon,
  FileTextIcon,
  ListChecksIcon,
  MessageSquareIcon,
  ScanSearchIcon,
} from "lucide-react";
import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";

const features = [
  {
    title: "Study chat",
    description:
      "Ask about lectures, notes and readings, and attach PDFs, slides and images for context.",
    Icon: MessageSquareIcon,
  },
  {
    title: "Quizzes",
    description:
      "Turn any topic into a quick multiple-choice quiz with explanations for every answer.",
    Icon: ListChecksIcon,
  },
  {
    title: "Assignment writing",
    description:
      "Draft essays and lab reports from templates, with a word count against your target.",
    Icon: FileTextIcon,
  },
  {
    title: "AI score check",
    description:
      "See how much of your draft reads as AI-written before you submit, sentence by sentence.",
    Icon: ScanSearchIcon,
  },
] as const;

// Top bar: brand, theme toggle and a way into the app
export function LandingHeader() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <Link href="/" className="flex items-center gap-[9px]">
        <StudyBotMark />
        <span className="text-base font-semibold tracking-[-0.02em]">
          StudyBot
        </span>
      </Link>
      <div className="flex items-center gap-2">
        <Button
          asChild
          variant="ghost"
          className="hidden rounded-full px-3 sm:inline-flex"
        >
          <Link href="/pricing">Pricing</Link>
        </Button>
        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />
        <Button asChild variant="outline" className="rounded-full px-4">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild className="rounded-full px-4">
          <Link href="/chat">Open app</Link>
        </Button>
      </div>
    </header>
  );
}

export function LandingHero() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24 sm:pb-20">
      <span className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
        Your AI study partner
      </span>
      <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
        Study smarter, from lecture notes to final draft
      </h1>
      <p className="max-w-xl text-base text-balance text-muted-foreground sm:text-lg">
        Chat with leading AI models about your coursework, test yourself with
        quizzes, and write assignments in one place.
      </p>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Button asChild size="lg" className="h-11 gap-2 rounded-full px-6">
          <Link href="/chat">
            Start studying
            <ArrowRightIcon strokeWidth={1.75} />
          </Link>
        </Button>
        <Button
          asChild
          size="lg"
          variant="outline"
          className="h-11 rounded-full px-6"
        >
          <a href="#features">See features</a>
        </Button>
      </div>
    </section>
  );
}

export function LandingFeatures() {
  return (
    <section
      id="features"
      className="mx-auto w-full max-w-6xl scroll-mt-8 px-4 pb-20 sm:px-6"
    >
      <h2 className="sr-only">Features</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ title, description, Icon }) => (
          <li
            key={title}
            className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
          >
            <span className="flex size-9 items-center justify-center rounded-md bg-muted text-foreground">
              <Icon className="size-[18px]" strokeWidth={1.75} />
            </span>
            <h3 className="text-[15px] font-medium">{title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-6 text-xs text-muted-foreground sm:px-6">
        <span>© StudyBot</span>
        <div className="flex items-center gap-4">
          <Link href="/pricing" className="hover:text-foreground">
            Pricing
          </Link>
          <span>Made for students</span>
        </div>
      </div>
    </footer>
  );
}
