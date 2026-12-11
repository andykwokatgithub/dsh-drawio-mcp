// convert_diagram: turn a file draw.io can open into a .drawio document.
//
// The desktop CLI is the only supported path for .vsdx, .mmd/.mermaid and .csv,
// and `-x -f xml` writes every page of the source. Layout and normalization are
// the two refinements worth offering on the way through: both only reach the
// FIRST page of a multi-page export, so the remaining pages are laid out one by
// one here.
//
// Writing follows save_diagram's conservatism: an existing target is refused
// unless overwrite=true, a replaced target is backed up first, and the write is
// atomic. A .drawio source converted onto itself is refused; that is arrange's
// job, not a copy that could silently drop pages.

import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import {
  convertToXml,
  layoutModel,
  lookupPage,
  normalizeLayout,
  replacePageModels,
} from "./cli-xml.mjs";
import { backup, writeAtomic } from "./save-diagram.mjs";
import { parseDiagrams } from "./node_modules/@drawio/mcp/src/pages.js";

const SOURCE_EXTENSIONS = new Set([".drawio", ".xml", ".vsdx", ".mmd", ".mermaid", ".csv"]);
const TARGET_EXTENSIONS = new Set([".drawio", ".xml"]);

/**
 * @param {object} options
 * @param {string} options.sourcePath - .drawio, .xml, .vsdx, .mmd, .mermaid or .csv
 * @param {string} [options.outPath] - target .drawio/.xml; required for a .drawio source
 * @param {boolean} [options.overwrite] - replace an existing target (backed up first)
 * @param {string|string[]} [options.layout] - a preset, or Layout-dialog JSON
 * @param {boolean} [options.normalize] - repair before writing
 * @returns {Promise<object>} a summary the caller turns into result text
 */
export async function convertDiagram({ sourcePath: rawSource, outPath: rawOut, overwrite = false, layout, normalize = false })
{
  if (typeof rawSource !== "string" || rawSource.trim() === "")
  {
    throw new Error("source is required");
  }

  const source = resolve(rawSource);

  if (!existsSync(source))
  {
    throw new Error("file not found: " + rawSource);
  }

  if (!statSync(source).isFile())
  {
    throw new Error("source must be a file, not a directory: " + rawSource);
  }

  const extension = extname(source).toLowerCase();

  if (!SOURCE_EXTENSIONS.has(extension))
  {
    throw new Error("unsupported source type " + extension + " — draw.io opens " +
      [...SOURCE_EXTENSIONS].join(", "));
  }

  const out = rawOut !== undefined && rawOut !== null && String(rawOut).trim() !== ""
    ? resolve(String(rawOut))
    : defaultOut(source, extension);

  if (out.toLowerCase() === source.toLowerCase())
  {
    throw new Error("out is the source file; use arrange_diagram to change a .drawio in place");
  }

  assertTargetPath(out);

  if (existsSync(out) && overwrite !== true)
  {
    throw new Error("file already exists: " + out + "\nPass overwrite=true to replace it (it is backed up first).");
  }

  const requestedLayout = normalizeLayout(layout);
  const wantsRefine = requestedLayout !== null || normalize === true;

  let xml = await convertToXml(source, { layout: requestedLayout, normalize: normalize === true });
  const total = parseDiagrams(xml).length;

  if (wantsRefine && total > 1)
  {
    // The CLI applied the flags to the first page. Finish the pages after it,
    // one Electron start each, so the whole document is arranged the same way.
    const updates = [];

    for (let index = 1; index < total; index++)
    {
      const page = lookupPage(xml, String(index));
      const model = await layoutModel(page.model, {
        layout: requestedLayout,
        normalize: normalize === true,
      });

      updates.push({ index, model });
    }

    xml = replacePageModels(xml, updates);
  }

  const backupPath = existsSync(out) ? backup(out) : null;

  mkdirSync(dirname(out), { recursive: true });
  writeAtomic(out, xml);

  return {
    source: rawSource,
    path: out,
    bytes: statSync(out).size,
    pages: parseDiagrams(xml).length || 1,
    layout: requestedLayout,
    normalize: normalize === true,
    backup: backupPath,
  };
}

/** A target path for a source that is not already draw.io XML. */
function defaultOut(source, extension)
{
  if (extension === ".drawio" || extension === ".xml")
  {
    throw new Error("out is required when the source is already draw.io XML — use arrange_diagram to change it in place");
  }

  return source.slice(0, -extension.length) + ".drawio";
}

function assertTargetPath(filePath)
{
  const extension = extname(filePath).toLowerCase();

  if (!TARGET_EXTENSIONS.has(extension))
  {
    throw new Error("out must end in .drawio or .xml: " + filePath);
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory())
  {
    throw new Error("out is a directory, not a file: " + filePath);
  }
}
