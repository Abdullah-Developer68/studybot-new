"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  AuthError,
  AuthField,
  AuthSubmit,
  AuthSwitch,
  AuthTitle,
} from "./auth-form";
import { CheckInbox } from "./check-inbox";

// Only paths on this site, so a link can not send people elsewhere
function safePath(next: string | null) {
  if (!next || !URL.canParse(next, window.location.origin)) return "/chat";
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.pathname : "/chat";
}

export function SignInForm() {
  const next = useSearchParams().get("next");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    setError(null);
    setIsPending(true);

    const result = await authClient.signIn.email({
      email,
      password: String(form.get("password")),
    });
    if (!result.error) {
      window.location.assign(safePath(next));
      return;
    }

    setIsPending(false);
    if (result.error.code === "EMAIL_NOT_VERIFIED") {
      setUnverifiedEmail(email);
    } else if (result.error.status === 429) {
      setError("Too many tries. Wait a minute and try again.");
    } else if (result.error.status === 401) {
      setError("Email or password is incorrect.");
    } else {
      setError("Could not sign in. Please try again.");
    }
  };

  if (unverifiedEmail) return <CheckInbox email={unverifiedEmail} />;

  return (
    <>
      <AuthTitle
        title="Sign in to StudyBot"
        hint="Pick up where you left off."
      />
      <form onSubmit={signIn} className="flex flex-col gap-4">
        {error && <AuthError>{error}</AuthError>}
        <AuthField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
        />
        <AuthField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
        />
        <AuthSubmit isPending={isPending}>
          {isPending ? "Signing in…" : "Sign in"}
        </AuthSubmit>
      </form>
      <AuthSwitch
        question="New to StudyBot?"
        href="/sign-up"
        action="Create an account"
      />
    </>
  );
}
