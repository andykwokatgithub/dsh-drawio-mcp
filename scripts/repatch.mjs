#!/usr/bin/env node
/**
 * Re-applies the DSHPATCH edits to the vendored @drawio/mcp server.
 *
 * A plain `npm install` in runtime/ overwrites node_modules and silently
 * reverts them, which brings back the stock note telling the model to paste a
 * three-kilobyte URL into every reply. Run this after any reinstall; it is
 * idempotent and exits non-zero if the upstream text no longer matches.
 *
 * Edits are grouped per file. Every edit this bundle makes lives inside
 * node_modules, so each one needs a group here — a second file is a second
 * group, not a second script — and `pages.js` starts carrying its own edits as
 * soon as a tool needs a write path.
 *
 * The last index.js edit routes Mermaid and CSV through the draw.io desktop CLI
 * so the tools emit a #R XML link instead of the #create= recipe. Its module
 * lives at runtime/normalize-via-cli.mjs, outside node_modules, so a reinstall
 * keeps it.
 *
 * Run: node scripts/repatch.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const server = join(root, 'runtime', 'node_modules', '@drawio', 'mcp', 'src')
const MARK = 'DSHPATCH(drawio-mcp-dsh)'

/**
 * One group per vendored file: { file, edits: [upstream, patched, sentinel][] }
 *
 * The sentinel is the comment the patched text always starts with. Each edit is
 * recognised by its sentinel rather than by the full replacement, so a file that
 * already carries the newer edits — or whose patched text was edited by hand —
 * is not taken as complete, and an edit whose `from` still appears somewhere
 * else is never applied twice.
 */
const PATCHES = [
  {
    file: join(server, 'index.js'),
    edits: [
      [
        `const ANSWER_NOTE = (OPEN_BROWSER ? "The user sees the diagram in draw.io" :
  "The user opens the diagram in draw.io through this URL") +
  ", so don't describe or list what it shows. " +
  "Once you're done drawing, reply in at most two sentences besides the URL unless the user asked " +
  "for an explanation: for example what you assumed or changed.";`,
        `// ${MARK}: vendored edit. Under DSH the diagram renders in a conversation card
// whose own button opens app.diagrams.net, so the stock note ("give the user
// this URL") made every reply repeat a link the card already offers.
const ANSWER_NOTE = (OPEN_BROWSER ? "The user sees the diagram in draw.io" :
  "The diagram already appears in the user's conversation, and that card has its own link to " +
  "the draw.io editor") +
  ", so don't describe or list what it shows. " +
  (OPEN_BROWSER ? "" : "Never repeat this URL or paste the diagram link in your reply. ") +
  "Once you're done drawing, reply in at most two sentences" +
  (OPEN_BROWSER ? " besides the URL" : "") +
  " unless the user asked for an explanation: for example what you assumed or changed.";`,
        `${MARK}: vendored edit.`,
      ],
      [
        '"No browser was opened (DRAWIO_BROWSER=off): give the user this URL, which opens the diagram in draw.io.") +',
        `// ${MARK}: the card already links to the editor.
              "No browser was opened (DRAWIO_BROWSER=off): the diagram is displayed in the conversation card, so do not repeat this URL.") +`,
        `${MARK}: the card already links to the editor.`,
      ],
      [
        '    const url = generateDrawioUrl(content, type, { lightbox, dark });',
        `    // ${MARK}: Mermaid and CSV are converted to draw.io XML by the desktop
    // CLI when it is installed, so the link carries the diagram itself (#R)
    // instead of the recipe draw.io would have to convert in the browser
    // (#create=...). A preview can then draw exactly what the editor shows
    // without a Mermaid runtime of its own. No CLI, a failed conversion or a
    // timeout all leave the stock #create= link in place.
    if (type !== "xml")
    {
      try
      {
        const normalize = await import(
          new URL("../../../../normalize-via-cli.mjs", import.meta.url).href);
        const normalized = await normalize.normalizeToXml(content, type);

        if (normalized != null)
        {
          content = normalized.xml;
          type = "xml";
        }
      }
      catch (error)
      {
        console.error("[normalize-via-cli] skipped: " +
          (error instanceof Error ? error.message : String(error)));
      }
    }

    const url = generateDrawioUrl(content, type, { lightbox, dark });`,
        `${MARK}: Mermaid and CSV are converted`,
      ],
      [
        `// Create the MCP server
const server = new Server(`,
        `// ${MARK}: the tools above only return links. This one writes
// a .drawio file, so a diagram can outlive the conversation.
tools.push({
  name: "save_diagram",
  description:
    "Writes a diagram to a .drawio file on disk. The open_drawio_* tools never " +
    "touch the disk, so call this when the diagram should be kept. Defaults to " +
    "mode=\\"create\\", which refuses an existing file; pass mode=\\"replace\\" (and " +
    "optionally page) to swap one page of an existing file — it is backed up " +
    "first and the result comes back as a cell-level diff. png=true also exports " +
    "<name>.png with the diagram embedded; verify=true proves the file still " +
    "draws — the PNG render is that proof when png is also set, and a separate " +
    "SVG check runs when it is not.",
  inputSchema:
  {
    type: "object",
    properties:
    {
      content:
      {
        type: "string",
        description: "mxGraphModel XML, or a full mxfile whose first page is written.",
      },
      path:
      {
        type: "string",
        description: "Target .drawio or .xml path.",
      },
      mode:
      {
        type: "string",
        enum: ["create", "replace"],
        description:
          "create (default) refuses an existing file; replace swaps one page after backing the file up.",
      },
      page:
      {
        type: "string",
        description: "Page name or index for mode=replace. Default: the first page.",
      },
      png:
      {
        type: "boolean",
        description: "Also export <name>.png (embedded diagram, 2x).",
      },
      verify:
      {
        type: "boolean",
        description: "Render the file once afterwards and fail loudly if it produces no SVG.",
      },
    },
    required: ["content", "path"],
  },
});

// Create the MCP server
const server = new Server(`,
        `${MARK}: the tools above only return links.`,
      ],
      [
        '    if (name === "list_pages" || name === "get_page" || name === "set_page")',
        `    // ${MARK}: the disk half of the tools above. Kept ahead of
    // the page tools because it takes its own arguments and returns early.
    if (name === "save_diagram")
    {
      try
      {
        const saver = await import(
          new URL("../../../../save-diagram.mjs", import.meta.url).href);
        const saved = await saver.saveDiagram({
          filePath: args?.path,
          content: args?.content,
          mode: args?.mode,
          page: args?.page,
          png: args?.png === true,
          verify: args?.verify === true,
        });

        const lines = [];

        if (saved.skipped)
        {
          lines.push("Unchanged: " + saved.path + " already holds this page (" +
            saved.pages + " page" + (saved.pages === 1 ? "" : "s") + ").");
        }
        else
        {
          lines.push("Saved " + saved.path + " (" + saved.bytes + " bytes, " +
            saved.pages + " page" + (saved.pages === 1 ? "" : "s") + ").");
        }

        if (saved.backup) lines.push("Backup: " + saved.backup);
        if (saved.diff)
        {
          lines.push("Diff: +" + saved.diff.added + " -" + saved.diff.removed +
            " ~" + saved.diff.changed);
        }
        if (saved.png)
        {
          lines.push(saved.png.error
            ? "PNG failed: " + saved.png.error
            : "PNG: " + saved.png.path + " (" + saved.png.bytes + " bytes)");
        }
        if (saved.verify)
        {
          lines.push(saved.verify.ok
            ? (saved.verify.via === "png"
              ? "Verified: the PNG render succeeded (" + saved.verify.bytes + " bytes)"
              : "Verified: renders " + saved.verify.bytes + " bytes of SVG")
            : "Verify failed: " + (saved.verify.error ?? "the render produced no SVG"));
        }

        return { content: [{ type: "text", text: lines.join("\\n") }] };
      }
      catch (error)
      {
        return {
          content:
          [
            {
              type: "text",
              text: "Error: " + (error instanceof Error ? error.message : String(error)),
            },
          ],
          isError: true,
        };
      }
    }

    if (name === "list_pages" || name === "get_page" || name === "set_page")`,
        `${MARK}: the disk half of the tools above.`,
      ],
      [
        `      const result = writePageXml(filePath, page, newContent);

      return {
        content: [{ type: "text", text: \`Updated page \${result.index} ("\${result.name}") in \${filePath}.\` }],
      };`,
        `      // ${MARK}: a page swap with no undo is the one edit a
      // user cannot see coming, so it goes through the same save path as
      // save_diagram: backup first, then report a cell-level diff.
      const saver = await import(
        new URL("../../../../save-diagram.mjs", import.meta.url).href);
      const saved = await saver.saveDiagram({
        filePath,
        content: newContent,
        mode: "replace",
        page,
      });

      return {
        content: [{
          type: "text",
          text: (saved.skipped
            ? \`Page \${saved.pageIndex} in \${filePath} already holds this content.\`
            : \`Updated page \${saved.pageIndex} in \${filePath}.\`) +
            (saved.backup ? \`\\nBackup: \${saved.backup}\` : "") +
            (saved.diff ? \`\\nDiff: +\${saved.diff.added} -\${saved.diff.removed} ~\${saved.diff.changed}\` : ""),
        }],
      };`,
        `${MARK}: a page swap with no undo`,
      ],
      [
        `// Create the MCP server
const server = new Server(`,
        `// ${MARK}: export is its own tool, not a save option.
tools.push({
  name: "export_diagram",
  description:
    "Exports a saved .drawio file with the draw.io CLI: svg, png, pdf, html, " +
    "xml, jpg or json. The file must exist — save_diagram writes it. SVG carries " +
    "its fonts and the diagram XML, so it stays re-openable and looks the same " +
    "on another machine. An existing output is kept unless overwrite=true. " +
    "page / pages / allPages choose what a multi-page document exports; layers " +
    "exports frames that line up. crop trims a PDF to the diagram; width/height " +
    "fit the output; quality sets JPEG quality; htmlTheme themes the HTML " +
    "viewer. optimize shrinks an SVG but drops its embedded fonts, so Office " +
    "and Inkscape may show no text — leave it off for a file that has to " +
    "travel. The html output is a viewer page and still loads the viewer " +
    "script from the CDN.",
  inputSchema:
  {
    type: "object",
    properties:
    {
      path: { type: "string", description: "Existing .drawio or .xml file." },
      format: { type: "string", enum: ["svg", "png", "pdf", "html", "xml", "jpg", "json"], description: "Output format. Default: svg." },
      formats: { type: "array", items: { type: "string", enum: ["svg", "png", "pdf", "html", "xml", "jpg", "json"] }, description: "Several formats at once, e.g. svg + png + pdf." },
      out: { type: "string", description: "Output file (one format) or directory (several)." },
      scale: { type: "number", description: "Zoom factor." },
      border: { type: "number", description: "Border around the diagram." },
      transparent: { type: "boolean", description: "Transparent background (png / svg)." },
      theme: { type: "string", enum: ["dark", "light", "auto"] },
      size: { type: "string", enum: ["diagram", "page"] },
      crop: { type: "boolean", description: "Crop a PDF to the diagram size." },
      width: { type: "number", description: "Fit the image/PDF into this width, preserving the aspect ratio." },
      height: { type: "number", description: "Fit the image/PDF into this height, preserving the aspect ratio." },
      quality: { type: "number", description: "JPEG quality, 1-100 (default 90)." },
      optimize: { type: "boolean", description: "Optimize the SVG: smaller, but its embedded fonts are dropped, so Office and Inkscape may show no text." },
      htmlTheme: { type: "string", enum: ["dark", "light", "auto"], description: "Theme of the exported HTML viewer." },
      page: { type: "string", description: "1-based page index." },
      pages: { type: "string", description: "Page range such as \\"1..3\\" (pdf / json)." },
      allPages: { type: "boolean" },
      layers: { type: "string", description: "Comma separated layer indexes; frames keep the same bounds." },
      overwrite: { type: "boolean", description: "Default false: an existing output is kept." },
    },
    required: ["path"],
  },
});

// Create the MCP server
const server = new Server(`,
        `${MARK}: export is its own tool`,
      ],
      [
        '    if (name === "list_pages" || name === "get_page" || name === "set_page")',
        `    // ${MARK}: the export half of the save path.
    if (name === "export_diagram")
    {
      try
      {
        const exporter = await import(
          new URL("../../../../export-diagram.mjs", import.meta.url).href);
        const outputs = await exporter.exportDiagram({
          filePath: args?.path,
          formats: Array.isArray(args?.formats) ? args.formats : args?.format,
          out: args?.out,
          scale: args?.scale,
          border: args?.border,
          transparent: args?.transparent === true,
          theme: args?.theme,
          size: args?.size,
          crop: args?.crop === true,
          width: args?.width,
          height: args?.height,
          quality: args?.quality,
          optimize: args?.optimize === true,
          htmlTheme: args?.htmlTheme,
          page: args?.page,
          pages: args?.pages,
          layers: args?.layers,
          allPages: args?.allPages === true,
          overwrite: args?.overwrite === true,
        });

        const lines = outputs.map(function(output)
        {
          return output.error
            ? output.format + ": failed — " + output.error
            : output.format + ": " + output.path + " (" + output.bytes + " bytes)";
        });

        return {
          content: [{ type: "text", text: lines.join("\\n") }],
          ...(outputs.some(function(output) { return !output.error; }) ? {} : { isError: true }),
        };
      }
      catch (error)
      {
        return {
          content:
          [
            {
              type: "text",
              text: "Error: " + (error instanceof Error ? error.message : String(error)),
            },
          ],
          isError: true,
        };
      }
    }

    if (name === "list_pages" || name === "get_page" || name === "set_page")`,
        `${MARK}: the export half of the save path.`,
      ],
    ],
  },
]

let total = 0

for (const { file, edits } of PATCHES) {
  if (!existsSync(file)) {
    console.error('missing vendored file — run `npm run prepare-runtime`: ' + file)
    process.exit(1)
  }

  let source = readFileSync(file, 'utf8')
  let applied = 0

  // Each edit is applied on its own, so a file patched by an earlier version of
  // this script picks up the newer ones instead of being taken as complete.
  for (const [from, to, sentinel] of edits) {
    if (source.includes(sentinel)) continue
    if (!source.includes(from)) {
      console.error('upstream text not found in ' + file + ' — @drawio/mcp changed, re-derive the patch:\n' + from.split('\n')[0])
      process.exit(1)
    }
    source = source.replace(from, to)
    applied++
  }

  if (applied === 0) {
    // stderr: `npm pack --json` reserves stdout for its own report.
    console.error('already patched:', file)
    continue
  }

  writeFileSync(file, source)
  console.error('patched:', file, '(' + applied + ' edit' + (applied === 1 ? '' : 's') + ')')
  total += applied
}

if (total === 0) {
  process.exit(0)
}
