// POST /convert?from=docx&to=pdf with the file as the body, answers with the new file.
// Only the web app can reach it: vercel.json gives this service no public route.
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { cp, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const FILTERS = { pdf: "pdf", docx: "docx:MS Word 2007 XML" };
const READY_PROFILE = path.join(import.meta.dirname, "profile");

// LibreOffice needs a lot of memory, so only two run at once
const MAX_RUNNING = 2;
let running = 0;
const waiting = [];

async function takeTurn() {
  if (running < MAX_RUNNING) running += 1;
  else await new Promise((resolve) => waiting.push(resolve));
}

// Hands the turn to the next request, or frees it
function endTurn() {
  const next = waiting.shift();
  if (next) next();
  else running -= 1;
}

async function convert(req, res, from, to) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);

  await takeTurn();
  const dir = await mkdtemp(path.join(tmpdir(), "convert-"));
  try {
    const input = path.join(dir, `document.${from}`);
    const profile = path.join(dir, "profile");
    await Promise.all([
      writeFile(input, Buffer.concat(chunks)),
      cp(READY_PROFILE, profile, { recursive: true }).catch(() => {}),
    ]);
    await run(
      "soffice",
      [
        `-env:UserInstallation=${pathToFileURL(profile).href}`,
        "--headless",
        "--norestore",
        "--convert-to",
        FILTERS[to],
        "--outdir",
        dir,
        input,
      ],
      {
        timeout: 90_000,
        // Users' files are opened here, so the project's keys are not passed on
        env: { PATH: process.env.PATH, HOME: dir, LANG: "C.UTF-8" },
      },
    );
    const output = path.join(dir, `document.${to}`);
    const { size } = await stat(output);
    if (size === 0) throw new Error("LibreOffice wrote an empty file");
    // Streamed, because Vercel limits the size of other answers
    res.writeHead(200, { "content-type": "application/octet-stream" });
    await pipeline(createReadStream(output), res);
  } finally {
    endTurn();
    await rm(dir, { recursive: true, force: true });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://converter");
  if (req.method === "GET") {
    res.end("ok");
    return;
  }
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (
    req.method !== "POST" ||
    url.pathname !== "/convert" ||
    !/^[a-z0-9]{1,8}$/.test(from) ||
    !Object.hasOwn(FILTERS, to)
  ) {
    res.writeHead(400).end();
    return;
  }
  try {
    await convert(req, res, from, to);
  } catch (err) {
    console.error("[converter] conversion failed:", err);
    if (res.headersSent) res.destroy();
    else res.writeHead(422).end();
  }
});

server.listen(Number(process.env.PORT) || 80);
process.on("SIGTERM", () => server.close());
