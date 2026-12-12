"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { Loader2Icon, SparklesIcon } from "lucide-react";
import { StudyBotMark } from "@/components/global/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";

function getSafeNextUrl(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/chat";
  return raw;
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = getSafeNextUrl(searchParams.get("next"));
  const expired = searchParams.get("expired") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (res.error) {
        setError(res.error.message || "Email or password is incorrect.");
        return;
      }
      router.push(nextUrl);
      router.refresh();
    } catch {
      setError("Could not sign in. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      await api.post("/auth/demo");
      router.push(nextUrl);
      router.refresh();
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.error?.message
        : undefined;
      setError(msg || "Demo sign-in failed. Please try signing up directly.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[400px] rounded-2xl border border-border bg-card p-7 shadow-xs">
        <div className="flex flex-col items-center text-center">
          <Link href="/" className="mb-3">
            <StudyBotMark
              className="size-10 rounded-xl"
              iconClassName="size-5"
            />
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">
            Sign in to StudyBot
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Your AI study workspace for chats, essays, and AI checks.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={demoLoading}
          onClick={handleDemo}
          className="mt-6 h-10 w-full gap-2 rounded-full border-input text-sm"
        >
          {demoLoading ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <SparklesIcon className="size-4" strokeWidth={1.75} />
          )}
          Continue with Demo Account (Sara Malik)
        </Button>

        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or sign in with email
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {expired && !error && (
            <p className="rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
              Your session expired. Please sign in again.
            </p>
          )}
          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
          <div>
            <Label htmlFor="email" className="text-xs text-muted-foreground">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sara@uni.edu"
              className="mt-1 h-10"
            />
          </div>
          <div>
            <Label htmlFor="password" className="text-xs text-muted-foreground">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-10"
            />
          </div>
          <Button
            type="submit"
            disabled={loading}
            className="mt-1 h-10 w-full rounded-full text-sm"
          >
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          New to StudyBot?{" "}
          <Link
            href="/sign-up"
            className="font-medium text-foreground underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <SignInForm />
    </Suspense>
  );
}
