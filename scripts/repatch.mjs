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
