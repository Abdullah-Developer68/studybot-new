import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

export async function sendVerificationEmail(to: string, url: string) {
  if (!resend || !env.EMAIL_FROM) {
    // On a laptop the link goes to the terminal, so sign-up works without Resend
    if (process.env.NODE_ENV === "production") {
      console.error("[email] Resend is not set up, verification not sent");
    } else {
      console.log(`[email] Verification link: ${url}`);
    }
    return;
  }

  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject: "Confirm your StudyBot email",
    text: `Confirm your email to start using StudyBot:\n\n${url}\n\nIf you did not sign up, ignore this email.`,
  });
  if (error) console.error("[email] Verification not sent:", error.message);
}
