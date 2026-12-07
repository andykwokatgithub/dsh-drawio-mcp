#!/usr/bin/env node
/**
 * Re-applies the DSHPATCH edits to the vendored @drawio/mcp server.
 *
 * A plain `npm install` in runtime/ overwrites node_modules and silently
 * reverts them, which brings back the stock note telling the model to paste a
 * three-kilobyte URL into every reply. Run this after any reinstall; it is
 * idempotent and exits non-zero if the upstream text no longer matches.
 *
 * Run: node scripts/repatch.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const target = join(root, 'runtime', 'node_modules', '@drawio', 'mcp', 'src', 'index.js')
const MARK = 'DSHPATCH(drawio-mcp-dsh)'

const [answerNote, offNote] = [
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
  ],
  [
    '"No browser was opened (DRAWIO_BROWSER=off): give the user this URL, which opens the diagram in draw.io.") +',
    `// ${MARK}: the card already links to the editor.
              "No browser was opened (DRAWIO_BROWSER=off): the diagram is displayed in the conversation card, so do not repeat this URL.") +`,
  ],
]

let source = readFileSync(target, 'utf8')
if (source.includes(MARK)) {
  // stderr: `npm pack --json` reserves stdout for its own report.
  console.error('already patched:', target)
  process.exit(0)
}

for (const [from, to] of [answerNote, offNote]) {
  if (!source.includes(from)) {
    console.error('upstream text not found — @drawio/mcp changed, re-derive the patch:\n' + from.split('\n')[0])
    process.exit(1)
  }
  source = source.replace(from, to)
}

writeFileSync(target, source)
  console.error('patched:', target)
