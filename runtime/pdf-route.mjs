// The HTTP end of the PDF button.
//
// The Client cannot run the draw.io CLI — it is a browser page — so the
// preview posts what it is showing here and gets the PDF back. One exact
// route, two methods:
//
//   GET  /drawio/pdf   { available: boolean }  — is the CLI installed?
//   POST /drawio/pdf   { kind, text, name }  →  application/pdf
//
// `kind` is `document` (a draw.io file, all pages) or `mermaid` (the source,
// which the CLI imports the same way). The older `xml` field still answers.
//
// The route keeps the Web server's default authorization (a live Peer), so
// only a page that is already talking to this Harness can ask for an export,
// and a request from any other site is refused before it reaches the CLI.

import { pdfAvailable, pdfOfSource, pdfQueued } from "./pdf-export.mjs";

export const PDF_ROUTE = "/drawio/pdf";

const MAX_BODY_BYTES = 24 * 1024 * 1024;
const MAX_NAME_LENGTH = 120;

/**
 * Register the route and return its disposer.
 *
 * @param {{ register: (route: object) => () => void }} webServer
 */
export function registerPdfRoute(webServer)
{
  return webServer.register({
    kind: "exact",
    path: PDF_ROUTE,
    handler: handlePdfRoute,
  });
}

/**
 * Answer one request. Exported so a test can drive it without a Harness.
 *
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 */
export async function handlePdfRoute(req, res)
{
  const method = req.method ?? "GET";

  if (method === "GET" || method === "HEAD")
  {
    sendJson(res, 200, { available: pdfAvailable() }, method === "HEAD");

    return;
  }

  if (method !== "POST")
  {
    res.writeHead(405, { allow: "GET, HEAD, POST", "cache-control": "no-store" });
    res.end();

    return;
  }

  let body;

  try
  {
    body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString("utf8"));
  }
  catch (error)
  {
    const tooLarge = error instanceof Error && error.message === "too-large";

    sendJson(res, tooLarge ? 413 : 400, { error: tooLarge ? "too-large" : "invalid-body" });

    return;
  }

  if (body === null || typeof body !== "object")
  {
    sendJson(res, 400, { error: "invalid-body" });

    return;
  }

  // `xml` is the older shape; the Client now names the kind, because a Mermaid
  // preview has source text rather than a document and the CLI imports each
  // from a different file suffix.
  const kind = body.kind === "mermaid" ? "mermaid" : "document";
  const text = kind === "mermaid" ? body.text : (body.text ?? body.xml);

  // Checked before the CLI is asked: a payload that is not a document is the
  // caller's mistake, not an export that failed.
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES ||
    (kind === "document" && !/^\s*<(?:mxfile|mxGraphModel)\b/.test(text)))
  {
    sendJson(res, 400, { error: "invalid-xml" });

    return;
  }

  if (!pdfAvailable())
  {
    sendJson(res, 503, { error: "drawio-unavailable" });

    return;
  }

  if (pdfQueued() >= 4)
  {
    sendJson(res, 429, { error: "busy" });

    return;
  }

  try
  {
    const pdf = await pdfOfSource({ kind, text });
    const name = fileNameOf(body.name);

    res.writeHead(200, {
      "content-type": "application/pdf",
      "content-length": pdf.length,
      "content-disposition": disposition(name),
      "cache-control": "no-store",
    });
    res.end(pdf);
  }
  catch (error)
  {
    const text = error instanceof Error ? error.message : String(error);
    const busy = text === "busy";

    sendJson(res, busy ? 429 : 500, { error: busy ? "busy" : "failed", message: text });
  }
}

function readBody(req, limit)
{
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      req.destroy();
      reject(error);
    };

    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        fail(new Error("too-large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on("error", fail);
    req.on("aborted", () => fail(new Error("aborted")));
  });
}

/**
 * A `.pdf` file name built from whatever the diagram is called. Only the
 * characters a file system cannot take, and the quote the header needs, are
 * dropped: the name is the user's.
 */
function fileNameOf(raw)
{
  const text = typeof raw === "string" ? raw : "";
  const trimmed = text
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH);

  return (trimmed === "" ? "diagram" : trimmed) + ".pdf";
}

/** RFC 6266: an ASCII fallback plus the real UTF-8 name, for a Chinese title. */
function disposition(name)
{
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");

  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

function sendJson(res, status, body, headOnly = false)
{
  const payload = Buffer.from(JSON.stringify(body), "utf8");

  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": payload.length,
    "cache-control": "no-store",
  });
  res.end(headOnly ? undefined : payload);
}
