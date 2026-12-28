// Cheap behavioral checks for the Host/config helpers that do not need DSH or
// a draw.io Desktop install. Browser-only rendering still needs a live DSH.
import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const index = await import(pathToFileURL(join(root, 'index.js')))
const normalize = await import(pathToFileURL(join(root, 'runtime', 'normalize-via-cli.mjs')))
const host = await import(pathToFileURL(join(root, 'runtime', 'host-service.mjs')))
const saver = await import(pathToFileURL(join(root, 'runtime', 'save-diagram.mjs')))
const exporter = await import(pathToFileURL(join(root, 'runtime', 'export-diagram.mjs')))

const validated = index.Config['~standard'].validate({ baseUrl: 'https://drawio.example.test', openBrowser: true })
assert.equal(validated.value.drawioCli, '')
assert.equal(validated.value.baseUrl, 'https://drawio.example.test')
assert.equal(validated.value.openBrowser, true)
const invalid = index.Config['~standard'].validate({ drawioCli: 42 })
assert.ok(Array.isArray(invalid.issues) && invalid.issues.length > 0)

const workspace = mkdtempSync(join(tmpdir(), 'dsh-drawio-test-'))
const workDir = join(workspace, 'work')
const outsideDir = join(workspace, 'outside')
mkdirSync(workDir)
mkdirSync(outsideDir)
const inside = join(workDir, 'inside.drawio')
const outside = join(outsideDir, 'outside.drawio')
writeFileSync(inside, '<mxfile/>')
writeFileSync(outside, '<mxfile/>')

try {
  const insideAddress = 'dsh-resource://file/session/s1/inside.drawio'
  const resolvedInside = host.resolveAddress(insideAddress, workDir)
  assert.equal(realpathSync(resolvedInside).toLowerCase(), realpathSync(inside).toLowerCase())

  const absolutePath = process.platform === 'win32'
    ? '/' + outside.replace(/\\/g, '/')
    : outside
  const outsideAddress = 'dsh-resource://file/session/s1/' + absolutePath
  assert.throws(
    () => host.resolveAddress(outsideAddress, workDir),
    error => error && error.statusCode === 403,
  )

  // DSH 0.4 replaced WorkspaceFileScope.workspaceRoot with verified
  // { host, rootDir } bindings. Only a local binding may become a local path for
  // draw.io Desktop; a remote execution-host directory must never be used here.
  assert.equal(host.localWorkspaceRoot({ workspaceRoot: workDir }), workDir, 'DSH 0.3 workspaceRoot still resolves')
  assert.equal(host.localWorkspaceRoot({ sessionId: 's1', roots: [{ host: { kind: 'local' }, rootDir: workDir }] }), workDir, 'DSH 0.4 local binding resolves')
  assert.equal(host.localWorkspaceRoot({ sessionId: 's1', roots: [{ host: { kind: 'exec-host', id: 'dev-01' }, rootDir: workDir }] }), undefined, 'remote binding is not a local root')
  assert.equal(host.localWorkspaceRoot({ sessionId: 's1', roots: [] }), undefined)
  assert.equal(host.localWorkspaceRoot(null), undefined)
  assert.equal(host.parseFileAddress(insideAddress).hostId, undefined)
  const withHost = host.parseFileAddress(insideAddress + '?host=dev-01')
  assert.equal(withHost.sessionId, 's1')
  assert.equal(withHost.hostId, 'dev-01')
} finally {
  normalize.configureDrawioCli('')
  rmSync(workspace, { recursive: true, force: true })
}

// The temp root was removed above; create a fresh one for the CLI check.
const cliRoot = mkdtempSync(join(tmpdir(), 'dsh-drawio-cli-'))
const cli = join(cliRoot, 'drawio')
writeFileSync(cli, '')
try {
  normalize.configureDrawioCli(cli)
  assert.equal(normalize.findDrawioCli(), cli)
} finally {
  normalize.configureDrawioCli('')
  rmSync(cliRoot, { recursive: true, force: true })
}

// Saving: an unchanged replace reports which page it left alone, and repeated
// writes inside one second keep every backup distinct (the old second-only
// stamp overwrote the first backup and lost the original state).
const saveRoot = mkdtempSync(join(tmpdir(), 'dsh-drawio-save-'))
try {
  const file = join(saveRoot, 'doc.drawio')
  const modelA = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>' +
    '<mxCell id="2" value="A" vertex="1" parent="1"><mxGeometry x="10" y="10" width="60" height="30" as="geometry"/></mxCell></root></mxGraphModel>'
  const modelB = modelA.replace('x="10"', 'x="20"')
  const modelC = modelA.replace('x="10"', 'x="30"')

  const created = await saver.saveDiagram({ filePath: file, content: modelA, mode: 'create', page: 'Main' })
  assert.equal(created.wrote, true)
  assert.equal(created.pageName, 'Main')

  const unchanged = await saver.saveDiagram({ filePath: file, content: modelA, mode: 'replace', page: 'Main' })
  assert.equal(unchanged.skipped, true)
  assert.equal(unchanged.wrote, false)
  assert.equal(unchanged.pageIndex, 0)
  assert.equal(unchanged.pageName, 'Main')
  assert.ok(!('Page ' + unchanged.pageIndex).includes('undefined'))

  const second = await saver.saveDiagram({ filePath: file, content: modelB, mode: 'replace', page: 'Main' })
  const third = await saver.saveDiagram({ filePath: file, content: modelC, mode: 'replace', page: 'Main' })
  assert.equal(second.wrote, true)
  assert.equal(third.wrote, true)
  assert.notEqual(second.backup, third.backup)

  const backups = readdirSync(saveRoot).filter(name => name.includes('.bak-')).sort()
  assert.equal(backups.length, 2)
  assert.ok(backups.every(name => /\.bak-\d{17}(-\d+)?$/.test(name)))
  const contents = backups.map(name => readFileSync(join(saveRoot, name), 'utf8'))
  assert.ok(contents.some(text => text.includes('x="10"')), 'the first backup must keep the original state')
  assert.ok(contents.some(text => text.includes('x="20"')), 'the second backup must keep the intermediate state')
} finally {
  rmSync(saveRoot, { recursive: true, force: true })
}

// A single-format export to a directory that does not exist yet still reads
// the trailing separator as "directory", not as part of a file name.
{
  const exportRoot = join(tmpdir(), 'dsh-drawio-review-export-path')
  const source = join(exportRoot, 'sample.drawio')
  assert.equal(
    exporter.outputPath(source, 'svg', join(exportRoot, 'new-out') + sep, false),
    join(exportRoot, 'new-out', 'sample.svg'),
  )
  assert.equal(
    exporter.outputPath(source, 'svg', join(exportRoot, 'named.svg'), false),
    join(exportRoot, 'named.svg'),
  )
}

// Host routes: an over-limit body gets a real 413 response instead of a torn-down
// socket; /drawio/open-file resolves both the 0.3 and 0.4 workspace scope shapes
// and refuses execution-host addresses before touching the desktop launcher.
{
  const routes = new Map()
  const openRoot = mkdtempSync(join(tmpdir(), 'dsh-drawio-open-'))
  const openTarget = join(openRoot, 'sidebar.drawio')
  writeFileSync(openTarget, '<mxfile><diagram id="p" name="P"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>')
  const scopes = []
  const workspaceFiles = {
    async scopeOf(sessionId) {
      scopes.push(sessionId)
      if (sessionId === 's-new') return { sessionId, roots: [{ host: { kind: 'local' }, rootDir: openRoot }] }
      if (sessionId === 's-old') return { workspaceRoot: openRoot }
      if (sessionId === 's-remote') return { sessionId, roots: [{ host: { kind: 'exec-host', id: 'dev-01' }, rootDir: openRoot }] }
      return undefined
    },
  }
  index.apply({
    provide() {},
    get(name) { return name === 'workspaceFiles' ? workspaceFiles : undefined },
    effect(fn) { const dispose = fn(); return () => { if (typeof dispose === 'function') dispose() } },
    inject(keys, callback) {
      if (!keys.includes('webServer')) return
      let dispose
      callback({
        webServer: {
          register(route) {
            routes.set(route.path, route)
            return () => routes.delete(route.path)
          },
        },
        effect(fn) { dispose = fn(); return () => { if (typeof dispose === 'function') dispose() } },
      })
    },
  }, { baseUrl: '', drawioCli: process.execPath })

  const server = createServer((request, response) => {
    const route = routes.get(String(request.url).split('?')[0])
    if (route === undefined) {
      response.statusCode = 404
      response.end()
      return
    }
    Promise.resolve(route.handler(request, response, { principal: { kind: 'owner' } })).catch(error => {
      response.statusCode = 500
      response.end(String(error))
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const port = server.address().port
    const body = 'x'.repeat(8 * 1024 * 1024 + 128)
    const response = await fetch('http://127.0.0.1:' + port + '/drawio/render', {
      method: 'POST',
      headers: { 'content-type': 'application/xml;charset=utf-8' },
      body,
    })
    assert.equal(response.status, 413)
    const payload = await response.json()
    assert.match(String(payload.error), /larger than the route accepts/)

    const openAddress = async (address) => fetch('http://127.0.0.1:' + port + '/drawio/open-file', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address }),
    })

    // Regression for DSH 0.4.0-rc.1: the old handler read scope.workspaceRoot,
    // which is gone in 0.4, so scope.workspaceRoot was undefined and resolve()
    // threw before draw.io was ever launched.
    const modern = await openAddress('dsh-resource://file/session/s-new/sidebar.drawio')
    assert.equal(modern.status, 200)
    assert.deepEqual(await modern.json(), { opened: true })
    assert.equal(scopes.includes('s-new'), true)

    // DSH 0.3 hosts still use the old scope shape.
    const legacy = await openAddress('dsh-resource://file/session/s-old/sidebar.drawio')
    assert.equal(legacy.status, 200)
    assert.deepEqual(await legacy.json(), { opened: true })

    // A remote execution-host path is not a local desktop path, even when its
    // spelling happens to exist on this machine.
    const remote = await openAddress('dsh-resource://file/session/s-remote/sidebar.drawio')
    assert.equal(remote.status, 422)
    assert.match(String((await remote.json()).error), /only open files on the local computer/)

    // The 0.4 address may carry ?host=<execution-host-id>; never ignore it and
    // mistakenly open the same local path for a remote Session.
    const hosted = await openAddress('dsh-resource://file/session/s-new/sidebar.drawio?host=dev-01')
    assert.equal(hosted.status, 422)
    assert.match(String((await hosted.json()).error), /execution host/)

    const unknown = await openAddress('dsh-resource://file/session/s-missing/sidebar.drawio')
    assert.equal(unknown.status, 404)
    assert.match(String((await unknown.json()).error), /no Session/)
  } finally {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
    await new Promise(resolve => setTimeout(resolve, 150))
    rmSync(openRoot, { recursive: true, force: true })
  }
}

console.log('runtime checks: config, path containment, configured CLI, save/backup, export path, 413, open-file 0.3/0.4 scopes ok')
