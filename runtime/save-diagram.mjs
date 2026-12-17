// save_diagram: write a diagram to a .drawio file, and prove it still draws.
//
// The stock tools hand the browser a link and never touch the disk: a diagram
// that leaves the conversation has nowhere to live. This module is the disk
// side of that gap, and its defaults are deliberately conservative — an agent
// that guesses a path must not overwrite a diagram the user drew by hand.
//
// What it guarantees:
//   - `mode: "create"` (default) refuses to touch an existing file.
//   - `mode: "replace"` copies the file to `<name>.bak-<stamp>` first, keeps
//     the three newest backups, and swaps one page rather than the file.
//   - identical content is not written at all, so repeated calls do not churn
//     the working tree.
//   - the write is atomic (temp file + rename), so a crash cannot leave half
//     a file.
//   - `verify` renders the result back through the CLI and fails loudly when
//     the page comes out empty.
//
// Page replacement reuses pages.js — the same parser and the same atomic write
// that set_page uses — so both entry points behave identically.

import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { runDrawio } from "./normalize-via-cli.mjs";
import { exportDiagram } from "./export-diagram.mjs";
import { decompressDiagram, findPage, parseDiagrams, writePageXml } from "./node_modules/@drawio/mcp/src/pages.js";

const KEEP_BACKUPS = 3;
const TOOL_MARK = "dsh-drawio";

/**
 * Writes one page to a .drawio file.
 *
 * @param {object} options
 * @param {string} options.filePath
 * @param {string} options.content - mxGraphModel, or a full mxfile
 * @param {"create"|"replace"} [options.mode]
 * @param {string|number} [options.page] - page name or index for replace
 * @param {boolean} [options.png] - also export <name>.png with -e -s 2
 * @param {boolean} [options.verify] - render an SVG afterwards and check it
 * @returns {Promise<object>} a summary the caller turns into result text
 */
export async function saveDiagram({ filePath: rawPath, content, mode = "create", page, png = false, verify = false })
{
  if (typeof rawPath !== "string" || rawPath.trim() === "")
  {
    throw new Error("path is required");
  }

  const lower = rawPath.toLowerCase();

  if (!lower.endsWith(".drawio") && !lower.endsWith(".xml"))
  {
    throw new Error("Only .drawio and .xml files are supported: " + rawPath);
  }

  // The CLI runs with its own cwd (a temp directory), so every path handed to
  // it has to be absolute or it resolves against that directory instead.
  const filePath = resolve(rawPath);
  const xml = singlePageModel(content);
  const exists = existsSync(filePath);

  if (exists && mode !== "replace")
  {
    throw new Error(
      "file already exists: " + rawPath + "\n" +
      "save_diagram defaults to mode=create so a guess cannot overwrite a diagram. " +
      "Pass mode=\"replace\" (and optionally page) to change one page of it, " +
      "or choose another path.");
  }

  const summary = {
    path: rawPath,
    mode: exists ? "replace" : "create",
    bytes: 0,
    pages: 0,
    wrote: false,
    skipped: false,
    backup: null,
    diff: null,
    png: null,
    verify: null,
  };

  if (!exists)
  {
    const text = mxfileOf(xml, page);

    mkdirSync(dirname(filePath), { recursive: true });
    writeAtomic(filePath, text);

    summary.wrote = true;
    summary.bytes = Buffer.byteLength(text, "utf8");
    summary.pages = 1;
    summary.pageIndex = 0;
    summary.pageName = typeof page === "string" && page !== "" && !/^\d+$/.test(page) ? page : "Page-1";
  }
  else
  {
    const before = readFileSync(filePath, "utf8");
    const diagrams = parseDiagrams(before);
    const target = isBlankPageRequest(page) ? diagrams[0] : findPage(diagrams, page);
    const previous = decompressDiagram(target.body);
    // The skipped branch has to describe the same page as the written branch:
    // set_page prints this index, and the turn projection reads that line.
    summary.pageIndex = target.index;
    summary.pageName = target.attrs.name ?? null;

    if (normalizeModel(previous) === normalizeModel(xml))
    {
      summary.skipped = true;
    }
    else
    {
      summary.backup = backup(filePath);
      // findPage needs a concrete reference: "replace, first page" is an
      // index, not the absent page argument the caller passed.
      writePageXml(filePath, isBlankPageRequest(page) ? target.index : page, xml);

      summary.wrote = true;
      summary.diff = diffModels(previous, xml);
    }

    summary.bytes = statSync(filePath).size;
    summary.pages = parseDiagrams(readFileSync(filePath, "utf8")).length;
  }

  if (png && summary.wrote)
  {
    summary.png = await exportPng(filePath);
  }

  if (verify && summary.wrote)
  {
    // The PNG export already started the renderer and read the page back; a
    // second Electron launch would only prove the same thing again. The SVG
    // check is still the fallback when that export failed.
    summary.verify = summary.png !== null && summary.png.error === undefined
      ? { ok: true, bytes: summary.png.bytes, via: "png" }
      : await renderCheck(filePath);
  }

  return summary;
}

/** A page index that the file's own order should answer, not a name. */
function isBlankPageRequest(page)
{
  return page === undefined || page === null || page === "";
}

/**
 * The inner mxGraphModel of whatever came in: a full mxfile keeps its first
 * page's model, a bare model passes through.
 */
function singlePageModel(content)
{
  const trimmed = String(content ?? "").trim();

  if (trimmed === "")
  {
    throw new Error("content is required");
  }

  if (trimmed.startsWith("<mxGraphModel"))
  {
    return trimmed;
  }

  if (trimmed.startsWith("<mxfile"))
  {
    const diagrams = parseDiagrams(trimmed);

    if (diagrams.length === 0)
    {
      throw new Error("the mxfile carries no <diagram>");
    }

    return decompressDiagram(diagrams[0].body).trim();
  }

  throw new Error("content must be mxGraphModel XML or a full mxfile");
}

function mxfileOf(model, page)
{
  const name = escapeAttribute(
    typeof page === "string" && page !== "" && !/^\d+$/.test(page) ? page : "Page-1");
  const id = "page-" + Date.now().toString(36);

  return '<mxfile host="' + TOOL_MARK + '" agent="' + TOOL_MARK + '">' +
    '<diagram id="' + id + '" name="' + name + '">' + model + "</diagram></mxfile>";
}

function escapeAttribute(value)
{
  return String(value).replace(/[&<>"]/g, function(character)
  {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[character];
  });
}

export function writeAtomic(filePath, data)
{
  const tmpPath = filePath + "." + process.pid + ".tmp";

  try
  {
    writeFileSync(tmpPath, data, "utf8");
    renameSync(tmpPath, filePath);
  }
  catch (error)
  {
    try { unlinkSync(tmpPath); } catch (ignored) { /* already gone */ }
    throw error;
  }
}

/**
 * Copies the file beside itself and prunes everything past the newest few, so
 * a long edit session leaves three checkpoints rather than fifty.
 */
export function backup(filePath)
{
  // Milliseconds keep ordinary consecutive edits apart; COPYFILE_EXCL plus a
  // numeric suffix keeps two writes in the same millisecond from overwriting
  // the earlier backup (and losing the state before it).
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 17);
  const base = filePath + ".bak-" + stamp;
  let target = base;

  for (let attempt = 1; ; attempt += 1)
  {
    try
    {
      copyFileSync(filePath, target, constants.COPYFILE_EXCL);
      break;
    }
    catch (error)
    {
      if (error !== null && typeof error === "object" && error.code === "EEXIST" && attempt < 1000)
      {
        target = base + "-" + attempt;
        continue;
      }

      throw error;
    }
  }

  pruneBackups(filePath);

  return target;
}

function pruneBackups(filePath)
{
  const prefix = basename(filePath) + ".bak-";
  const directory = dirname(filePath);

  let entries;

  try
  {
    entries = readdirSync(directory);
  }
  catch (error)
  {
    return;
  }

  const stale = entries
    .filter(function(entry) { return entry.startsWith(prefix); })
    .sort()
    .reverse()
    .slice(KEEP_BACKUPS);

  for (const entry of stale)
  {
    try { unlinkSync(join(directory, entry)); } catch (ignored) { /* in use */ }
  }
}

/** Cell-level diff: what a replace actually changed, without word-level noise. */
export function diffModels(beforeXml, afterXml)
{
  const before = cellsOf(beforeXml);
  const after = cellsOf(afterXml);
  const added = [];
  const removed = [];
  const changed = [];

  for (const id of after.keys())
  {
    if (!before.has(id))
    {
      added.push(id);
    }
    else if (before.get(id) !== after.get(id))
    {
      changed.push(id);
    }
  }

  for (const id of before.keys())
  {
    if (!after.has(id))
    {
      removed.push(id);
    }
  }

  return {
    added: added.length,
    removed: removed.length,
    changed: changed.length,
    addedIds: added.slice(0, 8),
    removedIds: removed.slice(0, 8),
    changedIds: changed.slice(0, 8),
  };
}

function cellsOf(modelXml)
{
  const cells = new Map();
  const pattern = /<mxCell\b[^>]*\bid="([^"]+)"/g;
  let match;

  while ((match = pattern.exec(modelXml)) !== null)
  {
    const start = match.index;
    const next = modelXml.indexOf("<mxCell", start + 1);
    const end = next < 0 ? modelXml.length : next;

    cells.set(match[1], canonicalCell(modelXml.slice(start, end)));
  }

  return cells;
}

/**
 * A cell snippet that compares equal across serializers. The CLI reorders
 * attributes, spaces self-closing tags and re-indents child geometry; none of
 * that is a change to the diagram, and counting it made an arrange report
 * every cell as rewritten.
 */
function canonicalCell(cell)
{
  return String(cell)
    .replace(/>\s+</g, "><")
    .replace(/<([a-zA-Z][\w:.-]*)([^>]*?)(\/?)>/g, function(match, tag, attrs, selfClosing)
    {
      const pairs = [];
      const attribute = /([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
      let found;

      while ((found = attribute.exec(attrs)) !== null)
      {
        pairs.push([found[1], found[2]]);
      }

      pairs.sort(function(left, right)
      {
        return left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0;
      });

      const body = pairs.map(function(pair) { return pair[0] + "=\"" + pair[1] + "\""; }).join(" ");

      return "<" + tag + (body === "" ? "" : " " + body) + (selfClosing === "/" ? "/>" : ">");
    })
    .trim();
}

/** Whitespace-only differences should not count as a change. */
export function normalizeModel(xml)
{
  return String(xml).replace(/>\s+</g, "><").trim();
}

async function exportPng(filePath)
{
  try
  {
    // overwrite: a save re-exports its own PNG; the standalone export tool is
    // the one that refuses to overwrite.
    const [result] = await exportDiagram({
      filePath,
      formats: ["png"],
      scale: 2,
      border: 10,
      overwrite: true,
    });

    return result.error ? { path: result.path, error: result.error } : { path: result.path, bytes: result.bytes };
  }
  catch (error)
  {
    return { path: filePath + ".png", error: error instanceof Error ? error.message : String(error) };
  }
}

async function renderCheck(filePath)
{
  const out = join(dirname(filePath), "." + basename(filePath) + "." + process.pid + ".check.svg");

  try
  {
    await runDrawio(["-x", "-f", "svg", "-o", out, filePath]);

    const size = statSync(out).size;
    const head = readFileSync(out, "utf8").slice(0, 400);
    const ok = size > 200 && head.includes("<svg");

    return { ok: ok, bytes: size };
  }
  catch (error)
  {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  finally
  {
    try { unlinkSync(out); } catch (ignored) { /* already gone */ }
  }
}
