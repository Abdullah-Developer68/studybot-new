"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { Streamdown } from "streamdown";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { AssignmentDoc, DocBlock } from "@/types/assignment";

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

function renderDocBlock(block: DocBlock) {
  if (block.type === "title") {
    return (
      <h1 key={block.id} className="text-2xl font-bold">
        {block.text}
      </h1>
    );
  }
  if (block.type === "heading") {
    return (
      <h2 key={block.id} className="mt-2 text-lg font-semibold">
        {block.text}
      </h2>
    );
  }
  if (block.type === "bullet") {
    return (
      <div
        key={block.id}
        className="flex gap-2.5 pl-4 text-[15px] leading-[1.8]"
      >
        <span aria-hidden="true">•</span>
        <span>{block.text}</span>
      </div>
    );
  }
  if (block.type === "numbered") {
    return (
      <p key={block.id} className="pl-4 text-[15px] leading-[1.8]">
        {block.text}
      </p>
    );
  }
  if (block.type === "page_break") {
    return (
      <div
        key={block.id}
        className="my-4 flex items-center gap-3 font-sans text-xs text-muted-foreground"
      >
        <span className="h-px flex-1 border-t border-dashed border-border" />
        <span>Page break</span>
        <span className="h-px flex-1 border-t border-dashed border-border" />
      </div>
    );
  }
  if (block.type === "table" && Array.isArray(block.rows)) {
    return (
      <div key={block.id} className="my-2 overflow-x-auto font-sans">
        <table className="w-full border-collapse text-sm">
          <tbody>
            {block.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, cellIdx) =>
                  rowIdx === 0 ? (
                    <th
                      key={cellIdx}
                      className="border border-border bg-muted px-3 py-2 text-left font-semibold"
                    >
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={cellIdx}
                      className="border border-border px-3 py-2 align-top"
                    >
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.type === "image" && block.imageUrl) {
    return (
      <figure key={block.id} className="my-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={block.imageUrl}
          alt={block.imageAlt || block.text || "Figure"}
          className="mx-auto max-w-full rounded-lg"
        />
        {(block.imageAlt || block.text) && (
          <figcaption className="mt-1.5 font-sans text-xs text-muted-foreground">
            {block.imageAlt || block.text}
          </figcaption>
        )}
      </figure>
    );
  }
  return (
    <p key={block.id} className="text-[15px] leading-[1.8]">
      {block.text}
    </p>
  );
}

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
            <div className="rounded-xl border border-border bg-card px-8 py-10 font-serif shadow-xs">
              {data.doc?.metaLine && (
                <p className="mb-5 font-sans text-xs text-muted-foreground">
                  {data.doc.metaLine}
                </p>
              )}
              <div className="flex flex-col gap-4">
                {(data.doc?.blocks ?? []).length === 0 ? (
                  <p className="font-sans text-sm text-muted-foreground">
                    This assignment has no content yet.
                  </p>
                ) : (
                  (data.doc?.blocks ?? []).map(renderDocBlock)
                )}
              </div>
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
