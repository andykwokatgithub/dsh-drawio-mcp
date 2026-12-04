#!/usr/bin/env node
/**
 * Prints a compact timeline of one stored session (v4 envelope): user text, tool
 * calls with their arguments, tool results with error flags.
 *
 * Run: node scripts/session-timeline.cjs <session.v4.jsonl.zstd> [--drawio]
 */
const fs = require('node:fs')
const zlib = require('node:zlib')

const path = process.argv[2]
const onlyDrawio = process.argv.includes('--drawio')
const text = zlib.zstdDecompressSync(fs.readFileSync(path)).toString('utf8')
const events = text.split('\n').filter(Boolean).map(line => {
  try { return JSON.parse(line) } catch { return null }
}).filter(Boolean)

const clip = (value, n = 120) => String(value ?? '').replace(/\s+/g, ' ').slice(0, n)
const textOf = content => Array.isArray(content)
  ? content.filter(part => part && part.type === 'text').map(part => part.text).join(' ')
  : ''

const counts = new Map()
for (const event of events) {
  const type = event.type
  const data = event.data ?? event

  if (type === 'user/message') {
    console.log(`USER  ${clip(textOf(data.content), 150)}`)
    continue
  }
  if (type === 'tool/call') {
    const name = data.name ?? '?'
    counts.set(name, (counts.get(name) ?? 0) + 1)
    if (onlyDrawio && !String(name).includes('drawio')) continue
    console.log(`CALL  ${name}  ${clip(data.arguments, 110)}`)
    continue
  }
  if (type === 'tool/result') {
    const isError = data.message?.isError === true || data.isError === true
    if (onlyDrawio && !isError) {}
    console.log(`RES   ${isError ? 'ERROR' : 'ok   '} ${clip(textOf(data.message?.content), 110)}`)
  }
}

console.log('\n--- tool usage ---')
for (const [name, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`${String(count).padStart(3)}× ${name}`)
}
