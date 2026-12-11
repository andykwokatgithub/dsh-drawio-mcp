// One diagram → one PDF, through the draw.io desktop CLI.
//
// A browser cannot write a PDF file. It can print one, and that is what the
// preview used to do: a dialog the user had to answer. draw.io Desktop can
// write the file itself, and it is the same renderer the editor uses, so the
// PDF the toolbar hands out is the one the editor would export — vector paths,
// CJK glyphs outlined from the same fonts, nothing rasterised.
//
// `--crop` is the flag that decides whether this is usable. Without it the
// page is A4 and a wide diagram is scaled onto it (or tiled across pages);
// with it the page is the diagram's own size, which is what "export the thing
// I am looking at" means.
//
// The CLI is optional. `pdfAvailable()` answers whether it is installed, and
// the client keeps its print dialog for the case where it is not.
//
// Environment:
//   DRAWIO_CLI              explicit path to the draw.io executable
//   DRAWIO_PDF_TIMEOUT_MS   export timeout (default 60000)

import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findDrawioCli, runDrawio } from "./normalize-via-cli.mjs";
import { padPdfPage } from "./pdf-margin.mjs";

const TIMEOUT_MS = Number(process.env.DRAWIO_PDF_TIMEOUT_MS) > 0
  ? Number(process.env.DRAWIO_PDF_TIMEOUT_MS)
  : 60000;

// `--crop` leaves the drawing against all four edges. The CLI's own `-b` is
// ignored by that combination (measured: the page box does not move), so the
// margin is added to the finished file instead. 28 pt is a hair under 10 mm —
// the smallest margin that still reads as one on paper.
const MARGIN_PT = 28;

// A page of a draw.io document is XML; 24 MiB is far past any real file and
// still bounds what one request can make the CLI open.
const MAX_XML_BYTES = 24 * 1024 * 1024;

/** Whether the desktop CLI is installed, and therefore whether a PDF is ours to make. */
export function pdfAvailable()
{
  return findDrawioCli() !== null;
}

// The CLI is Electron. Two exports at once fight over the same private profile
// and each takes seconds, so requests queue instead of piling up.
const MAX_QUEUED = 4;
let tail = Promise.resolve();
let queued = 0;

/** How many exports are waiting or running; the route uses it to refuse a pile-up. */
export function pdfQueued()
{
  return queued;
}

/**
 * The PDF bytes for one page, or a rejection explaining why there are none.
 *
 * @param {{ kind?: "document"|"mermaid", text: string }} source - a draw.io
 *   document, or the Mermaid source the CLI imports the same way
 * @returns {Promise<Buffer>}
 */
export function pdfOfSource(source)
{
  const kind = source !== null && typeof source === "object" && source.kind === "mermaid" ? "mermaid" : "document";
  const text = source !== null && typeof source === "object" ? source.text : undefined;

  if (typeof text !== "string" || text.trim() === "")
  {
    return Promise.reject(new Error("the diagram is empty"));
  }

  if (Buffer.byteLength(text, "utf8") > MAX_XML_BYTES)
  {
    return Promise.reject(new Error("the diagram is too large to export"));
  }

  if (kind === "document" && !/^\s*<(?:mxfile|mxGraphModel)\b/.test(text))
  {
    return Promise.reject(new Error("the request does not carry a draw.io document"));
  }

  return enqueue(() => convert({ kind, text }));
}

function enqueue(job)
{
  if (queued >= MAX_QUEUED)
  {
    return Promise.reject(new Error("busy"));
  }

  queued += 1;

  const run = tail.then(job).finally(() => { queued -= 1; });

  // The queue's own chain never rejects: one failed export must not cancel the
  // next one waiting behind it.
  tail = run.then(() => {}, () => {});

  return run;
}

async function convert({ kind, text })
{
  const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const dir = join(tmpdir(), "dsh-drawio-mcp-pdf");
  // The CLI imports Mermaid from the file's extension alone, so the suffix is
  // what selects the path through it.
  const input = join(dir, `page-${stamp}${kind === "mermaid" ? ".mmd" : ".drawio"}`);
  const output = join(dir, `page-${stamp}.pdf`);

  try
  {
    mkdirSync(dir, { recursive: true });
    writeFileSync(input, text, "utf8");
  }
  catch (error)
  {
    cleanup(input, output);

    throw new Error("the export could not be staged: " + message(error));
  }

  try
  {
    // -e keeps the diagram inside the PDF, so the file can be reopened in
    // draw.io and edited instead of being a picture of one. -a exports every
    // page: a multi-page document is one file, and a PDF of it missing pages is
    // not that file. A single-page document is unaffected.
    await runDrawio(["-x", "-f", "pdf", "-e", "--crop", "-a", "-o", output, input], TIMEOUT_MS);

    return padPdfPage(readFileSync(output), MARGIN_PT);
  }
  catch (error)
  {
    throw new Error("draw.io could not export this diagram: " + message(error));
  }
  finally
  {
    cleanup(input, output);
  }
}

function message(error)
{
  return error instanceof Error ? error.message : String(error);
}

function cleanup()
{
  for (const file of arguments)
  {
    try { unlinkSync(file); } catch (error) { /* already gone */ }
  }
}
