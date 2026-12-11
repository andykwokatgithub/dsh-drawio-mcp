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
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  desktopStatus,
  openFile,
  openInDesktop,
  parseFileAddress,
  renderDiagram,
  resolveAddress,
} from './runtime/host-service.mjs'

const runtimeDir = fileURLToPath(new URL('./runtime/', import.meta.url))

/** The stdio row starts `node <cwd>/node_modules/@drawio/mcp/src/index.js`. */
const serverEntry = join(runtimeDir, 'node_modules', '@drawio', 'mcp', 'src', 'index.js')

const BODY_LIMIT = 8 * 1024 * 1024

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

    request.on('data', chunk =>
    {
      size += chunk.length

      if (size > limit)
      {
        reject(Object.assign(new Error('body is larger than the route accepts'), { statusCode: 413 }))
        request.destroy()
        return
      }

      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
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

export function apply(ctx) {
  if (!existsSync(serverEntry)) {
    throw new Error(
      `drawio: the vendored runtime is missing. ${serverEntry} does not exist. ` +
        'Run `npm run prepare-runtime` in the plugin directory, then restart DSH.',
    )
  }
  // Published for `cordis.patch.yml`, which injects it as the MCP row's `cwd`.
  ctx.provide('drawioRuntimeDir', runtimeDir)

  // The Host routes behind the card's desktop action and the preview's offline
  // fallback. `webServer` is optional: a non-web composition still
  // publishes the runtime and starts the MCP row, and the client simply hides
  // the actions when `/drawio/status` is absent.
  ctx.inject(['webServer'], webCtx =>
  {
    const server = webCtx.webServer

    if (server === undefined || typeof server.register !== 'function') return

    // Set when the workspace-files service is present, so the client knows the
    // Sidebar's real-file action can be offered as well as the card's XML one.
    let filesAvailable = false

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
              sendJson(response, 200, { ...(await desktopStatus()), files: filesAvailable })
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
      ]

      return () =>
      {
        for (const dispose of disposers) dispose()
      }
    }, 'drawio: host routes')

    // The real-file action needs the workspace-files service to resolve the
    // Sidebar's address. It registers separately so a composition without that
    // service still gets status, render and the card's XML actions.
    webCtx.inject(['workspaceFiles'], fileCtx =>
    {
      filesAvailable = true

      fileCtx.effect(() => server.register({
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
            const parsed = parseFileAddress(address)
            const scope = await fileCtx.workspaceFiles.scopeOf(parsed.sessionId)

            if (scope === undefined)
            {
              throw Object.assign(new Error('no Session matches that file address'), { statusCode: 404 })
            }

            await openFile(resolveAddress(address, scope.workspaceRoot))
            sendJson(response, 200, { opened: true })
          }
          catch (error)
          {
            respondError(response, error)
          }
        },
      }), 'drawio: open file route')
    })
  })
}
