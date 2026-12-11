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
import { registerPdfRoute } from './runtime/pdf-route.mjs'

const runtimeDir = fileURLToPath(new URL('./runtime/', import.meta.url))

/** The stdio row starts `node <cwd>/node_modules/@drawio/mcp/src/index.js`. */
const serverEntry = join(runtimeDir, 'node_modules', '@drawio', 'mcp', 'src', 'index.js')

export function apply(ctx) {
  if (!existsSync(serverEntry)) {
    throw new Error(
      `drawio: the vendored runtime is missing. ${serverEntry} does not exist. ` +
        'Run `npm run prepare-runtime` in the plugin directory, then restart DSH.',
    )
  }
  // Published for `cordis.patch.yml`, which injects it as the MCP row's `cwd`.
  ctx.provide('drawioRuntimeDir', runtimeDir)

  // The PDF button is the one Client feature that cannot live in the page: a
  // browser has no way to write a PDF file, and the renderer that can is the
  // draw.io CLI this Host already knows how to find. The route answers whether
  // that CLI is installed and, when it is, turns one diagram page into a PDF.
  // Without a Web server (a headless profile) there is nothing to serve, and
  // the Client keeps its own print dialog.
  ctx.inject(['webServer'], webCtx => {
    webCtx.effect(() => {
      // A route that cannot be claimed must not take the draw.io tools down
      // with it: the Client reads the missing route as "print instead".
      try {
        return registerPdfRoute(webCtx.webServer)
      } catch (error) {
        console.error('drawio: the PDF route was not registered:', error)
        return () => {}
      }
    }, 'drawio: PDF route')
  })
}
