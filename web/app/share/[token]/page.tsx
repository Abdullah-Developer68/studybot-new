"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { Streamdown } from "streamdown";
import { SharedDocument } from "@/components/assignments/shared-document";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { SharedAssignment } from "@/types/assignment";

type SharedPayload =
  | {
      kind: "chat";
      title: string;
      course: string | null;
      messages: Array<{ id: string; role: string; text: string }>;
    }
  | SharedAssignment;

function ShareContent() {
  const params = useParams<{ token: string | string[] }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const [result, setResult] = useState<{
    token: string;
    data: SharedPayload | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .get<SharedPayload>(`/share/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setResult({ token, data: res.data, error: null });
      })
      .catch(() => {
        if (!active) return;
        setResult({
          token,
          data: null,
          error: "This shared link was not found or was revoked.",
        });
      });
    return () => {
      active = false;
    };
  }, [token]);

  const current = result && result.token === token ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-[820px] items-center justify-between gap-2 px-5">
          <Link href="/" className="flex items-center gap-2">
            <StudyBotMark />
            <span className="text-sm font-semibold">StudyBot</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            <Button asChild size="sm" className="h-8 rounded-full px-4 text-xs">
              <Link href="/sign-up">Try StudyBot free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[840px] px-3 py-10 sm:px-5">
        {error ? (
          <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {error}
          </p>
        ) : !data ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Loading shared content…
          </div>
        ) : data.kind === "chat" ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{data.title}</h1>
              {data.course && <Badge variant="secondary">{data.course}</Badge>}
            </div>
            <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
              {data.messages.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No messages in this conversation yet.
                </p>
              ) : (
                data.messages.map((m) =>
                  m.role === "user" ? (
                    <div
                      key={m.id}
                      className="self-end rounded-2xl bg-muted px-4 py-2.5 text-sm"
                    >
                      {m.text}
                    </div>
                  ) : (
                    <div key={m.id} className="text-sm leading-relaxed">
                      <Streamdown>{m.text}</Streamdown>
                    </div>
                  ),
                )
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{data.title}</h1>
              {data.course && <Badge variant="secondary">{data.course}</Badge>}
              {data.aiScore !== null && (
                <Badge variant="outline" className="font-mono text-xs">
                  {data.aiScore}% AI
                </Badge>
              )}
            </div>
            <SharedDocument assignment={data} />
          </div>
        )}
      </main>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <ShareContent />
    </Suspense>
  );
}
