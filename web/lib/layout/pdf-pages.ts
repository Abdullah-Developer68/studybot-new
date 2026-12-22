import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";

// Draws PDF pages to pixels and reads where their text stands.

export type PdfText = {
  text: string;
  x: number;
  width: number;
  // From the top of the page, in points
  baseline: number;
  size: number;
  // Colour of each character
  colors: string[];
};

export type Raster = {
  // Pixels per point
  scale: number;
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type OpenPdf = {
  pageCount: number;
  text: (page: number) => Promise<PdfText[]>;
  raster: (page: number, scale: number) => Promise<Raster>;
  png: (page: number, scale: number, box: PdfBox) => Promise<Buffer>;
  close: () => Promise<void>;
};

export type PdfBox = { x0: number; y0: number; x1: number; y1: number };

const assets = (name: string) =>
  `${path.join(process.cwd(), "node_modules", "pdfjs-dist", name)}/`;

export async function openPdf(bytes: Uint8Array): Promise<OpenPdf> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    // pdfjs takes ownership of the bytes it is given, and refuses Node's Buffer
    data: new Uint8Array(bytes),
    standardFontDataUrl: assets("standard_fonts"),
    cMapUrl: assets("cmaps"),
    cMapPacked: true,
    wasmUrl: assets("wasm"),
    iccUrl: assets("iccs"),
    verbosity: 0,
  });
  const pdf = await task.promise;

  const draw = async (page: number, scale: number) => {
    const p = await pdf.getPage(page);
    const viewport = p.getViewport({ scale });
    const canvas = createCanvas(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height),
    );
    await p.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
      background: "#ffffff",
    }).promise;
    p.cleanup();
    return canvas;
  };

  // Colours aren't part of the text content, so they are read from the drawing commands.
  // Both list the page's characters in the same order.
  const charColors = async (
    p: Awaited<ReturnType<typeof pdf.getPage>>,
  ): Promise<Array<{ ch: string; color: string }>> => {
    const { OPS } = pdfjs;
    const ops = await p.getOperatorList();
    const out: Array<{ ch: string; color: string }> = [];
    let color = "#000000";
    const saved: string[] = [];
    ops.fnArray.forEach((fn, i) => {
      const args = ops.argsArray[i] as unknown[] | null;
      if (fn === OPS.save) saved.push(color);
      else if (fn === OPS.restore) color = saved.pop() ?? color;
      else if (fn === OPS.setFillRGBColor) {
        const value = args?.[0];
        if (typeof value === "string") color = value.toLowerCase();
      } else if (fn === OPS.showText) {
        for (const glyph of (args?.[0] as unknown[]) ?? []) {
          const text = (glyph as { unicode?: string } | null)?.unicode;
          for (const ch of text ?? "") out.push({ ch, color });
        }
      }
    });
    return out;
  };

  return {
    pageCount: pdf.numPages,
    async text(page) {
      const p = await pdf.getPage(page);
      const viewport = p.getViewport({ scale: 1 });
      const content = await p.getTextContent();
      const colors = await charColors(p);
      let at = 0;
      const colorOf = (ch: string) => {
        for (let i = at; i < Math.min(colors.length, at + 40); i++) {
          if (colors[i].ch !== ch) continue;
          at = i + 1;
          return colors[i].color;
        }
        return colors[Math.max(0, at - 1)]?.color ?? "#000000";
      };
      const out: PdfText[] = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str) continue;
        const [, , c, d, x, y] = pdfjs.Util.transform(
          viewport.transform,
          item.transform,
        );
        out.push({
          text: item.str,
          x,
          width: item.width,
          baseline: y,
          size: Math.hypot(c, d),
          colors: Array.from({ length: item.str.length }, (_, k) =>
            item.str[k].trim() ? colorOf(item.str[k]) : "",
          ),
        });
      }
      return out;
    },
    async raster(page, scale) {
      const canvas = await draw(page, scale);
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      return {
        scale,
        width: canvas.width,
        height: canvas.height,
        data: data as unknown as Uint8ClampedArray,
      };
    },
    async png(page, scale, box) {
      const canvas = await draw(page, scale);
      const width = Math.max(1, Math.round((box.x1 - box.x0) * scale));
      const height = Math.max(1, Math.round((box.y1 - box.y0) * scale));
      const cut = createCanvas(width, height);
      cut
        .getContext("2d")
        .drawImage(
          canvas,
          Math.round(box.x0 * scale),
          Math.round(box.y0 * scale),
          width,
          height,
          0,
          0,
          width,
          height,
        );
      return cut.toBuffer("image/png");
    },
    async close() {
      await task.destroy();
    },
  };
}
