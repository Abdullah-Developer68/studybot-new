"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { Streamdown } from "streamdown";
import { StudyBotMark } from "@/components/global/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { AssignmentDoc } from "@/types/assignment";

type SharedPayload =
  | {
      kind: "chat";
      title: string;
      course: string | null;
      messages: Array<{ id: string; role: string; text: string }>;
    }
  | {
      kind: "assignment";
      title: string;
      course: string | null;
      doc: AssignmentDoc;
      aiScore: number | null;
    };

function ShareContent() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<SharedPayload>(`/share/${token}`)
      .then((res) => setData(res.data))
      .catch(() => setError("This shared link was not found or was revoked."));
  }, [token]);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-[820px] items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2">
            <StudyBotMark />
            <span className="text-sm font-semibold">StudyBot</span>
          </Link>
          <Button asChild size="sm" className="h-8 rounded-full px-4 text-xs">
            <Link href="/sign-up">Try StudyBot free</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[820px] px-5 py-10">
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
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold">{data.title}</h1>
              {data.course && <Badge variant="secondary">{data.course}</Badge>}
            </div>
            <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
              {data.messages.map((m) =>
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
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card px-8 py-10 font-serif shadow-xs">
            {data.doc.metaLine && (
              <p className="mb-5 font-sans text-xs text-muted-foreground">
                {data.doc.metaLine}
              </p>
            )}
            <div className="flex flex-col gap-4">
              {data.doc.blocks.map((b) =>
                b.type === "title" ? (
                  <h1 key={b.id} className="text-2xl font-bold">
                    {b.text}
                  </h1>
                ) : b.type === "heading" ? (
                  <h2 key={b.id} className="mt-2 text-lg font-semibold">
                    {b.text}
                  </h2>
                ) : (
                  <p key={b.id} className="text-[15px] leading-[1.8]">
                    {b.text}
                  </p>
                ),
              )}
            </div>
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
