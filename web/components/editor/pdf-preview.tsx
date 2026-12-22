"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

type Page = { number: number; width: number; height: number };
type OpenDocument = Awaited<
  ReturnType<(typeof import("pdfjs-dist"))["getDocument"]>["promise"]
>;

async function openPdf(data: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs.getDocument({ data }).promise;
}

function PreviewPage({ pdf, page }: { pdf: OpenDocument; page: Page }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let task: { promise: Promise<void>; cancel: () => void } | null = null;
    let active = true;
    // Pages are drawn when they come near the screen
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting || !active) return;
        observer.disconnect();
        const source = await pdf.getPage(page.number);
        if (!active) return;
        const scale =
          (canvas.clientWidth / page.width) * (window.devicePixelRatio || 1);
        const viewport = source.getViewport({
          scale: Math.min(4, Math.max(1, scale)),
        });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        task = source.render({ canvas, viewport });
        await task.promise.catch(() => {});
      },
      { rootMargin: "600px" },
    );
    observer.observe(canvas);
    return () => {
      active = false;
      observer.disconnect();
      task?.cancel();
    };
  }, [pdf, page]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`Page ${page.number}`}
      className="block w-full bg-white shadow-md ring-1 ring-black/10"
      style={{ aspectRatio: `${page.width} / ${page.height}` }}
    />
  );
}

// Shows the real exported PDF, page by page. With a body, the pages are made from that draft.
export function PdfPreview({ url, body }: { url: string; body?: object }) {
  const [opened, setOpened] = useState<{
    pdf: OpenDocument;
    pages: Page[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let pdf: OpenDocument | null = null;
    (async () => {
      try {
        const { data } = await api.request<ArrayBuffer>({
          url,
          method: body ? "POST" : "GET",
          data: body,
          responseType: "arraybuffer",
        });
        if (!active) return;
        pdf = await openPdf(data);
        const pages = await Promise.all(
          Array.from({ length: pdf.numPages }, async (_, i) => {
            const page = await pdf!.getPage(i + 1);
            const { width, height } = page.getViewport({ scale: 1 });
            return { number: i + 1, width, height };
          }),
        );
        if (active) setOpened({ pdf, pages });
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
      void pdf?.loadingTask.destroy();
    };
  }, [url, body, attempt]);

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center text-sm">
        <p>The preview could not be created.</p>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!opened) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Preparing the pages…
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-[794px] flex-col gap-5 pb-16">
      {opened.pages.map((page) => (
        <PreviewPage key={page.number} pdf={opened.pdf} page={page} />
      ))}
    </div>
  );
}
