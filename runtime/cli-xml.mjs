// Shared CLI helpers for the file-level tools: convert, and arrange one page.
//
// Two facts about draw.io's `-x -f xml` shaped this module:
//
//   - It writes EVERY page of an mxfile, but `--layout` and `--normalize` only
//     touch the FIRST page. A multi-page arrange therefore runs the layout on a
//     one-page copy and swaps the result back per page, instead of trusting the
//     flag to reach every page.
//   - Every run starts an Electron, so a page costs one process. The callers
//     arrange the page that was asked for (or finish the remaining pages after
//     a conversion), never a page nobody requested.
//
// Everything here is CLI-bound: without Desktop, the capability checks report
// what is missing and the caller surfaces that as an error.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drawioSupports, runDrawio } from "./normalize-via-cli.mjs";
import { decompressDiagram, findPage, parseDiagrams, writePageXml } from "./node_modules/@drawio/mcp/src/pages.js";

/** The layout presets the desktop CLI names, plus the Layout dialog's JSON. */
export const LAYOUTS = [
  "verticalFlow",
  "horizontalFlow",
  "verticalTree",
  "horizontalTree",
  "radialTree",
  "organic",
];

const LAYOUT_SET = new Set(LAYOUTS);

/**
 * A layout argument the CLI accepts: one of its presets, or a JSON array as the
 * Layout dialog writes it (e.g. [{"layout":"elkLayered","config":{...}}]).
 *
 * @param {string|string[]|null|undefined} value
 * @returns {string|null} null when no layout was requested
 */
export function normalizeLayout(value)
{
  if (value === undefined || value === null)
  {
    return null;
  }

  if (Array.isArray(value))
  {
    const json = JSON.stringify(value);

    if (value.length === 0)
    {
      throw new Error("layout JSON must be a non-empty array");
    }

    return json;
  }

  const text = String(value).trim();

  if (text === "")
  {
    return null;
  }

  if (LAYOUT_SET.has(text))
  {
    return text;
  }

  if (text.startsWith("["))
  {
    let parsed;

    try
    {
      parsed = JSON.parse(text);
    }
    catch (error)
    {
      throw new Error("layout JSON is not valid JSON: " + (error instanceof Error ? error.message : String(error)));
    }

    if (!Array.isArray(parsed) || parsed.length === 0)
    {
      throw new Error("layout JSON must be a non-empty array as used by the Layout dialog");
    }

    return text;
  }

  throw new Error("layout must be one of " + LAYOUTS.join(", ") +
    ", or a Layout-dialog JSON array");
}

/** Fail before starting Electron when this CLI's help does not list --layout. */
export async function assertLayoutSupport(layout)
{
  if (layout === null || layout === undefined)
  {
    return;
  }

  const supported = await drawioSupports("--layout").catch(function() { return null; });

  if (supported === false)
  {
    throw new Error("layout is not supported by this draw.io CLI (--layout is not in its --help); upgrade draw.io Desktop");
  }
}

/** Fail before starting Electron when this CLI's help does not list --normalize. */
export async function assertNormalizeSupport(normalize)
{
  if (normalize !== true)
  {
    return;
  }

  const supported = await drawioSupports("--normalize").catch(function() { return null; });

  if (supported === false)
  {
    throw new Error("normalize is not supported by this draw.io CLI (--normalize is not in its --help); upgrade draw.io Desktop");
  }
}

/**
 * Converts any source the CLI opens (.drawio, .xml, .vsdx, .mmd, .mermaid,
 * .csv) to draw.io XML, writing every page. `layout` and `normalize` reach the
 * first page only; the caller finishes the rest with layoutModel().
 *
 * @param {string} sourcePath - absolute path
 * @param {{layout?: string|null, normalize?: boolean}} [options]
 * @returns {Promise<string>} the CLI's mxfile output, uncompressed
 */
export async function convertToXml(sourcePath, options = {})
{
  const layout = options.layout ?? null;
  const normalize = options.normalize === true;

  await assertLayoutSupport(layout);
  await assertNormalizeSupport(normalize);

  const dir = mkdtempSync(join(tmpdir(), "dsh-drawio-convert-"));
  const output = join(dir, "converted.drawio");

  try
  {
    const args = ["-x", "-f", "xml", "-u"];

    if (normalize)
    {
      args.push("--normalize");
    }

    if (layout !== null)
    {
      args.push("--layout", layout);
    }

    args.push("-o", output, sourcePath);
    await runDrawio(args);

    const text = readFileSync(output, "utf8");

    if (!/<(?:mxfile|mxGraphModel)\b/.test(text))
    {
      throw new Error("the draw.io CLI produced no diagram XML");
    }

    return text;
  }
  finally
  {
    cleanup(dir);
  }
}

/**
 * Arranges one mxGraphModel with the CLI's own layout engine. The model is
 * wrapped as a one-page mxfile, laid out, and read back, which is what makes a
 * layout reach a page that is not the first one in its document.
 *
 * @param {string} modelXml - the page's <mxGraphModel>
 * @param {{layout?: string|null, normalize?: boolean}} [options]
 * @returns {Promise<string>} the arranged <mxGraphModel>
 */
export async function layoutModel(modelXml, options = {})
{
  const layout = options.layout ?? null;
  const normalize = options.normalize === true;

  await assertLayoutSupport(layout);
  await assertNormalizeSupport(normalize);

  const dir = mkdtempSync(join(tmpdir(), "dsh-drawio-layout-"));
  const input = join(dir, "in.drawio");
  const output = join(dir, "out.drawio");

  try
  {
    writeFileSync(input, mxfileOf(modelXml), "utf8");

    const args = ["-x", "-f", "xml", "-u"];

    if (normalize)
    {
      args.push("--normalize");
    }

    if (layout !== null)
    {
      args.push("--layout", layout);
    }

    args.push("-o", output, input);
    await runDrawio(args);

    const model = extractModel(readFileSync(output, "utf8"));

    if (model === null)
    {
      throw new Error("the draw.io layout produced no <mxGraphModel>");
    }

    return model;
  }
  finally
  {
    cleanup(dir);
  }
}

/**
 * The diagram page a caller names, or the first one. A bare `<mxGraphModel>`
 * (a file the editor also accepts) counts as one page, with no name.
 *
 * @param {string} text - the whole file
 * @param {string|number|undefined} pageRef - index, name or id, as get_page takes
 * @returns {{index: number, name: string|null, model: string, count: number, bare: boolean}}
 */
export function lookupPage(text, pageRef)
{
  const diagrams = parseDiagrams(text);

  if (diagrams.length === 0)
  {
    const trimmed = text.trim();

    if (trimmed.startsWith("<mxGraphModel"))
    {
      return { index: 0, name: null, model: trimmed, count: 1, bare: true };
    }

    throw new Error("the file holds no <diagram> or <mxGraphModel> page");
  }

  const page = pageRef === undefined || pageRef === null || pageRef === ""
    ? diagrams[0]
    : findPage(diagrams, pageRef);

  return {
    index: page.index,
    name: page.attrs.name ?? null,
    model: decompressDiagram(page.body).trim(),
    count: diagrams.length,
    bare: false,
  };
}

/**
 * Replaces several page bodies in one in-memory xmlfile. writePageXml is the
 * same atomic, compression-preserving writer set_page uses, so the page list,
 * their names and their ids stay untouched.
 *
 * @param {string} text
 * @param {{index: number, model: string}[]} updates
 * @returns {string}
 */
export function replacePageModels(text, updates)
{
  const dir = mkdtempSync(join(tmpdir(), "dsh-drawio-pages-"));
  const file = join(dir, "doc.drawio");

  try
  {
    writeFileSync(file, text, "utf8");

    for (const update of updates)
    {
      writePageXml(file, update.index, update.model);
    }

    return readFileSync(file, "utf8");
  }
  finally
  {
    cleanup(dir);
  }
}

/** Windows can hold a just-written file for a moment; a temp dir is not worth
 *  turning a successful conversion into a failure. */
function cleanup(dir)
{
  try
  {
    rmSync(dir, { recursive: true, force: true });
  }
  catch (error)
  {
    // Left behind for the OS to reap.
  }
}

/** A one-page mxfile around a model, for the CLI to open. */
export function mxfileOf(modelXml, name = "Page-1")
{
  const id = "page-" + Date.now().toString(36);
  const escaped = String(name).replace(/[&<>"]/g, function(character)
  {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[character];
  });

  return "<mxfile host=\"dsh-drawio\" agent=\"dsh-drawio\"><diagram id=\"" + id +
    "\" name=\"" + escaped + "\">" + modelXml + "</diagram></mxfile>";
}

/** The first mxGraphModel in a CLI output, inline or inside a compressed page. */
export function extractModel(text)
{
  const inline = /<mxGraphModel\b[\s\S]*?<\/mxGraphModel>/.exec(text);

  if (inline)
  {
    return inline[0];
  }

  const diagrams = parseDiagrams(text);

  if (diagrams.length === 0)
  {
    return null;
  }

  const model = decompressDiagram(diagrams[0].body).trim();

  return model.startsWith("<mxGraphModel") ? model : null;
}
