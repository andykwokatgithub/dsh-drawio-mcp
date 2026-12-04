#!/usr/bin/env node
/**
 * Decodes a shared draw.io link and prints what the diagram actually contains:
 * page size estimates, shape/label inventory and the edge count. Useful for
 * reading a link someone pasted without opening a browser.
 *
 * Run: node scripts/inspect-url.mjs <drawio-url>
 */
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

const input = process.argv[2]
const text = input.startsWith('http') || input.startsWith('file')
  ? readFileSync(input, 'utf8')
  : input
const raw = /https:\/\/[^\s"']+/.exec(text)?.[0] ?? text

const hashIndex = raw.indexOf('#')
if (hashIndex < 0) {
  console.error('no # fragment in the link')
  process.exit(1)
}
const fragment = raw.slice(hashIndex + 1)
if (!fragment.startsWith('R')) {
  console.error('fragment does not start with R (not a compressed mxfile):', fragment.slice(0, 40))
  process.exit(1)
}

const payload = fragment.slice(1).replace(/-/g, '+').replace(/_/g, '/')
const xml = decodeURIComponent(inflateRawSync(Buffer.from(payload, 'base64')).toString('utf8'))

const labels = [...xml.matchAll(/value="([^"]*)"/g)]
  .map(m => m[1]
    .replace(/&lt;br\s*\/?&gt;/gi, ' / ')
    .replace(/<br\s*\/?>/gi, ' / ')
    .replace(/&amp;/g, '&')
    .replace(/&#215;/g, '×')
    .trim())
  .filter(Boolean)

console.log('model chars:', xml.length)
console.log('cells:', (xml.match(/<mxCell /g) || []).length,
  '| edges:', (xml.match(/edge="1"/g) || []).length,
  '| vertices:', (xml.match(/vertex="1"/g) || []).length)
console.log('\nlabels:')
for (const label of labels) console.log('  •', label)
