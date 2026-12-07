#!/usr/bin/env node
/**
 * Renders a saved .drawio page to a PNG with the local Edge in headless mode.
 *
 * draw.io's viewer resolves the whole diagram from the URL fragment, so this
 * compresses the page the way the editor does (#R = deflateRaw of the
 * URI-encoded mxGraphModel, base64) and screenshots viewer.diagrams.net. No
 * browser window is shown, no CUA, and the file itself is all that is read.
 *
 * Accepts either a saved file or a draw.io URL returned by the MCP server, so a
 * server-side pass (postLayout / libavoid routing) can be rendered and checked
 * before it is trusted.
 *
 * Run: node scripts/render.mjs <file.drawio | https://...> [out.png] [scale] [width] [height]
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const [input, outArg, scaleArg, widthArg, heightArg] = process.argv.slice(2)
if (!input) {
  console.error('usage: node scripts/render.mjs <file.drawio> [out.png] [scale] [width] [height]')
  process.exit(2)
}

const source = input.startsWith('http') ? input : resolve(input)
const output = resolve(
  outArg ?? (input.startsWith('http') ? join(tmpdir(), 'drawio-url-render') : source.replace(/\.(drawio|xml)$/i, '')) + '.png',
)
const scale = Number(scaleArg ?? 2)
const width = Number(widthArg ?? 1400)
const height = Number(heightArg ?? 720)

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]
const edge = EDGE_CANDIDATES.find(candidate => existsSync(candidate))
if (edge === undefined) {
  console.error('Microsoft Edge not found; nothing else renders draw.io offline here.')
  process.exit(1)
}

let viewer
let fragment = '(url)'
if (input.startsWith('http')) {
  // Keep the server's fragment verbatim: it already carries the routed model.
  const hash = source.indexOf('#')
  if (hash < 0) {
    console.error('no # fragment in the URL')
    process.exit(1)
  }
  viewer = `https://viewer.diagrams.net/?lightbox=1&nav=1&border=0${source.slice(hash)}`
} else {
  const xml = readFileSync(source, 'utf8')
  const model = xml.match(/<mxGraphModel[\s\S]*<\/mxGraphModel>/)
  if (model === null) {
    console.error('no <mxGraphModel> in ' + source)
    process.exit(1)
  }
  // draw.io's "Compressed" representation, byte-for-byte what the editor writes.
  const encoded = encodeURIComponent(model[0])
  fragment = deflateRawSync(Buffer.from(encoded, 'utf8'), { level: 9 }).toString('base64')
  viewer = `https://viewer.diagrams.net/?lightbox=1&nav=1&border=0#R${fragment}`
}

  const scratch = join(tmpdir(), `dsh-drawio-mcp-${process.pid}.png`)
const result = spawnSync(edge, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--hide-scrollbars',
  `--force-device-scale-factor=${scale}`,
  `--window-size=${width},${height}`,
  '--virtual-time-budget=20000',
  `--screenshot=${scratch}`,
  viewer,
], { stdio: 'ignore', timeout: 120_000 })

if (result.error !== undefined || !existsSync(scratch)) {
  console.error('render failed:', result.error?.message ?? `exit ${result.status}`)
  process.exit(1)
}

renameSync(scratch, output)
console.log(`rendered ${output} (${width}x${height} at ${scale}x, fragment ${fragment.length} chars)`)
