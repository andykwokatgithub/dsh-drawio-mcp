/**
 * Host half of the draw.io bundle.
 *
 * The diagram card is a Client contribution; this Host entry exists so the bundle
 * has an activation row of its own beside the MCP client row — and so it can tell
 * that row where its own vendored runtime lives.
 *
 * `cordis.patch.yml` cannot work this out for itself. A `!!js` expression there
 * sees the profile directory and the plugin context, never the installed package:
 * a profile mounts a bundle under the name it was installed with, which is the
 * local link here, the package name from the registry, and a different name again
 * for a scoped publish. Deriving a path from any of those breaks the moment they
 * disagree — and on Windows a missing `cwd` is reported by `child_process.spawn`
 * as `ENOENT` against `node.exe`, so the failure reads as a missing Node install
 * rather than a missing directory. This module is the only code that knows its
 * own location, so `import.meta.url` is what answers.
 */
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configureDrawioCli } from './runtime/normalize-via-cli.mjs'
import {
  desktopStatus,
  localWorkspaceRoot,
  openFile,
  openInDesktop,
  parseFileAddress,
  renderDiagram,
  resolveAddress,
} from './runtime/host-service.mjs'

const runtimeDir = fileURLToPath(new URL('./runtime/', import.meta.url))
const DEFAULT_BASE_URL = 'https://app.diagrams.net/'
const ASSET_ROUTES = {
  '/drawio/assets/viewer-static.min.js': 'viewer-static.min.js',
  '/drawio/assets/mermaid.min.js': 'mermaid.min.js',
}
const assetCache = new Map()

/** The stdio row starts `node <cwd>/node_modules/@drawio/mcp/src/index.js`. */
const serverEntry = join(runtimeDir, 'node_modules', '@drawio', 'mcp', 'src', 'index.js')

const BODY_LIMIT = 8 * 1024 * 1024

// The native Schemastery schema comes from the DSH installation when available;
// a linked checkout's ordinary import resolution cannot reach that tree. The
// Host process may not carry DSH_INSTALL_DIR (that variable is injected into
// shell tool calls), so try the installation anchors it does carry: its own
// argument paths and the packaged Desktop layout. The Standard Schema fallback
// keeps validation and defaults working outside DSH.
function loadSchemastery() {
  const candidates = []
  if (typeof process.env.DSH_INSTALL_DIR === 'string' && process.env.DSH_INSTALL_DIR !== '') {
    candidates.push(process.env.DSH_INSTALL_DIR)
  }
  if (typeof process.argv[2] === 'string') candidates.push(process.argv[2])
  if (typeof process.argv[1] === 'string') candidates.push(dirname(process.argv[1]))
  if (typeof process.execPath === 'string') {
    const resources = join(dirname(process.execPath), 'resources', 'app.asar', 'dsh')
    candidates.push(resources, join(resources, 'node_modules', '@deepseek-ai', 'dsh'))
  }

  for (const anchor of candidates) {
    try {
      return createRequire(join(anchor, 'package.json'))('@deepseek-ai/schemastery')
    } catch {
      // Try the next installation anchor.
    }
  }
  return undefined
}

const standardConfig = {
  '~standard': {
    version: 1,
    vendor: 'dsh-drawio-mcp',
    validate(value) {
      const raw = value === undefined || value === null ? {} : value

      if (typeof raw !== 'object' || Array.isArray(raw)) {
        return { issues: [{ message: 'config must be an object' }] }
      }

      const issues = []
      if (raw.drawioCli !== undefined && typeof raw.drawioCli !== 'string') {
        issues.push({ message: 'drawioCli must be a string', path: ['drawioCli'] })
      }
      if (raw.baseUrl !== undefined && typeof raw.baseUrl !== 'string') {
        issues.push({ message: 'baseUrl must be a string', path: ['baseUrl'] })
      }
      if (raw.openBrowser !== undefined && typeof raw.openBrowser !== 'boolean') {
        issues.push({ message: 'openBrowser must be a boolean', path: ['openBrowser'] })
      }
      if (issues.length > 0) return { issues }

      return {
        value: {
          drawioCli: raw.drawioCli ?? '',
          baseUrl: raw.baseUrl ?? '',
          ...(raw.openBrowser === undefined ? {} : { openBrowser: raw.openBrowser }),
        },
      }
    },
  },
}

const schemastery = loadSchemastery()

export const Config = schemastery !== undefined && typeof schemastery.object === 'function'
  ? schemastery.object({
      drawioCli: schemastery.string().default(''),
      baseUrl: schemastery.string().default(''),
      openBrowser: schemastery.boolean(),
    })
  : standardConfig

function sendJson(response, status, value)
{
  if (response.writableEnded || response.destroyed) return

  const body = JSON.stringify(value)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  response.end(body)
}

function readBody(request, limit)
{
  return new Promise((resolve, reject) =>
  {
    const chunks = []
    let size = 0
    let settled = false
    const fail = error => {
      if (settled) return
      settled = true
      reject(error)
    }
    const onData = chunk =>
    {
      if (settled) return

      size += chunk.length

      if (size > limit)
      {
        // Reject and let the route answer while the rest is drained. Destroying
        // the request here would tear down the socket before the 413 is sent.
        fail(Object.assign(new Error('body is larger than the route accepts'), { statusCode: 413 }))
        request.removeListener('data', onData)
        request.on('data', () => {})
        request.resume()
        return
      }

      chunks.push(chunk)
    }

    request.on('data', onData)
    request.on('end', () => {
      if (settled) return
      settled = true
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    request.on('error', fail)
    request.on('aborted', () => fail(Object.assign(new Error('the request was aborted'), { statusCode: 400 })))
  })
}

function respondError(response, error)
{
  const status = error !== null && typeof error === 'object' && Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500

  sendJson(response, status, {
    error: error instanceof Error ? error.message : String(error),
  })
}

function ownerOnly(peer, response)
{
  if (peer?.principal?.kind === 'owner') return true

  sendJson(response, 403, { error: 'owner access required' })
  return false
}

function baseUrlOf(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') return DEFAULT_BASE_URL
  return text.endsWith('/') ? text : text + '/'
}

function serveAsset(response, name) {
  let bytes = assetCache.get(name)

  if (bytes === undefined) {
    bytes = readFileSync(join(runtimeDir, 'assets', name))
    assetCache.set(name, bytes)
  }

  response.writeHead(200, {
    'content-type': 'application/javascript; charset=utf-8',
    'cache-control': 'public, max-age=86400',
    'content-length': bytes.length,
  })
  response.end(bytes)
}

export function apply(ctx, config = {})
{
  const options = config !== null && typeof config === 'object' ? config : {}
  const baseUrl = baseUrlOf(options.baseUrl || process.env.DRAWIO_BASE_URL)
  const configuredCli = typeof options.drawioCli === 'string' ? options.drawioCli.trim() : ''
  const openBrowser = typeof options.openBrowser === 'boolean'
    ? options.openBrowser
    : /^(on|true|1|yes)$/i.test(String(process.env.DRAWIO_BROWSER ?? ''))

  configureDrawioCli(configuredCli)

  if (!existsSync(serverEntry)) {
    throw new Error(
      `drawio: the vendored runtime is missing. ${serverEntry} does not exist. ` +
        'Run `npm run prepare-runtime` in the plugin directory, then restart DSH.',
    )
  }
  // Published for `cordis.patch.yml`, which injects it as the MCP row's `cwd`.
  ctx.provide('drawioRuntimeDir', runtimeDir)
  // The MCP row reads the same resolved values as the Host routes, so a
  // configured portable draw.io CLI or a self-hosted editor is not visible to
  // only one half of the bundle.
  const runtimeEnv = {
    DRAWIO_BROWSER: openBrowser ? 'on' : 'off',
    DRAWIO_BASE_URL: baseUrl,
  }
  if (configuredCli !== '') runtimeEnv.DRAWIO_CLI = configuredCli
  ctx.provide('drawioRuntimeEnv', runtimeEnv)

  // The Host routes behind the card's desktop action and the preview's offline
  // fallback. `webServer` is optional: a non-web composition still
  // publishes the runtime and starts the MCP row, and the client simply hides
  // the actions when `/drawio/status` is absent.
  ctx.inject(['webServer'], webCtx =>
  {
    const server = webCtx.webServer

    if (server === undefined || typeof server.register !== 'function') return

    webCtx.effect(() =>
    {
      const disposers = [
        server.register({
          kind: 'exact',
          path: '/drawio/status',
          auth: 'required',
          handler: async (request, response, peer) =>
          {
            if (request.method !== 'GET') return sendJson(response, 405, { error: 'GET only' })
            if (!ownerOnly(peer, response)) return

            try
            {
              sendJson(response, 200, { ...(await desktopStatus()), baseUrl })
            }
            catch (error)
            {
              respondError(response, error)
            }
          },
        }),
        server.register({
          kind: 'exact',
          path: '/drawio/render',
          auth: 'required',
          handler: async (request, response, peer) =>
          {
            if (request.method !== 'POST') return sendJson(response, 405, { error: 'POST only' })
            if (!ownerOnly(peer, response)) return

            try
            {
              const rendered = await renderDiagram(await readBody(request, BODY_LIMIT))
              response.writeHead(200, {
                'content-type': 'image/svg+xml; charset=utf-8',
                'cache-control': 'private, max-age=300',
              })
              response.end(rendered.svg)
            }
            catch (error)
            {
              respondError(response, error)
            }
          },
        }),
        server.register({
          kind: 'exact',
          path: '/drawio/open',
          auth: 'required',
          handler: async (request, response, peer) =>
          {
            if (request.method !== 'POST') return sendJson(response, 405, { error: 'POST only' })
            if (!ownerOnly(peer, response)) return

            try
            {
              await openInDesktop(await readBody(request, BODY_LIMIT))
              sendJson(response, 200, { opened: true })
            }
            catch (error)
            {
              respondError(response, error)
            }
          },
        }),
        server.register({
          kind: 'exact',
          path: '/drawio/open-file',
          auth: 'required',
          handler: async (request, response, peer) =>
          {
            if (request.method !== 'POST') return sendJson(response, 405, { error: 'POST only' })
            if (!ownerOnly(peer, response)) return

            try
            {
              const raw = await readBody(request, 64 * 1024)
              let payload

              try
              {
                payload = JSON.parse(raw)
              }
              catch (error)
              {
                throw Object.assign(new Error('body must be JSON'), { statusCode: 400 })
              }

              const address = payload !== null && typeof payload === 'object' && typeof payload.address === 'string'
                ? payload.address
                : ''
              const workspaceFiles = typeof ctx.get === 'function'
                ? ctx.get('workspaceFiles')
                : ctx.workspaceFiles

              if (workspaceFiles === undefined || typeof workspaceFiles.scopeOf !== 'function')
              {
                throw Object.assign(new Error('workspace files are unavailable'), { statusCode: 503 })
              }

              const parsed = parseFileAddress(address)
              const scope = await workspaceFiles.scopeOf(parsed.sessionId)

              if (scope === undefined)
              {
                throw Object.assign(new Error('no Session matches that file address'), { statusCode: 404 })
              }

              if (parsed.hostId !== undefined)
              {
                throw Object.assign(
                  new Error('draw.io Desktop can only open files on the local computer; this address names an execution host'),
                  { statusCode: 422 },
                )
              }

              // DSH 0.3 exposes scope.workspaceRoot. DSH 0.4 replaced it with
              // scope.roots = [{ host, rootDir }]; only the local binding can be
              // opened by the desktop application installed on this Host.
              const workspaceRoot = localWorkspaceRoot(scope)

              if (workspaceRoot === undefined)
              {
                const remoteOnly = Array.isArray(scope.roots) &&
                  scope.roots.some(binding => binding !== null && typeof binding === "object" &&
                    binding.host !== null && typeof binding.host === "object" && binding.host.kind === "exec-host")

                throw Object.assign(
                  new Error(remoteOnly
                    ? 'draw.io Desktop can only open files on the local computer; this Session uses a remote execution host'
                    : 'this Session has no local workspace root that draw.io Desktop can open'),
                  { statusCode: remoteOnly ? 422 : 404 },
                )
              }

              await openFile(resolveAddress(address, workspaceRoot))
              sendJson(response, 200, { opened: true })
            }
            catch (error)
            {
              respondError(response, error)
            }
          },
        }),
        ...Object.entries(ASSET_ROUTES).map(([path, name]) => server.register({
          kind: 'exact',
          path,
          auth: 'required',
          handler: async (request, response) =>
          {
            if (request.method !== 'GET') return sendJson(response, 405, { error: 'GET only' })

            try
            {
              serveAsset(response, name)
            }
            catch (error)
            {
              respondError(response, error)
            }
          },
        })),
      ]

      return () =>
      {
        for (const dispose of disposers) dispose()
      }
    }, 'drawio: host routes')

  })
}
