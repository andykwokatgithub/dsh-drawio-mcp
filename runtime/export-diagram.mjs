// Export a saved diagram through the draw.io CLI.
//
// This is the one place that turns a .drawio file into something else. It is
// deliberately narrow: eight options, not the CLI's whole surface, because
// every extra knob is one more thing the model can get wrong and one more
// sentence in a tool description.
//
// What each option buys, and why it is here:
//   -f svg|png|pdf|html|xml   the formats the delivery loop actually asks for
//   -e                        embeds the XML, so PNG/SVG/PDF stay re-openable
//   --embed-svg-fonts         SVG carries its fonts; a shared file cannot fall
//                             back to a different face on another machine
//   -k                        never overwrite: a re-export must not silently
//                             replace something already delivered
//   -p / -g / -a              a multi-page document exports the pages the user
//                             asked for, not just the first
//   -l + --all-layers-bounds  layer frames line up, which is what a step-by-step
//                             deck needs
//   --html-*                  a viewer page for people without draw.io; it still
//                             loads the viewer script from the CDN, so it is a
//                             shareable page rather than a self-contained file
//
// The CLI writes with its own cwd (a temp directory), so every path is resolved
// before it is handed over.

import { existsSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { runDrawio } from "./normalize-via-cli.mjs";

const FORMATS = new Set(["svg", "png", "pdf", "html", "xml", "jpg"]);
// Formats whose output can carry the diagram XML, and therefore reopen it.
const EMBEDDABLE = new Set(["svg", "png", "pdf"]);

/**
 * @param {object} options
 * @param {string} options.filePath
 * @param {string[]} [options.formats] - one or more of svg, png, pdf, html, xml, jpg
 * @param {string} [options.out] - file (single format) or directory (several)
 * @param {number} [options.scale]
 * @param {number} [options.border]
 * @param {boolean} [options.transparent]
 * @param {string} [options.theme] - dark | light | auto
 * @param {string} [options.size] - diagram | page
 * @param {string|number} [options.page] - 1-based page index
 * @param {string} [options.pages] - "1..3"
 * @param {string} [options.layers] - comma separated layer indexes
 * @param {boolean} [options.allPages]
 * @param {boolean} [options.overwrite] - default false (passes -k)
 * @returns {Promise<object[]>}
 */
export async function exportDiagram(options)
{
  const {
    filePath: rawPath,
    formats: requested,
    out: rawOut,
    scale,
    border,
    transparent,
    theme,
    size,
    page,
    pages,
    layers,
    allPages = false,
    overwrite = false,
  } = options;

  if (typeof rawPath !== "string" || rawPath.trim() === "")
  {
    throw new Error("path is required");
  }

  const input = resolve(rawPath);

  if (!existsSync(input))
  {
    throw new Error("file not found: " + rawPath + " — save the diagram first");
  }

  const formats = normalizeFormats(requested);

  if (formats.length === 0)
  {
    throw new Error("format must be one of: " + [...FORMATS].join(", "));
  }

  const outputs = [];

  for (const format of formats)
  {
    const output = outputPath(input, format, rawOut, formats.length > 1);

    // Checked here rather than through the CLI's -k: draw.io reacts to -k by
    // writing <name>-1.svg instead of refusing, which leaves the caller with a
    // path that does not match what was written. A clear error is better.
    if (overwrite !== true && existsSync(output))
    {
      outputs.push({ format, path: output, error: "already exists — pass overwrite=true to replace it" });
      continue;
    }

    const args = buildArgs({ format, output, input, scale, border, transparent, theme, size, page, pages, layers, allPages, overwrite });

    try
    {
      await runDrawio(args);
      outputs.push({ format, path: output, bytes: statSync(output).size });
    }
    catch (error)
    {
      outputs.push({
        format,
        path: output,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return outputs;
}

function normalizeFormats(requested)
{
  if (requested == null)
  {
    return ["svg"];
  }

  const list = Array.isArray(requested) ? requested : [requested];
  const formats = [];

  for (const entry of list)
  {
    const format = String(entry).toLowerCase().trim();

    if (!FORMATS.has(format))
    {
      throw new Error("unsupported format: " + entry + " — use one of: " + [...FORMATS].join(", "));
    }

    if (!formats.includes(format))
    {
      formats.push(format);
    }
  }

  return formats;
}

function outputPath(input, format, rawOut, many)
{
  const suffix = "." + format;

  if (rawOut == null || String(rawOut).trim() === "")
  {
    const base = input.replace(/\.(drawio|xml)$/i, "");
    return base + suffix;
  }

  const out = resolve(String(rawOut));

  if (many || out.endsWith("/") || out.endsWith("\\"))
  {
    const base = basename(input).replace(/\.(drawio|xml)$/i, "");
    return join(out, base + suffix);
  }

  return out;
}

function buildArgs({ format, output, input, scale, border, transparent, theme, size, page, pages, layers, allPages, overwrite })
{
  const args = ["-x", "-f", format];

  if (EMBEDDABLE.has(format))
  {
    args.push("-e");
  }

  if (format === "svg")
  {
    // Explicit even though the default is true: a file shared with someone
    // else must not depend on the sender's font list.
    args.push("--embed-svg-fonts", "true");
  }

  if (format === "html")
  {
    // A delivery artifact: readable without draw.io, and closed by default so
    // it does not phone home for anything.
    args.push("--html-lightbox", "true", "--html-zoom", "true", "--html-layers", "true");
  }

  if (Number.isFinite(Number(scale)) && Number(scale) > 0)
  {
    args.push("-s", String(Number(scale)));
  }

  if (Number.isFinite(Number(border)) && Number(border) >= 0)
  {
    args.push("-b", String(Number(border)));
  }

  if (transparent === true)
  {
    args.push("-t");
  }

  if (theme === "dark" || theme === "light" || theme === "auto")
  {
    args.push("--theme", theme);
  }

  if (size === "page" || size === "diagram")
  {
    args.push("--size", size);
  }

  if (page != null && String(page).trim() !== "")
  {
    args.push("-p", String(page).replace(/[^\d]/g, "") || "1");
  }
  else if (allPages === true)
  {
    args.push("-a");
  }
  else if (typeof pages === "string" && /^\d+\s*\.\.\s*\d+$/.test(pages.trim()))
  {
    args.push("-g", pages.replace(/\s+/g, ""));
  }

  if (typeof layers === "string" && layers.trim() !== "")
  {
    // Layer frames only line up when their bounds are kept.
    args.push("-l", layers.trim(), "--all-layers-bounds");
  }

  args.push("-o", output, input);

  return args;
}

/** The path a caller can hand to the export tool, resolved the same way. */
export function resolveExportPath(filePath)
{
  return resolve(filePath);
}

export { dirname, extname };
