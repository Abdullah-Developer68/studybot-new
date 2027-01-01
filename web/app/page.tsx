import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import { AskExamples } from "@/components/landing/ask-examples";
import { Closing } from "@/components/landing/closing";
import { Comparison } from "@/components/landing/comparison";
import { EditorShowcase } from "@/components/landing/editor-showcase";
import { Footer } from "@/components/landing/footer";
import { GoodToKnow } from "@/components/landing/good-to-know";
import { Hero } from "@/components/landing/hero";
import { Models } from "@/components/landing/models";
import { Pricing } from "@/components/landing/pricing";
import { Questions } from "@/components/landing/questions";
import { SixJobs } from "@/components/landing/six-jobs";
import { SmallThings } from "@/components/landing/small-things";
import { Sources } from "@/components/landing/sources";
import { TopBar } from "@/components/landing/top-bar";

// Handwriting for the small notes, only used on this page
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: "500",
  preload: false,
});

export const metadata: Metadata = {
  title: "StudyBot: get through everything that’s due",
  description:
    "An AI study partner for students. Chat about your coursework with leading AI models, with 150 free credits every month.",
};

// Landing page. Signed-in students are sent to /chat by proxy.ts.
export default function LandingPage() {
  return (
    <div className={`midnight ${caveat.variable} bg-mn-paper`}>
      <TopBar />
      <main>
        <Hero />
        <Sources />
        <SixJobs />
        <AskExamples />
        <EditorShowcase />
        <SmallThings />
        <Comparison />
        <GoodToKnow />
        <Models />
        <Pricing />
        <Questions />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
