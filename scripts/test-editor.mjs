// Protocol, state-machine, compatibility-adapter, and real React/jsdom checks
// for the on-demand embed.diagrams.net editor. No network or live DSH is used.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import semver from 'semver'

const root = fileURLToPath(new URL('..', import.meta.url))
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://127.0.0.1:10445/',
  pretendToBeVisual: true,
})
const win = dom.window
let prefersDark = false
win.matchMedia = () => ({ matches: prefersDark, addEventListener() {}, removeEventListener() {} })
for (const [name, value] of Object.entries({
  window: win,
  document: win.document,
  navigator: win.navigator,
  HTMLElement: win.HTMLElement,
  HTMLIFrameElement: win.HTMLIFrameElement,
  Node: win.Node,
  Event: win.Event,
  MessageEvent: win.MessageEvent,
  KeyboardEvent: win.KeyboardEvent,
  MutationObserver: win.MutationObserver,
  DOMParser: win.DOMParser,
  XMLSerializer: win.XMLSerializer,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let loaded
win.__ModuleLoader__ = { load(definition) { loaded = definition } }
await import(pathToFileURL(join(root, 'client.js')).href + '?test-editor=' + Date.now())
const plugin = loaded.factory(name => {
  if (name === 'react') return React
  throw new Error('unexpected require: ' + name)
})
const api = plugin.__drawioInternals
assert.ok(api, 'client exposes its non-enumerable test seam')
const { EMBED_ORIGIN, EMBED_URL, embedLoadAction, embedEventOf, colorLuminance, embedInitialState, embedEditorReducer, readWorkspaceBytesCompat, workspaceReaderReady, readWorkspaceDiagram } = api
const labels = api.labelsFor(undefined)
const previewLabels = api.previewLabels(undefined)

// --------------------------------------------------------- manifest contract
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.equal(manifest.version, '0.6.3')
for (const version of ['0.3.0-rc.2', '0.3.0-rc.5', '0.3.0', '0.4.0-rc.1', '0.4.0', '0.4.9']) {
  assert.equal(semver.satisfies(version, manifest.engines.dsh), true, 'engines.dsh accepts ' + version)
}
assert.equal(semver.satisfies('0.4.1-alpha.1', manifest.engines.dsh, { includePrerelease: true }), true, 'engines.dsh accepts 0.4.1-alpha.1 as DSH checks it')
for (const version of ['0.3.0-rc.1', '0.4.0-alpha.3', '0.5.0']) {
  assert.equal(semver.satisfies(version, manifest.engines.dsh), false, 'engines.dsh rejects untested ' + version)
}
assert.match(manifest.scripts.test, /scripts\/test-editor\.mjs/, 'npm test includes the editor suite')
const clientSource = readFileSync(join(root, 'client.js'), 'utf8')
assert.ok(clientSource.includes("ctx.inject(['remote', 'remote:workspaceFiles'], attachWorkspaceFiles)"), 'uses the 0.4 colon key')
assert.ok(clientSource.includes("ctx.inject(['remote', 'remote.workspaceFiles'], attachWorkspaceFiles)"), 'retains the 0.3 dotted key')
assert.ok(clientSource.includes('readWorkspaceBytesCompat('), 'uses the dual-contract workspace-files reader')

// ---------------------------------------------------------- protocol helpers
const officialBase = 'https://app.diagrams.net/'
const onlineUrl = 'https://app.diagrams.net/?grid=0#Rabc'
assert.equal(api.canOfferOnlineEditor({ available: false, baseUrl: officialBase }, onlineUrl), true)
assert.equal(api.canOfferOnlineEditor({ available: true, baseUrl: officialBase }, onlineUrl), false, 'never competes with an available Desktop')
assert.equal(api.canOfferOnlineEditor(null, onlineUrl), false, 'status must be known first')
assert.equal(api.canOfferOnlineEditor({ available: false, baseUrl: 'https://drawio.example.test/' }, onlineUrl), false, 'custom base never uses public embed')
assert.equal(api.canOfferOnlineEditor({ available: false, baseUrl: officialBase }, 'https://drawio.example.test/#Rabc'), false)
assert.equal(api.canOfferOnlineEditor({ available: false, baseUrl: officialBase }, undefined), false)
assert.equal(new URL(EMBED_URL).origin, EMBED_ORIGIN)
const embedParams = new URL(EMBED_URL).searchParams
for (const [key, value] of Object.entries({ embed: '1', proto: 'json', spin: '1', libraries: '1', noSaveBtn: '1', saveAndExit: '0', noExitBtn: '1', suppressNewWindows: '1' })) {
  assert.equal(embedParams.get(key), value, 'embed URL parameter ' + key)
}
assert.ok(!EMBED_URL.includes('app.diagrams.net'), 'the unframeable app origin is never embedded')
assert.ok(api.EMBED_SLOW_AFTER_MS > 0 && api.EMBED_READY_TIMEOUT_MS > api.EMBED_SLOW_AFTER_MS && api.EMBED_EXPORT_TIMEOUT_MS > 0)

const docXml = '<mxfile><diagram name="P"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>'
assert.equal(await api.decodeDocumentData(new Blob([docXml])), docXml, 'DSH 0.4.1 Blob content decodes as UTF-8')
assert.equal(await api.decodeDocumentData(new TextEncoder().encode(docXml)), docXml, 'legacy Uint8Array content still decodes')
assert.equal(await api.decodeDocumentData(docXml), docXml, 'legacy string content still decodes')
assert.equal(await api.decodeDocumentData(null), null, 'missing bytes decode to null')
assert.equal(await api.decodeDocumentData({}), null, 'unrecognized bytes decode to null')
const docLoad = embedLoadAction({ kind: 'document', xml: docXml }, 'Doc', true)
assert.deepEqual(docLoad, { action: 'load', title: 'Doc', dark: true, autosave: 1, modified: 'unsavedChanges', xml: docXml })
assert.equal(docLoad.dark, true)
assert.equal(embedLoadAction({ kind: 'document', xml: docXml }, null, undefined).dark, false)
assert.equal(embedLoadAction({ kind: 'document', xml: docXml }, null, undefined).title, '')
for (const format of ['mermaid', 'csv']) {
  const data = format === 'mermaid' ? 'flowchart LR\n A --> B' : 'Step,Owner\nDesign,Ada'
  const message = embedLoadAction({ kind: 'descriptor', format, data }, 'Source', false)
  assert.deepEqual(message.descriptor, { format, data })
  assert.equal(message.xml, undefined)
  assert.equal(message.autosave, 1)
}
assert.throws(() => embedLoadAction({ kind: 'document', xml: 42 }, 'x', false), /unsupported/)
assert.throws(() => embedLoadAction({ kind: 'descriptor', format: 'visio', data: 'x' }, 'x', false), /unsupported/)
assert.throws(() => embedLoadAction(null, 'x', false), /unsupported/)

const sourceWindow = {}
const validEvent = { origin: EMBED_ORIGIN, source: sourceWindow, data: '{"event":"init"}' }
assert.equal(embedEventOf(validEvent, sourceWindow).event, 'init')
for (const rejected of [
  null, undefined, { ...validEvent, source: {} }, { ...validEvent, origin: 'https://evil.example' },
  { ...validEvent, origin: 'http://embed.diagrams.net' }, { ...validEvent, origin: 'https://embed.diagrams.net.evil.example' },
  { ...validEvent, data: '' }, { ...validEvent, data: '{' }, { ...validEvent, data: 'null' }, { ...validEvent, data: '[]' },
  { ...validEvent, data: '{"event":4}' }, { ...validEvent, data: { event: 'init' } }, { ...validEvent, data: '42' },
]) assert.equal(embedEventOf(rejected, sourceWindow), null)
assert.equal(embedEventOf(validEvent, {}), null)

assert.ok(Math.abs(colorLuminance('#000') - 0) < 1e-9)
assert.ok(Math.abs(colorLuminance('#fff') - 1) < 1e-9)
assert.ok(colorLuminance('#0F172A') < 0.1)
assert.ok(colorLuminance('rgb(248, 250, 252)') > 0.9)
assert.ok(colorLuminance('rgba(15, 23, 42, 0.5)') < 0.1)
assert.equal(colorLuminance('rgb(999, 0, 0)'), null)
assert.equal(colorLuminance('transparent'), null)
assert.equal(colorLuminance(undefined), null)
win.document.body.style.setProperty('--dsw-alias-bg-layer-1', '#0f172a')
assert.equal(api.editorDarkAppearance(), true, 'dark DSH token selects dark editor')
win.document.body.style.setProperty('--dsw-alias-bg-layer-1', '#f8fafc')
assert.equal(api.editorDarkAppearance(), false, 'light DSH token selects light editor')
win.document.body.style.removeProperty('--dsw-alias-bg-layer-1')
prefersDark = true
assert.equal(api.editorDarkAppearance(), true, 'falls back to prefers-color-scheme')
prefersDark = false
assert.equal(api.editorDarkAppearance(), false)

// ------------------------------------------------------------- state machine
const reduce = embedEditorReducer
let s = embedInitialState(true)
assert.equal(s.phase, 'loading')
assert.equal(reduce(s, { type: 'slow' }).slow, true)
assert.equal(reduce(reduce(s, { type: 'slow' }), { type: 'slow' }).slow, true)
s = reduce(s, { type: 'ready' })
assert.equal(s.phase, 'ready')
assert.equal(reduce(s, { type: 'failed', reason: 'offline' }), s, 'offline after ready keeps the loaded editor')
s = reduce(s, { type: 'dirty' })
assert.equal(s.dirty, true); assert.equal(s.revision, 1); assert.equal(s.status, 'idle')
s = reduce(s, { type: 'exportStart' })
assert.equal(s.status, 'exporting'); assert.equal(s.exportRevision, 1)
s = reduce(s, { type: 'exportStart' })
assert.equal(s.status, 'exporting')
s = reduce(s, { type: 'dirty' })
assert.equal(s.revision, 2, 'autosave during export is tracked'); assert.equal(s.status, 'exporting')
s = reduce(s, { type: 'exported' })
assert.equal(s.dirty, true, 'a newer edit keeps dirty after an older snapshot is exported'); assert.equal(s.status, 'idle')
s = reduce(s, { type: 'exportStart' })
assert.equal(s.exportRevision, 2)
s = reduce(s, { type: 'exported' })
assert.equal(s.dirty, false); assert.equal(s.status, 'exported')
s = reduce(s, { type: 'dirty' })
assert.equal(s.dirty, true); assert.equal(s.status, 'idle', 'new edits after export clear the saved status')
s = reduce(s, { type: 'exportStart' })
s = reduce(s, { type: 'exportFailed' })
assert.equal(s.status, 'exportError'); assert.equal(s.dirty, true)
s = reduce(s, { type: 'requestClose' })
assert.equal(s.confirmClose, true)
assert.equal(reduce(s, { type: 'cancelClose' }).confirmClose, false)
s = reduce(s, { type: 'savedSnapshot' })
assert.equal(s.dirty, false); assert.equal(s.status, 'exported'); assert.equal(s.exportRevision, s.revision)
const exportingClean = { ...s, dirty: false, status: 'exporting' }
assert.equal(reduce(exportingClean, { type: 'requestClose' }).confirmClose, true, 'closing during export asks first')
const exported = { ...s, dirty: false, status: 'exported', confirmClose: false }
assert.equal(reduce(exported, { type: 'exportFailed' }), exported, 'export failure only applies while exporting')
const failed = reduce(s, { type: 'retry', online: true })
assert.equal(failed.phase, 'loading'); assert.equal(failed.dirty, false); assert.equal(failed.revision, 0)
const timedOut = reduce(failed, { type: 'failed', reason: 'timeout' })
assert.equal(timedOut.phase, 'failed'); assert.equal(timedOut.failure, 'timeout'); assert.equal(timedOut.slow, false)
assert.equal(reduce(timedOut, { type: 'failed', reason: 'editor' }), timedOut)
const offline = embedInitialState(false)
assert.equal(offline.phase, 'failed'); assert.equal(offline.failure, 'offline')
assert.equal(reduce(timedOut, { type: 'retry', online: false }).failure, 'offline')
assert.equal(reduce(embedInitialState(false), { type: 'retry', online: true }).phase, 'loading')
assert.notEqual(embedInitialState(true), s, 'initial state returns a fresh object')
assert.equal(reduce(s, { type: 'unknown' }).phase, 'ready')
console.log('editor protocol + reducer: URL, load actions, origin/source validation, theme, state transitions ok')

// ----------------------------------------------------- workspace-files compat
{
  const signal = new AbortController().signal
  const options = {}
  const location = { path: 'C:\\work\\a.drawio' }
  const calls = []
  const modern = { readBytes: async (...args) => { calls.push(args); return { ok: true, value: { modern: true } } } }
  const modernResult = await readWorkspaceBytesCompat(modern, 's1', location, options, signal)
  assert.equal(modernResult.value.modern, true)
  assert.equal(calls.length, 1, '0.4 succeeds on the first call')
  assert.equal(calls[0][1], location); assert.equal(calls[0][2], options); assert.equal(calls[0][3], signal)

  for (const firstFailure of ['throw', 'result']) {
    const legacyCalls = []
    const legacy = {
      readBytes: async (...args) => {
        legacyCalls.push(args)
        if (typeof args[1] !== 'string') {
          if (firstFailure === 'throw') throw new TypeError('path must be a string')
          return { ok: false, error: { code: 'gateway/bad-request' } }
        }
        return { ok: true, value: { legacyPath: args[1] } }
      },
    }
    const result = await readWorkspaceBytesCompat(legacy, 's1', location, options, signal)
    assert.equal(result.ok, true)
    assert.equal(result.value.legacyPath, location.path)
    assert.equal(legacyCalls.length, 2, '0.3 gets a legacy retry (' + firstFailure + ')')
    assert.equal(legacyCalls[0][1], location)
    assert.equal(legacyCalls[1][1], location.path)
    assert.equal(legacyCalls[1][2], options); assert.equal(legacyCalls[1][3], signal)
  }

  const firstFailure = { ok: false, error: { code: 'workspace-file/not-found' } }
  const newFiles = { readBytes: async (_s, path) => (typeof path === 'string' ? { ok: false, error: { code: 'gateway/bad-request' } } : firstFailure) }
  assert.equal(await readWorkspaceBytesCompat(newFiles, 's1', location, options, signal), firstFailure, 'the current-contract failure wins on 0.4')
  const originalError = new Error('transport closed')
  const throwsModern = { readBytes: async (_s, path) => { if (typeof path === 'string') throw new Error('legacy also failed'); throw originalError } }
  await assert.rejects(readWorkspaceBytesCompat(throwsModern, 's1', location, options, signal), error => error === originalError)
  // A bare path string is upgraded to the 0.4 WorkspaceLocation on the first
  // attempt, so the saved-diagram panel works against a modern Host.
  const modernStringCalls = []
  const modernFromString = {
    readBytes: async (...args) => {
      modernStringCalls.push(args)
      if (typeof args[1] !== 'object' || args[1] === null || typeof args[1].path !== 'string') {
        return { ok: false, error: { code: 'gateway/bad-request' } }
      }
      return { ok: true, value: { location: args[1] } }
    },
  }
  const fromString = await readWorkspaceBytesCompat(modernFromString, 's1', 'C:\\work\\a.drawio', options, signal)
  assert.equal(fromString.ok, true, 'a string path reaches a 0.4 Host as a WorkspaceLocation')
  assert.deepEqual(fromString.value.location, { path: 'C:\\work\\a.drawio' })
  assert.equal(modernStringCalls.length, 1, '0.4 needs no legacy retry for a string path')

  // A legacy-only host rejects the object, then succeeds on the string retry.
  const stringCalls = []
  const oldOnly = {
    readBytes: async (...args) => {
      if (typeof args[1] !== 'string') throw new TypeError('path must be a string')
      stringCalls.push(args)
      return { ok: true, value: { path: args[1] } }
    },
  }
  assert.equal((await readWorkspaceBytesCompat(oldOnly, 's1', 'relative.drawio', {}, signal)).value.path, 'relative.drawio')
  assert.equal(stringCalls.length, 1)
  assert.equal(stringCalls[0][1], 'relative.drawio')
}

// The Client registers through both associated-key spellings: old 0.3 only
// knows the dotted key, 0.4 prefers the colon, and the reader Set tolerates
// both aliases being live at once.
function applyWithRows(accept) {
  const cleanups = []
  const injected = []
  const ctx = {
    inject(keys, callback) {
      injected.push(keys)
      if (!accept(keys)) return
      const scope = {
        remote: { workspaceFiles: rows.files },
        get(name) { return name === 'remote' ? this.remote : name === 'uiConversation' ? { events: { register() { return () => {} } } } : undefined },
        effect(fn) { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose); return () => {} },
      }
      callback(scope)
    },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose); return () => {} },
    slots: { inject(_name, fn) { return fn() }, register() { return () => {} } },
    get() { return undefined },
  }
  const rows = { files: { readBytes: async (...args) => ({ ok: true, value: { args } }) } }
  return { ctx, injected, cleanups, rows }
}
{
  let run = applyWithRows(keys => keys.includes('remote.workspaceFiles') && !keys.includes('remote:workspaceFiles'))
  // The installed 0.3 gateway expects a string path; an object is not coercible.
  run.rows.files.readBytes = async (...args) => {
    if (typeof args[1] !== 'string') throw new TypeError('path must be a string')
    return { ok: true, value: { args } }
  }
  plugin.apply(run.ctx)
  assert.ok(run.injected.some(keys => keys.includes('remote:workspaceFiles')), '0.4 colon key is attempted')
  assert.ok(run.injected.some(keys => keys.includes('remote.workspaceFiles')), '0.3 dotted key stays available')
  assert.equal(workspaceReaderReady(), true)
  const oldResult = await readWorkspaceDiagram('s1', { path: 'C:\\work\\old.drawio' }, undefined)
  assert.equal(oldResult.value.args[1], 'C:\\work\\old.drawio', 'the legacy host receives a string on fallback')
  const oldStringResult = await readWorkspaceDiagram('s1', 'C:\\work\\old-raw.drawio', undefined)
  assert.equal(oldStringResult.value.args[1], 'C:\\work\\old-raw.drawio', 'a bare string still falls back to the legacy string contract')
  while (run.cleanups.length) run.cleanups.pop()()
  assert.equal(workspaceReaderReady(), false)

  run = applyWithRows(keys => keys.includes('remote:workspaceFiles') && !keys.includes('remote.workspaceFiles'))
  plugin.apply(run.ctx)
  assert.equal(workspaceReaderReady(), true)
  const newResult = await readWorkspaceDiagram('s1', { path: '/work/new.drawio', hostId: 'h' }, undefined)
  assert.deepEqual(newResult.value.args[1], { path: '/work/new.drawio', hostId: 'h' })
  const newStringResult = await readWorkspaceDiagram('s1', 'C:\\work\\new-raw.drawio', undefined)
  assert.deepEqual(newStringResult.value.args[1], { path: 'C:\\work\\new-raw.drawio' }, 'a bare string is lifted into a 0.4 WorkspaceLocation')
  while (run.cleanups.length) run.cleanups.pop()()
  assert.equal(workspaceReaderReady(), false)

  run = applyWithRows(keys => keys.includes('remote:workspaceFiles') || keys.includes('remote.workspaceFiles'))
  plugin.apply(run.ctx)
  assert.equal(workspaceReaderReady(), true)
  const disposers = run.cleanups.splice(0).reverse()
  // The two reader effects were registered first; reverse order puts them last.
  const readerDisposers = disposers.slice(-2)
  for (const fn of disposers.slice(0, -2)) fn()
  readerDisposers[0]()
  assert.equal(workspaceReaderReady(), true, 'removing one alias leaves the other reader alive')
  readerDisposers[1]()
}
assert.equal(workspaceReaderReady(), false, 'all reader registrations release cleanly')
console.log('workspace-files compatibility: 0.4 locations, 0.3 fallback, dual-key registration, clean disposal ok')

// ------------------------------------------------------------- React/jsdom UI
const downloads = []
let lastBlob = null
const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL
URL.createObjectURL = blob => { lastBlob = blob; return 'blob:drawio-test' }
URL.revokeObjectURL = () => {}
const originalAnchorClick = win.HTMLAnchorElement.prototype.click
win.HTMLAnchorElement.prototype.click = function () { downloads.push({ download: this.download, href: this.href }) }
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function settle(ms = 0) {
  await act(async () => { if (ms > 0) await sleep(ms) })
}
async function mount(overrides = {}) {
  const container = win.document.createElement('div')
  win.document.body.appendChild(container)
  const root = createRoot(container)
  const onClose = overrides.onClose ?? (() => { overrides.closed = (overrides.closed ?? 0) + 1 })
  const props = {
    payload: { kind: 'document', xml: docXml },
    title: '架构图.drawio',
    editorUrl: 'https://app.diagrams.net/#Rfixture',
    labels,
    onClose,
    ...overrides,
  }
  await act(async () => { root.render(React.createElement(api.OnlineEditorDialog, props)) })
  return {
    container, root, state: overrides,
    async unmount() { await act(async () => { root.unmount() }); container.remove() },
  }
}
function armFrame(container) {
  const frame = container.querySelector('iframe')
  assert.ok(frame, 'editor iframe exists')
  const frameWindow = frame.contentWindow
  assert.ok(frameWindow, 'iframe window exists')
  const sent = []
  Object.defineProperty(frameWindow, 'postMessage', {
    configurable: true,
    value(data, target) { sent.push({ data, target }) },
  })
  return { frame, frameWindow, sent }
}
async function message(frameWindow, payload, origin = EMBED_ORIGIN, source = frameWindow) {
  const event = new win.MessageEvent('message', { data: typeof payload === 'string' ? payload : JSON.stringify(payload), origin, source })
  await act(async () => { win.dispatchEvent(event) })
}
const button = (container, label) => [...container.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === label)
const textOf = container => container.textContent.replace(/\s+/g, ' ')

// Happy path: init -> load -> autosave -> export -> download; wrong messages ignored.
{
  const view = await mount()
  const { container } = view
  assert.equal(container.querySelector('[role="dialog"]').getAttribute('aria-modal'), 'true')
  assert.match(textOf(container), new RegExp(labels.editorHeading('架构图.drawio').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(textOf(container), /embed\.diagrams\.net/)
  const { frame, frameWindow, sent } = armFrame(container)
  assert.equal(frame.getAttribute('src'), EMBED_URL)
  assert.equal(frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-modals')
  assert.equal(frame.getAttribute('allow'), 'clipboard-write')
  assert.equal(frame.getAttribute('referrerpolicy'), 'no-referrer')
  assert.match(textOf(container), new RegExp(labels.editorLoading().split('…')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.equal(button(container, labels.editorDownload()), undefined, 'no download action before the editor is ready')

  // While still loading the download control is disabled (the button exists only after ready).
  await message(frameWindow, { event: 'init' }, 'https://evil.example')
  await message(frameWindow, { event: 'init' }, EMBED_ORIGIN, win)
  await message(frameWindow, '{bad json')
  assert.equal(sent.length, 0, 'messages from other origins/sources or malformed JSON are ignored')
  await message(frameWindow, { event: 'init' })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].target, EMBED_ORIGIN, 'never posts diagram data with *')
  const load = JSON.parse(sent[0].data)
  assert.equal(load.action, 'load'); assert.equal(load.xml, docXml); assert.equal(load.autosave, 1)
  assert.equal(load.title, '架构图.drawio'); assert.equal(typeof load.dark, 'boolean')
  await message(frameWindow, { event: 'init' })
  assert.equal(sent.length, 1, 'duplicate init does not reload')

  await message(frameWindow, { event: 'load', modelBounds: { width: 100, height: 50 } })
  assert.match(textOf(container), new RegExp(labels.editorReady().split('.')[0]))
  let downloadButton = button(container, labels.editorDownload())
  assert.ok(downloadButton && downloadButton.disabled === false, 'download is enabled after load')
  assert.equal(button(container, labels.editorDownload()).getAttribute('aria-label'), labels.editorDownload())

  await message(frameWindow, { event: 'autosave', xml: docXml.replace('id="0"', 'id="0" edited="1"') })
  assert.match(textOf(container), new RegExp(labels.editorDirty().slice(0, 12)))
  await act(async () => { button(container, labels.editorDownload()).click() })
  assert.equal(sent.length, 2)
  assert.deepEqual(JSON.parse(sent[1].data), { action: 'export', format: 'xml' })
  assert.equal(sent[1].target, EMBED_ORIGIN)
  assert.match(textOf(container), new RegExp(labels.editorExporting().slice(0, 10)))
  assert.equal(button(container, labels.editorDownload()).disabled, true, 'double export disabled while exporting')
  const editedXml = docXml.replace('id="0"', 'id="0" edited="1"')
  await message(frameWindow, { event: 'export', format: 'xml', xml: editedXml })
  assert.equal(downloads.length, 1)
  assert.equal(downloads[0].download, 'diagram-edited.drawio')
  assert.equal(await lastBlob.text(), editedXml)
  assert.match(textOf(container), new RegExp(labels.editorExported().slice(0, 12)))
  assert.equal(button(container, labels.editorDownloadAgain()).disabled, false)

  // Editing again after a successful download becomes dirty again.
  await message(frameWindow, { event: 'autosave', xml: editedXml + ' ' })
  assert.match(textOf(container), new RegExp(labels.editorDirty().slice(0, 12)))
  assert.ok(button(container, labels.editorDownload()), 'dirty after export falls back to Download edited copy')
  await view.unmount()
}
console.log('editor UI happy path: guarded handshake, load, dirty tracking, export, download, re-dirty ok')

// Dirty close confirmation: Escape cancels the confirm, keep editing, discard closes once.
{
  const view = await mount()
  const { container } = view
  const { frameWindow, sent } = armFrame(container)
  await message(frameWindow, { event: 'init' })
  await message(frameWindow, { event: 'load' })
  await message(frameWindow, { event: 'autosave', xml: docXml })
  await act(async () => { button(container, labels.close()).click() })
  assert.ok(container.querySelector('[role="alertdialog"]'), 'dirty close shows confirmation')
  assert.equal(view.container.isConnected, true)
  assert.equal(undefined, view.state.closed)
  await act(async () => { win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  assert.equal(container.querySelector('[role="alertdialog"]'), null, 'Escape cancels confirmation first')
  assert.equal(undefined, view.state.closed)
  await act(async () => { button(container, labels.close()).click() })
  await act(async () => { button(container, labels.editorKeepEditing()).click() })
  assert.equal(container.querySelector('[role="alertdialog"]'), null)
  assert.equal(undefined, view.state.closed)
  await act(async () => { button(container, labels.close()).click() })
  await act(async () => { button(container, labels.editorDiscard()).click() })
  assert.equal(view.state.closed, 1, 'discard closes exactly once')
  assert.ok(sent.length === 1, 'no export was sent by discarding')
  await view.unmount()
}

// Clean close is immediate; no confirmation.
{
  const view = await mount()
  const { container } = view
  armFrame(container)
  await act(async () => { button(container, labels.close()).click() })
  assert.equal(view.state.closed, 1)
  assert.equal(container.querySelector('[role="alertdialog"]'), null)
  await view.unmount()
}

// Export error keeps the editor and edits; a retry succeeds.
{
  const view = await mount()
  const { container } = view
  const { frameWindow, sent } = armFrame(container)
  await message(frameWindow, { event: 'init' })
  await message(frameWindow, { event: 'load' })
  await message(frameWindow, { event: 'autosave', xml: docXml + ' ' })
  await act(async () => { button(container, labels.editorDownload()).click() })
  await message(frameWindow, { event: 'export', error: 'boom' })
  assert.match(textOf(container), new RegExp(labels.editorExportFailed().slice(0, 15)))
  assert.ok(container.querySelector('iframe'), 'editor stays mounted after export failure')
  assert.equal(button(container, labels.editorDownload()).disabled, false, 'can retry download')
  await act(async () => { button(container, labels.editorDownload()).click() })
  assert.equal(sent.filter(call => JSON.parse(call.data).action === 'export').length, 2)
  await message(frameWindow, { event: 'export', xml: docXml + ' ' })
  assert.match(textOf(container), new RegExp(labels.editorExported().slice(0, 12)))
  await view.unmount()
}
console.log('editor UI recovery: discard confirmation, clean close, export failure keeps edits ok')

// Offline -> explicit alert with no doomed iframe; recovery via Retry.
{
  Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: false })
  const view = await mount()
  const { container } = view
  assert.equal(container.querySelector('iframe'), null, 'offline never mounts the remote frame')
  assert.match(textOf(container), new RegExp(labels.editorOfflineTitle().slice(0, 14)))
  assert.match(textOf(container), new RegExp(labels.editorOfflineBody().slice(0, 12)))
  const link = container.querySelector('a[href="https://app.diagrams.net/#Rfixture"]')
  assert.ok(link && link.getAttribute('target') === '_blank' && link.rel.includes('noopener'))
  Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: true })
  await act(async () => { win.dispatchEvent(new win.Event('online')) })
  await act(async () => { button(container, labels.retry()).click() })
  assert.ok(container.querySelector('iframe'), 'Retry after online reloads into the editor')
  const { frameWindow, sent } = armFrame(container)
  await message(frameWindow, { event: 'init' })
  assert.equal(sent.length, 1)
  await view.unmount()
  Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: true })
}

// Slow notice then timeout -> explicit error; Retry gets a fresh frame.
{
  const view = await mount({ timing: { slowAfterMs: 20, readyTimeoutMs: 100, exportTimeoutMs: 25 } })
  const { container } = view
  const first = armFrame(container)
  await settle(35)
  assert.match(textOf(container), new RegExp(labels.editorSlow().slice(0, 20)), 'slow network gets a softer progress hint')
  assert.ok(container.querySelector('iframe'), 'still waiting before hard timeout')
  await settle(90)
  assert.equal(container.querySelector('iframe'), null, 'timed-out frame is removed')
  assert.match(textOf(container), new RegExp(labels.editorTimeoutTitle().slice(0, 15)))
  const retry = button(container, labels.retry())
  await act(async () => { retry.click() })
  const second = armFrame(container)
  assert.notEqual(second.frameWindow, first.frameWindow)
  await message(first.frameWindow, { event: 'init' })
  assert.equal(first.sent.length, 0, 'stale frame cannot initialize the new generation')
  assert.equal(second.sent.length, 0, 'stale frame cannot initialize the new generation')
  await message(second.frameWindow, { event: 'init' })
  await message(second.frameWindow, { event: 'load' })
  assert.match(textOf(container), new RegExp(labels.editorReady().split('.')[0]))
  await view.unmount()
}

// Editor-reported load error -> explicit failure, never a blank frame.
{
  const view = await mount()
  const { container } = view
  const { frameWindow } = armFrame(container)
  await message(frameWindow, { event: 'init' })
  await message(frameWindow, { event: 'load', error: 'Cannot parse diagram' })
  assert.equal(container.querySelector('iframe'), null)
  assert.match(textOf(container), new RegExp(labels.editorFailedTitle().slice(0, 15)))
  assert.ok(button(container, labels.retry()))
  await view.unmount()
}

// Descriptor payload for Mermaid and CSV, including the save-as-XML note.
for (const [format, data] of [['mermaid', 'flowchart LR\n A --> B'], ['csv', 'Step,Owner\nDesign,Ada']]) {
  const view = await mount({ payload: { kind: 'descriptor', format, data }, title: format + ' source' })
  const { container } = view
  const { frameWindow, sent } = armFrame(container)
  await message(frameWindow, { event: 'init' })
  await message(frameWindow, { event: 'load' })
  const load = JSON.parse(sent[0].data)
  assert.deepEqual(load.descriptor, { format, data })
  assert.match(textOf(container), new RegExp(labels.editorDescriptorNote().slice(0, 16)))
  await view.unmount()
}
console.log('editor UI states: offline, slow, timeout, retry isolation, editor error, Mermaid/CSV descriptors ok')

// Saved-diagram turn panel: a presenter's Windows path must reach DSH 0.4 as a
// WorkspaceLocation object, then the panel renders the diagram instead of the
// "cannot read" row the user saw when a bare string was sent. DSH 0.4.1 also
// returns the bytes as a Blob (older clients used a Uint8Array); both forms
// must decode to the same preview.
for (const [contract, payload] of [
  ['DSH 0.4.1 Blob', () => new Blob([docXml])],
  ['legacy Uint8Array', () => new TextEncoder().encode(docXml)],
]) {
  const run = applyWithRows(keys => keys.includes('remote:workspaceFiles') && !keys.includes('remote.workspaceFiles'))
  const filePath = 'D:\\projects\\dsh-drawio-mcp\\diagrams\\功能验证样例.drawio'
  const reads = []
  run.rows.files.readBytes = async (_sessionId, location, options, signal) => {
    reads.push({ location, options, signal })
    if (location === null || typeof location !== 'object' || typeof location.path !== 'string') {
      return { ok: false, error: { code: 'gateway/bad-request' } }
    }
    return {
      ok: true,
      value: {
        absolutePath: location.path,
        version: 'v1',
        offset: 0,
        data: payload(),
        eof: true,
      },
    }
  }
  plugin.apply(run.ctx)
  const container = win.document.createElement('div')
  win.document.body.appendChild(container)
  const savedRoot = createRoot(container)
  await act(async () => {
    savedRoot.render(React.createElement(api.SavedDiagramPanel, {
      path: filePath,
      sessionId: 's1',
      index: 0,
      total: 1,
      labels,
    }))
  })
  await settle(20)
  assert.equal(reads.length >= 1, true, 'the saved panel reads the diagram file (' + contract + ')')
  assert.deepEqual(reads[0].location, { path: filePath }, 'a bare diagram path reaches DSH 0.4 as a WorkspaceLocation')
  assert.ok(textOf(container).includes(labels.title()), 'the panel keeps its title (' + contract + ')')
  assert.equal(textOf(container).includes(labels.fileFailed()), false, 'the read-failure row is gone (' + contract + ')')
  assert.ok(textOf(container).includes(labels.subtitle()), 'the ready row shows the preview subtitle (' + contract + ')')
  await act(async () => { savedRoot.unmount() })
  container.remove()
  while (run.cleanups.length) run.cleanups.pop()()
}
console.log('saved-diagram panel: presenter path reaches 0.4 as a WorkspaceLocation and renders Blob and legacy bytes ok')

// Sidebar document preview body and toolbar action. DSH 0.4.1 hands a Blob to
// both slots; synchronously passing it to TextDecoder used to throw and retire
// the renderer, leaving the Sidebar preview blank. Legacy byte arrays must
// still work.
for (const [contract, payload] of [
  ['DSH 0.4.1 Blob', () => new Blob([docXml])],
  ['legacy Uint8Array', () => new TextEncoder().encode(docXml)],
]) {
  const content = { kind: 'bytes', data: payload() }
  const resourceAddress = 'dsh-resource://file/session/s1/diagrams/arch.drawio'

  const bodyContainer = win.document.createElement('div')
  win.document.body.appendChild(bodyContainer)
  const bodyRoot = createRoot(bodyContainer)
  await act(async () => {
    bodyRoot.render(React.createElement(api.DrawioDocument, { content, resourceAddress }))
  })
  await settle(40)
  const bodyText = textOf(bodyContainer)
  assert.ok(bodyText.includes(previewLabels.loading()), 'sidebar body decodes ' + contract + ' and starts the preview')
  assert.equal(bodyText.includes(previewLabels.failed()), false, 'sidebar body does not show the unsupported document row for ' + contract)
  await act(async () => { bodyRoot.unmount() })
  bodyContainer.remove()

  const actionContainer = win.document.createElement('div')
  win.document.body.appendChild(actionContainer)
  const actionRoot = createRoot(actionContainer)
  await act(async () => {
    actionRoot.render(React.createElement(api.DrawioOpen, { content, resourceAddress }))
  })
  await settle(40)
  const actionLink = actionContainer.querySelector('a')
  assert.ok(actionLink, 'sidebar toolbar renders the open action for ' + contract)
  assert.match(actionLink.getAttribute('href') ?? '', /^https:\/\/app\.diagrams\.net\/#R/, 'sidebar toolbar builds the editor link from ' + contract)
  await act(async () => { actionRoot.unmount() })
  actionContainer.remove()
}
console.log('sidebar preview: body and toolbar decode 0.4.1 Blob and legacy Uint8Array ok')

// A pending Blob read for replaced content must not paint over the new file.
{
  let release
  const pendingBytes = new Promise(resolve => { release = resolve })
  const slowBlob = { size: 1, arrayBuffer: () => pendingBytes }
  const container = win.document.createElement('div')
  win.document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(React.createElement(api.DrawioDocument, {
      content: { kind: 'bytes', data: slowBlob },
      resourceAddress: 'dsh-resource://file/session/s1/diagrams/first.drawio',
    }))
  })
  await act(async () => {
    root.render(React.createElement(api.DrawioDocument, {
      content: { kind: 'bytes', data: new Blob(['<not-a-diagram/>']) },
      resourceAddress: 'dsh-resource://file/session/s1/diagrams/second.drawio',
    }))
  })
  await settle(20)
  assert.ok(textOf(container).includes(previewLabels.failed()), 'replacement content settles on its own unsupported state')
  await act(async () => {
    release(new TextEncoder().encode(docXml).buffer)
    await sleep(0)
  })
  await settle(20)
  assert.ok(textOf(container).includes(previewLabels.failed()), 'a stale Blob read does not overwrite the replacement content')
  await act(async () => { root.unmount() })
  container.remove()
}
console.log('sidebar preview: stale Blob reads are ignored after content replacement')

// Restore globals touched by the download stub.
win.HTMLAnchorElement.prototype.click = originalAnchorClick
URL.createObjectURL = originalCreateObjectURL
URL.revokeObjectURL = originalRevokeObjectURL
console.log('editor tests: all passed')
process.exit(0)
