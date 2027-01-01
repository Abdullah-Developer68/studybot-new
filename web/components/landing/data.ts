import {
  LayoutTemplateIcon,
  ListChecksIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  PencilLineIcon,
  ScanTextIcon,
} from "lucide-react";
import { PLAN_CREDITS } from "@/lib/plan-credits";
import type {
  ComparedApp,
  EditorTab,
  JobId,
  LandingFeature,
  WallpaperName,
} from "@/types/landing";
import type { PlanTier } from "@/types/plan";

// Features that are not live yet. Set one to false when it ships and every
// "Coming soon" label for it goes away.
export const COMING_SOON: Record<LandingFeature, boolean> = {
  files: true,
  quizzes: true,
  writing: true,
  templates: true,
  score: true,
  skills: true,
  export: true,
  paidPlans: true,
};

export const NAV_LINKS = [
  { label: "Study chat", href: "#job-chat" },
  { label: "Quizzes", href: "#quizzes" },
  { label: "Writing", href: "#writing" },
  { label: "Pricing", href: "#pricing" },
];

type Job = {
  id: JobId;
  name: string;
  text: string;
  windowTitle: string;
  alt: string;
  // Skills has none and shows a "/" instead
  Icon?: LucideIcon;
  iconClassName: string;
  wallpaper: WallpaperName;
  soon?: LandingFeature;
};

export const JOBS: Job[] = [
  {
    id: "chat",
    name: "Study chat",
    text: "Ask about a lecture, a reading or a problem set.",
    windowTitle: "Study chat",
    alt: "A chat comparing mitosis and meiosis in a short table",
    Icon: MessageSquareTextIcon,
    iconClassName: "from-[#9384ff] to-[#5a3fe0]",
    wallpaper: "violet",
  },
  {
    id: "quizzes",
    name: "Quizzes",
    text: "Ten questions from your file, marked as you answer.",
    windowTitle: "Quiz",
    alt: "A multiple-choice quiz on cell division with one answer marked correct",
    Icon: ListChecksIcon,
    iconClassName: "from-[#45c9d8] to-[#137c98]",
    wallpaper: "teal",
    soon: "quizzes",
  },
  {
    id: "writing",
    name: "Writing",
    text: "Write the assignment with the word count in view.",
    windowTitle: "HIST 102 assignment",
    alt: "A history assignment open in the editor, with the word count at the top",
    Icon: PencilLineIcon,
    iconClassName: "from-[#ff7288] to-[#c91f43]",
    wallpaper: "crimson",
    soon: "writing",
  },
  {
    id: "templates",
    name: "Templates",
    text: "Start with the right layout and your details filled in.",
    windowTitle: "Templates",
    alt: "A library of assignment templates, with APA 7th set as the default",
    Icon: LayoutTemplateIcon,
    iconClassName: "from-[#5ec7a0] to-[#1d7759]",
    wallpaper: "forest",
    soon: "templates",
  },
  {
    id: "score",
    name: "AI score check",
    text: "See which sentences sound like AI, then rewrite them.",
    windowTitle: "AI score check",
    alt: "Scan results for an assignment, with two sentences marked for a rewrite",
    Icon: ScanTextIcon,
    iconClassName: "from-[#ffc45c] to-[#d9820f]",
    wallpaper: "amber",
    soon: "score",
  },
  {
    id: "skills",
    name: "Skills",
    text: "Save instructions once, then run them with a slash.",
    windowTitle: "Skills",
    alt: "The skills menu opened by typing a slash in the chat box",
    iconClassName: "from-[#6b707d] to-[#2c2f37]",
    wallpaper: "forest",
    soon: "skills",
  },
];

export const EDITOR_TABS: { id: EditorTab; label: string; alt: string }[] = [
  {
    id: "chat",
    label: "Chat",
    alt: "StudyBot chat with a comparison of mitosis and meiosis",
  },
  {
    id: "write",
    label: "Write",
    alt: "StudyBot editor with a history assignment at 1,482 of 1,500 words",
  },
  {
    id: "templates",
    label: "Templates",
    alt: "StudyBot template library with essay, lab report and cover page layouts",
  },
];

export const SMALL_THINGS: {
  title: string;
  text: string;
  soon?: LandingFeature;
}[] = [
  {
    title: "Details filled in",
    text: "Templates add your name, course and date for you.",
    soon: "templates",
  },
  {
    title: "Word or PDF",
    text: "Export as often as you like, on every plan.",
    soon: "export",
  },
  {
    title: "Light and dark",
    text: "On your laptop, your tablet and your phone.",
  },
  {
    title: "Credits carry over",
    text: "One to three months, on paid plans.",
    soon: "paidPlans",
  },
];

export const COMPARED_APPS: {
  id: ComparedApp;
  name: string;
  shortName: string;
}[] = [
  { id: "chatApp", name: "An AI chat app", shortName: "AI chat app" },
  { id: "quizApp", name: "A quiz app", shortName: "Quiz app" },
  {
    id: "wordProcessor",
    name: "A word processor",
    shortName: "Word processor",
  },
];

export const COMPARISON: ({
  label: string;
  studyBot: string;
  soon?: LandingFeature;
} & Record<ComparedApp, string>)[] = [
  {
    label: "Works from",
    studyBot: "Slides, notes and readings",
    soon: "files",
    chatApp: "Files you attach",
    quizApp: "Cards you type in",
    wordProcessor: "What you type",
  },
  {
    label: "Shows its source",
    studyBot: "Names the slides it used",
    soon: "files",
    chatApp: "If you ask for it",
    quizApp: "No",
    wordProcessor: "You add them",
  },
  {
    label: "Quizzes",
    studyBot: "Marked as you answer",
    soon: "quizzes",
    chatApp: "You ask each time",
    quizApp: "Yes",
    wordProcessor: "No",
  },
  {
    label: "Writing",
    studyBot: "An editor with templates",
    soon: "writing",
    chatApp: "You copy it across",
    quizApp: "No",
    wordProcessor: "Yes",
  },
  {
    label: "AI models",
    studyBot: "All in one subscription",
    chatApp: "Usually one lab",
    quizApp: "Varies",
    wordProcessor: "Varies",
  },
];

export const GOOD_TO_KNOW = [
  {
    title: "Follow your course rules",
    text: "AI policies differ between modules. If you have to declare AI help, declare it.",
  },
  {
    title: "Check what matters",
    text: "StudyBot can make mistakes, so compare important facts with your course material.",
  },
  {
    title: "Keep your own voice",
    text: "Use the draft as a start. The argument, and the final wording, should be yours.",
  },
];

// Yearly plans cost this much less per month
const YEARLY_DISCOUNT = 0.2;

const numbers = new Intl.NumberFormat("en-US");

const planPoints = (tier: PlanTier, models: string) => {
  const { monthly, rolloverMonths } = PLAN_CREDITS[tier];
  return [
    `${numbers.format(monthly)} credits a month`,
    rolloverMonths === 0
      ? "No rollover"
      : `Rolls over ${rolloverMonths} ${rolloverMonths === 1 ? "month" : "months"}`,
    models,
  ];
};

const planPrices = (monthly: number) => ({
  monthly,
  yearly: monthly * (1 - YEARLY_DISCOUNT),
});

export const PLANS: {
  tier: PlanTier;
  name: string;
  note: string;
  wallpaper: WallpaperName;
  prices: { monthly: number; yearly: number };
  points: string[];
}[] = [
  {
    tier: "free",
    name: "Free",
    note: "start here",
    wallpaper: "violet",
    prices: planPrices(0),
    points: planPoints("free", "Muse Ember 1.1"),
  },
  {
    tier: "lite",
    name: "Lite",
    note: "a normal week",
    wallpaper: "teal",
    prices: planPrices(10),
    points: planPoints("lite", "Fast and mid-size models"),
  },
  {
    tier: "pro",
    name: "Pro",
    note: "exam season",
    wallpaper: "crimson",
    prices: planPrices(20),
    points: planPoints("pro", "Every model"),
  },
  {
    tier: "ultra",
    name: "Ultra",
    note: "thesis year",
    wallpaper: "forest",
    prices: planPrices(100),
    points: planPoints("ultra", "Every model"),
  },
];

export const QUESTIONS: {
  id: string;
  question: string;
  answer: string;
  soon?: LandingFeature;
}[] = [
  {
    id: "files",
    question: "Which files can I add?",
    answer:
      "PDF, Word, PowerPoint, Excel and images. Add several to one chat and ask across all of them.",
    soon: "files",
  },
  {
    id: "template",
    question: "Can I use my department’s template?",
    answer:
      "Yes. Upload it as a Word, PDF or Markdown file, then mark the parts StudyBot should fill in.",
    soon: "templates",
  },
  {
    id: "rollover",
    question: "Do unused credits carry over?",
    answer: `On paid plans, yes. Lite keeps them for ${PLAN_CREDITS.lite.rolloverMonths} month, Pro for ${PLAN_CREDITS.pro.rolloverMonths} and Ultra for ${PLAN_CREDITS.ultra.rolloverMonths}. Free credits start again each month.`,
  },
  {
    id: "score",
    question: "What does the AI score mean?",
    answer:
      "It is an estimate of how much of your text reads like AI wrote it. It is not proof either way, so use it to find sentences worth rewriting in your own words.",
    soon: "score",
  },
  {
    id: "mistakes",
    question: "Can StudyBot be wrong?",
    answer:
      "Yes. Every AI model makes mistakes, so check important facts against your course material before you rely on them.",
  },
];
