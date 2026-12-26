import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in · StudyBot" };

export default function SignInPage() {
  // The form reads ?next= from the URL, which is only known per request
  return (
    <Suspense fallback={<div className="h-[340px]" />}>
      <SignInForm />
    </Suspense>
  );
}
