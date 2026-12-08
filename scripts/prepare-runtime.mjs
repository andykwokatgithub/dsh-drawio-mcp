#!/usr/bin/env node
/**
 * Installs the pinned draw.io MCP server and re-applies the vendored patch.
 *
 * `runtime/node_modules` is deliberately not in git: the lockfile and this
 * script reproduce it on any machine, and `repatch.mjs` is what keeps the two
 * result-text edits from being silently reverted by an install. A plain
 * `npm install` in `runtime/` is not enough — it overwrites the patched files
 * and the server starts telling the model to paste a 3 KB URL into every reply.
 *
 * Run: node scripts/prepare-runtime.mjs
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const runtime = join(root, 'runtime')
const entry = join(runtime, 'node_modules', '@drawio', 'mcp', 'src', 'index.js')
// The lockfile pins tarballs on registry.npmjs.org. Asking npm for that same
// registry keeps the lockfile's URLs from counting as "remote" fetches — npm 12
// refuses those by default, and a contributor whose own default registry is a
// mirror would otherwise hit that refusal during `npm pack`.
const npmArgs = ['ci', '--omit=dev', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org']

// npm is a .cmd shim on Windows, which can only be reached through cmd.exe. Going
// through the shell with an argument list is deprecated (it concatenates without
// escaping), so the command line is spelled out here instead.
const win = process.platform === 'win32'

if (!existsSync(join(runtime, 'package-lock.json'))) {
  console.error('prepare-runtime: runtime/package-lock.json is missing; refusing an unpinned install')
  process.exit(1)
}

// stdout stays clean: `npm pack --json` (and the CI check that parses it) owns
// that stream, so the child's output goes to stderr instead.
const childIo = ['ignore', process.stderr, process.stderr]

// npm exports its own config to lifecycle scripts as `npm_config_*`, so a
// `npm pack --dry-run` runs prepack with `npm_config_dry_run=true`. Inheriting
// that would turn the install below into a no-op and publish a tarball whose
// runtime directory is missing the server. Drop the flags that silence work.
const childEnv = { ...process.env }
delete childEnv.npm_config_dry_run
delete childEnv.npm_config_json

const install = win
  ? spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npm', ...npmArgs], {
      cwd: runtime,
      stdio: childIo,
      env: childEnv,
    })
  : spawnSync('npm', npmArgs, { cwd: runtime, stdio: childIo, env: childEnv })
if (install.status !== 0) {
  console.error('prepare-runtime: npm ci failed in runtime/')
  process.exit(install.status ?? 1)
}

const patch = spawnSync(process.execPath, [join(root, 'scripts', 'repatch.mjs')], {
  cwd: root,
  stdio: childIo,
  env: childEnv,
})
if (patch.status !== 0) {
  console.error('prepare-runtime: repatch failed; the server would run unpatched')
  process.exit(patch.status ?? 1)
}

if (!existsSync(entry)) {
  console.error(`prepare-runtime: ${entry} is missing after the install`)
  process.exit(1)
}
// stderr: `npm pack --json` reserves stdout for its own report.
console.error('prepare-runtime: @drawio/mcp installed and patched')
