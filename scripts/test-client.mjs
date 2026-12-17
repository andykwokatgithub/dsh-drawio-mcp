// Behavioral checks for the Client-only drawioTurn projection. The rendering
// half still needs a live DSH; this feeds the Definition the same event shapes
// the conversation assembler does and checks what each turn publishes.
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
let loaded
globalThis.window = { __ModuleLoader__: { load(definition) { loaded = definition } } }
await import(pathToFileURL(join(root, 'client.js')).href)

const plugin = loaded.factory(name => {
  if (name === 'react') return { createElement() { return null } }
  throw new Error('unexpected require: ' + name)
})

let definition
const ctx = {
  inject(keys, callback) {
    if (!keys.includes('uiConversation')) return
    const conversation = {
      events: {
        register(value) { definition = value; return () => {} },
      },
    }
    callback({
      remote: undefined,
      uiConversation: conversation,
      get(key) { return key === 'uiConversation' ? conversation : undefined },
      effect(fn) { const dispose = fn(); return () => { if (typeof dispose === 'function') dispose() } },
    })
  },
  effect(fn) { const dispose = fn(); return () => { if (typeof dispose === 'function') dispose() } },
  slots: {
    inject(_name, fn) { return fn() },
    register() { return () => {} },
  },
  get() { return undefined },
}
plugin.apply(ctx)
assert.ok(definition, 'the drawioTurn definition must register through uiConversation')

let seq = 0
const start = turn => ({ type: 'turn/start', seq: seq++, data: { turn } })
const call = (turn, callId, name) => ({ type: 'tool/call', seq: seq++, data: { turn, step: 1, callId, name, arguments: '{}' } })
const result = (turn, callId, text, isError = false) => ({
  type: 'tool/result',
  seq: seq++,
  data: { turn, step: 1, message: { role: 'tool', toolCallId: callId, isError, content: [{ type: 'text', text }] } },
})
const presented = (turn, files) => ({ type: 'deliverables/presented', seq: seq++, data: { turn, callId: 'present', files } })

function run(events) {
  let state
  let turn
  for (const event of events) {
    const match = definition.match(event)
    if (match === null) continue
    if (match.role === 'start') {
      turn = match.id
      state = definition.start({}, { ...match, event })
      continue
    }
    state = definition.update({ state }, { ...match, event })
  }
  const data = definition.buildLocationData({ state, turn: Number(turn) }, 'turn', null)
  assert.ok(data !== null && data.kind === 'turn' && data.turn === Number(turn))
  return data.value
}

const W = 'C:\\work'

// A convert_diagram result is enough to put the saved document in the turn tail.
let value = run([
  start(1),
  call(1, 'c1', 'mcp__drawio__convert_diagram'),
  result(1, 'c1', 'Converted ' + W + '\\source.xml -> ' + W + '\\converted.drawio (123 bytes, 1 page).\nLayout: elk'),
])
assert.deepEqual(value, { diagrams: [], files: [W + '\\converted.drawio'] })

// Other file tools: save, arrange, and set_page, including paths with spaces and parentheses.
value = run([
  start(1),
  call(1, 's1', 'mcp__drawio__save_diagram'),
  result(1, 's1', 'Saved ' + W + '\\my file (1).drawio (99 bytes, 2 pages).\nBackup: ' + W + '\\old.drawio'),
  call(1, 'a1', 'mcp__drawio__arrange_diagram'),
  result(1, 'a1', 'Arranged page 0 (Main) in ' + W + '\\arranged.drawio with elk.'),
  call(1, 'p1', 'mcp__drawio__set_page'),
  result(1, 'p1', 'Updated page 2 in ' + W + '\\page.drawio.'),
])
assert.deepEqual(value.files, [
  W + '\\my file (1).drawio',
  W + '\\arranged.drawio',
  W + '\\page.drawio',
])

// A presented document is the final deliverable and replaces intermediate targets.
value = run([
  start(1),
  call(1, 'c1', 'mcp__drawio__convert_diagram'),
  result(1, 'c1', 'Converted ' + W + '\\source.xml -> ' + W + '\\.scratch.drawio (10 bytes, 1 page).'),
  presented(1, [{ path: W + '\\final.drawio', description: 'final' }, { path: W + '\\final.png', description: 'png' }]),
])
assert.deepEqual(value.files, [W + '\\final.drawio'])

// Failed results never publish a path.
value = run([
  start(1),
  call(1, 's1', 'mcp__drawio__save_diagram'),
  result(1, 's1', 'Error: nope', true),
])
assert.deepEqual(value, { diagrams: [], files: [] })

// The URL-based open_* flow still produces its diagram.
value = run([
  start(1),
  call(1, 'o1', 'mcp__drawio__open_drawio_xml'),
  result(1, 'o1', 'Draw.io Editor URL:\nhttps://app.diagrams.net/?grid=0#Rabc'),
])
assert.equal(value.diagrams.length, 1)
assert.equal(value.diagrams[0].editorUrl, 'https://app.diagrams.net/?grid=0#Rabc')
assert.ok(value.diagrams[0].viewerUrl.startsWith('https://viewer.diagrams.net/'))
assert.deepEqual(value.files, [])

// A failed open_* call produces neither an inline diagram nor a file.
value = run([
  start(1),
  call(1, 'o1', 'mcp__drawio__open_drawio_xml'),
  result(1, 'o1', 'Error: bad xml', true),
])
assert.deepEqual(value, { diagrams: [], files: [] })

// Both routes in one turn share the same panel list.
value = run([
  start(1),
  call(1, 'o1', 'mcp__drawio__open_drawio_xml'),
  result(1, 'o1', 'Draw.io Editor URL:\nhttps://app.diagrams.net/?grid=0#Rabc'),
  call(1, 's1', 'mcp__drawio__save_diagram'),
  result(1, 's1', 'Saved ' + W + '\\saved.drawio (12 bytes, 1 page).'),
])
assert.equal(value.diagrams.length, 1)
assert.deepEqual(value.files, [W + '\\saved.drawio'])

// An arrange page name may contain parentheses; the file path is still found.
value = run([
  start(1),
  call(1, 'a1', 'mcp__drawio__arrange_diagram'),
  result(1, 'a1', 'Arranged page 3 (Plan (v2) draft (final)) in ' + W + '\\nested (1).drawio with custom JSON.'),
])
assert.deepEqual(value.files, [W + '\\nested (1).drawio'])

// Skipped results (nothing to write) still name the page and the document:
// save_diagram's "Unchanged" line and set_page's "Page N ... already holds".
value = run([
  start(1),
  call(1, 'a1', 'mcp__drawio__arrange_diagram'),
  result(1, 'a1', 'Unchanged: page 1 (Two (2)) in ' + W + '\\same.drawio already has that layout.'),
  call(1, 's1', 'mcp__drawio__save_diagram'),
  result(1, 's1', 'Unchanged: ' + W + '\\kept.drawio already holds this page (1 page).'),
  call(1, 'p1', 'mcp__drawio__set_page'),
  result(1, 'p1', 'Page 0 in ' + W + '\\held.drawio already holds this content.'),
])
assert.deepEqual(value.files, [
  W + '\\same.drawio',
  W + '\\kept.drawio',
  W + '\\held.drawio',
])

console.log('client turn projection: url cards, saved files, presentation override, errors ok')
