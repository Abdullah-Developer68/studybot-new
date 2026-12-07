import {
  LandingFeatures,
  LandingFooter,
  LandingHeader,
  LandingHero,
} from "@/components/landing/landing";

// Landing page. Signed-in students are sent to /chat by proxy.ts.
export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <LandingHeader />
      <main className="flex-1">
        <LandingHero />
        <LandingFeatures />
      </main>
      <LandingFooter />
    </div>
  );
}
