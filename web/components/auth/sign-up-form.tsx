"use client";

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

export function SignUpForm() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const signUp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    setError(null);
    setIsPending(true);

    const result = await authClient.signUp.email({
      name: String(form.get("name")).trim(),
      email,
      password: String(form.get("password")),
      callbackURL: "/chat",
    });
    setIsPending(false);

    // The reply is the same for a taken email, so nobody can test addresses
    if (!result.error) setSentTo(email);
    else if (result.error.status === 429) {
      setError("Too many tries. Wait a minute and try again.");
    } else {
      setError(result.error.message ?? "Could not create your account.");
    }
  };

  if (sentTo) return <CheckInbox email={sentTo} />;

  return (
    <>
      <AuthTitle
        title="Create your account"
        hint="Free to start, with 150 credits every month."
      />
      <form onSubmit={signUp} className="flex flex-col gap-4">
        {error && <AuthError>{error}</AuthError>}
        <AuthField label="Name" name="name" autoComplete="name" />
        <AuthField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
        />
        <AuthField
          label="Password (8 or more characters)"
          name="password"
          type="password"
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
        />
        <AuthSubmit isPending={isPending}>
          {isPending ? "Creating account…" : "Create account"}
        </AuthSubmit>
      </form>
      <AuthSwitch
        question="Already have an account?"
        href="/sign-in"
        action="Sign in"
      />
    </>
  );
}
