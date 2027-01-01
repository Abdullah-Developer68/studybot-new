"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { AuthTitle } from "./auth-form";

// Shown after sign-up, and when someone signs in before confirming their email
export function CheckInbox({ email }: { email: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">(
    "idle",
  );

  const resend = async () => {
    setStatus("sending");
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: "/chat",
    });
    setStatus(error ? "failed" : "sent");
  };

  return (
    <>
      <AuthTitle
        title="Check your inbox"
        hint={`If ${email} can be used, we sent it a link. Open the link to finish.`}
      />
      <Button
        variant="outline"
        disabled={status === "sending" || status === "sent"}
        onClick={resend}
        className="h-10 w-full rounded-full text-sm"
      >
        {status === "sent" ? "Link sent" : "Send the link again"}
      </Button>
      {status === "failed" && (
        <p
          role="alert"
          className="mt-3 text-center text-[13px] text-destructive"
        >
          The link could not be sent. Wait a few minutes and try again.
        </p>
      )}
    </>
  );
}
