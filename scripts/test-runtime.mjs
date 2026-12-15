// Cheap behavioral checks for the Host/config helpers that do not need DSH or
// a draw.io Desktop install. Browser-only rendering still needs a live DSH.
import { strict as assert } from 'node:assert'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const index = await import(pathToFileURL(join(root, 'index.js')))
const normalize = await import(pathToFileURL(join(root, 'runtime', 'normalize-via-cli.mjs')))
const host = await import(pathToFileURL(join(root, 'runtime', 'host-service.mjs')))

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

console.log('runtime checks: config, path containment, configured CLI ok')
