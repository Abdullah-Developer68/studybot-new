import type { Metadata } from "next";
import { AskSection } from "@/components/landing/ask-section";
import { ClosingSection } from "@/components/landing/closing-section";
import { LandingHero } from "@/components/landing/hero";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { ModelsSection } from "@/components/landing/models-section";
import { LandingMotion } from "@/components/landing/motion";
import { PricingSection } from "@/components/landing/pricing-section";
import { SkillsSection } from "@/components/landing/skills-section";
import { TermRuler } from "@/components/landing/term-ruler";
import { TestSection } from "@/components/landing/test-section";
import { WriteSection } from "@/components/landing/write-section";

export const metadata: Metadata = {
  title: "StudyBot: read it once, know it by exam week",
  description:
    "StudyBot reads your lecture decks, explains them in plain words, quizzes you before the exam and helps you write the essay in your own voice.",
};

// Without JavaScript nothing scrolls into view, so show it all at once
const noScriptStyle =
  "[data-landing] main [style]{opacity:1!important;transform:none!important}";

// Landing page. Signed-in students are sent to /chat by proxy.ts.
export default function LandingPage() {
  return (
    <LandingMotion>
      <div data-landing className="min-h-dvh bg-background">
        <noscript>
          <style>{noScriptStyle}</style>
        </noscript>
        <LandingHeader />
        <main className="overflow-x-clip">
          <LandingHero />
          <TermRuler />
          <AskSection />
          <TestSection />
          <WriteSection />
          <ModelsSection />
          <SkillsSection />
          <PricingSection />
          <ClosingSection />
        </main>
        <LandingFooter />
      </div>
    </LandingMotion>
  );
}
