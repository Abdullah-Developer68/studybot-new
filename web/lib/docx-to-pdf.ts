import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import axios from "axios";

const run = promisify(execFile);

// LibreOffice binary; set LIBREOFFICE_PATH when it isn't on PATH as "soffice"
function sofficeBin() {
  return process.env.LIBREOFFICE_PATH || "soffice";
}

type Target = "pdf" | "docx";

// Converts a file with LibreOffice: the converter service when there is one (Vercel, see
// converter/), otherwise the program on this machine.
// Returns null when there is no LibreOffice or the conversion fails, so callers can fall back.
export function sofficeConvert(
  bytes: Uint8Array,
  inputExt: string,
  target: Target,
): Promise<Buffer | null> {
  const service = process.env.CONVERTER_URL;
  return service
    ? convertRemotely(service, bytes, inputExt, target)
    : convertHere(bytes, inputExt, target);
}

async function convertRemotely(
  service: string,
  bytes: Uint8Array,
  inputExt: string,
  target: Target,
): Promise<Buffer | null> {
  try {
    const { data } = await axios.post<ArrayBuffer>(
      new URL("/convert", service).href,
      Buffer.from(bytes),
      {
        params: { from: inputExt, to: target },
        headers: { "Content-Type": "application/octet-stream" },
        responseType: "arraybuffer",
        timeout: 110_000,
      },
    );
    return data.byteLength > 0 ? Buffer.from(data) : null;
  } catch (err) {
    console.error(
      "[converter] conversion failed:",
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}

async function convertHere(
  bytes: Uint8Array,
  inputExt: string,
  target: Target,
): Promise<Buffer | null> {
  const dir = await mkdtemp(path.join(tmpdir(), "studybot-soffice-"));
  try {
    const input = path.join(dir, `document.${inputExt}`);
    await writeFile(input, bytes);
    // A profile per call lets conversions run in parallel without LibreOffice's lock
    const profile = pathToFileURL(path.join(dir, "profile")).href;
    await run(
      sofficeBin(),
      [
        `-env:UserInstallation=${profile}`,
        "--headless",
        "--norestore",
        "--convert-to",
        target === "docx" ? "docx:MS Word 2007 XML" : "pdf",
        "--outdir",
        dir,
        input,
      ],
      { timeout: 90_000 },
    );
    const out = await readFile(path.join(dir, `document.${target}`));
    return out.length > 0 ? out : null;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") console.error("[soffice] conversion failed:", err);
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Renders a DOCX to PDF, so the PDF matches the DOCX page for page
export function docxToPdf(docx: Uint8Array): Promise<Buffer | null> {
  return sofficeConvert(docx, "docx", "pdf");
}
