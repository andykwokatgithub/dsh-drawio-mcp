// arrange_diagram: lay out one page of a saved document with the editor's own
// layout engine.
//
// The CLI's --layout is the same "Arrange" machinery the editor uses, which is
// what makes it worth reaching for over re-placing cells here: presets such as
// verticalFlow or radialTree, and the Layout dialog's JSON for anything more
// specific. It is also CLI-bound, so it only exists when Desktop is installed.
//
// One page per call is deliberate. --layout only reaches the first page of a
// multi-page export, so this module extracts the page the caller named, lays
// out a one-page copy, and swaps that page back. Other pages are untouched,
// their names and compression preserved by writePageXml.
//
// Reversibility follows save_diagram: a backup before the swap, a cell-level
// diff afterwards, and no write at all when the layout produces the shape the
// page already has.

import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { layoutModel, lookupPage, normalizeLayout } from "./cli-xml.mjs";
import { backup, diffModels, writeAtomic } from "./save-diagram.mjs";
import { assertPagePath, writePageXml } from "./node_modules/@drawio/mcp/src/pages.js";

/**
 * @param {object} options
 * @param {string} options.filePath - .drawio or .xml
 * @param {string|string[]} options.layout - a preset, or Layout-dialog JSON
 * @param {string|number} [options.page] - page index/name/id; default first
 * @param {boolean} [options.normalize] - repair before layout (default true)
 * @returns {Promise<object>} a summary the caller turns into result text
 */
export async function arrangeDiagram({ filePath: rawPath, layout, page, normalize = true })
{
  if (typeof rawPath !== "string" || rawPath.trim() === "")
  {
    throw new Error("path is required");
  }

  assertPagePath(rawPath);

  const filePath = resolve(rawPath);

  if (!existsSync(filePath))
  {
    throw new Error("file not found: " + rawPath);
  }

  const requested = normalizeLayout(layout);

  if (requested === null)
  {
    throw new Error("layout is required — pass a preset (verticalFlow, horizontalFlow, verticalTree, horizontalTree, radialTree, organic) or Layout-dialog JSON");
  }

  const target = lookupPage(readFileSync(filePath, "utf8"), page);
  const arranged = await layoutModel(target.model, { layout: requested, normalize: normalize === true });
  const diff = diffModels(target.model, arranged);

  // Canonical cell comparison, not raw XML: the CLI reorders attributes and
  // re-indents geometry, and neither is a reason to rewrite the file.
  if (diff.added === 0 && diff.removed === 0 && diff.changed === 0)
  {
    return {
      path: rawPath,
      pageIndex: target.index,
      pageName: target.name,
      pages: target.count,
      changed: false,
      layout: requested,
      normalize: normalize === true,
      bytes: statSync(filePath).size,
      backup: null,
      diff: null,
    };
  }

  const backupPath = backup(filePath);

  if (target.bare)
  {
    // A bare <mxGraphModel> file has no page wrapper to swap; the model is the
    // document.
    writeAtomic(filePath, arranged);
  }
  else
  {
    writePageXml(filePath, target.index, arranged);
  }

  return {
    path: rawPath,
    pageIndex: target.index,
    pageName: target.name,
    pages: target.count,
    changed: true,
    layout: requested,
    normalize: normalize === true,
    bytes: statSync(filePath).size,
    backup: backupPath,
    diff: diff,
  };
}
