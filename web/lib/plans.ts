import type { Plan } from "@/types/user";

// Shown on the pricing page and the landing page
export const PLANS: Plan[] = [
  {
    tier: "free",
    name: "Free",
    tagline: "Try StudyBot on a few assignments.",
    monthlyPrice: "£0",
    yearlyPrice: "£0",
    yearlyTotal: "forever",
    features: [
      { text: "200 credits a month", included: true },
      { text: "Chat with 1 file at a time", included: true },
      { text: "APA and MLA templates", included: true },
      { text: "Humanizer", included: false },
      { text: "Custom templates", included: false },
    ],
  },
  {
    tier: "pro",
    name: "Pro",
    tagline: "For a full term of essays and lab reports.",
    monthlyPrice: "£6.99",
    yearlyPrice: "£5.59",
    yearlyTotal: "£67 billed yearly",
    features: [
      { text: "2,000 credits a month", included: true },
      { text: "Chat with up to 10 files", included: true },
      { text: "All 12 templates and exports", included: true },
      { text: "Humanizer, balanced strength", included: true },
      { text: "Upload 5 custom templates", included: true },
    ],
  },
  {
    tier: "max",
    name: "Max",
    tagline: "Dissertations, group projects and exam season.",
    monthlyPrice: "£14.99",
    yearlyPrice: "£11.99",
    yearlyTotal: "£144 billed yearly",
    badge: "Most credits",
    features: [
      { text: "6,000 credits a month", included: true },
      { text: "Unlimited files per chat", included: true },
      { text: "Every model, incl. top reasoning models", included: true },
      { text: "Humanizer, all strengths", included: true },
      { text: "Unlimited custom templates", included: true },
    ],
  },
];
