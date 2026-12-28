// Host-side helpers for the P2 routes: is Desktop available, render a page
// without the CDN, and hand a diagram to the desktop editor.
//
// The routes themselves live in index.js; this module is pure enough to test
// from Node. Three boundaries matter:
//
//   - render accepts diagram XML, never a path, and writes only generated temp
//     files. The CLI's own output is the page, so the client's offline fallback
//     is the same renderer that produced every exported file.
//   - open accepts diagram XML too, writes a scratch copy under the plugin's own
//     cache, and launches draw.io Desktop against that copy. No arbitrary path
//     from the page ever reaches `spawn`.
//   - both are CLI-bound and report 503 when Desktop is absent, which is what
//     lets the client hide the action instead of offering a dead button.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { drawioVersion, findDrawioCli, runDrawio } from "./normalize-via-cli.mjs";

const MAX_XML_BYTES = 8 * 1024 * 1024;
const MAX_OPEN_BYTES = 4 * 1024 * 1024;
const RENDER_KEEP = 40;
const OPEN_KEEP = 20;
const inflight = new Map();

/**
 * Whether a desktop draw.io CLI is installed, and its version. Cheap enough to
 * fetch once per client; the version comes from the CLI's own `-V`.
 *
 * @returns {Promise<{available: boolean, version?: string}>}
 */
export async function desktopStatus()
{
  const cli = findDrawioCli();

  if (!cli)
  {
    return { available: false };
  }

  const version = await drawioVersion();

  return { available: true, version: version || "" };
}

/**
 * One page of diagram XML rendered by the desktop CLI to SVG. Identical XML and
 * CLI version reuse the cached SVG, so a fallback costs one render per page.
 *
 * @param {string} xml - mxGraphModel or mxfile
 * @returns {Promise<{svg: string, cached: boolean}>}
 */
export async function renderDiagram(xml)
{
  assertXml(xml, MAX_XML_BYTES);

  const cli = findDrawioCli();

  if (!cli)
  {
    throw serviceError(503, "draw.io Desktop is not installed");
  }

  const version = await drawioVersion();
  const key = createHash("sha256").update(xml).update("\0").update(version).digest("hex");
  const file = join(cacheDir("render"), key + ".svg");

  if (existsSync(file))
  {
    try
    {
      const svg = readFileSync(file, "utf8");

      if (svg.includes("<svg"))
      {
        return { svg, cached: true };
      }
    }
    catch (error)
    {
      // A torn cache entry is retried below.
    }
  }

  if (inflight.has(key))
  {
    return inflight.get(key);
  }

  const job = renderOnce(cli, xml, file).finally(function()
  {
    inflight.delete(key);
  });

  inflight.set(key, job);

  return job;
}

/**
 * Writes a scratch copy and launches it with draw.io Desktop. The copy is
 * deliberately not the user's file: the card has no path, and the desktop can
 * Save As where the user wants. Launching uses the default profile, so an open
 * draw.io window receives the file instead of a second instance.
 *
 * @param {string} xml
 * @returns {Promise<{opened: true}>}
 */
export async function openInDesktop(xml)
{
  assertXml(xml, MAX_OPEN_BYTES);

  const cli = findDrawioCli();

  if (!cli)
  {
    throw serviceError(503, "draw.io Desktop is not installed");
  }

  const dir = cacheDir("open");
  const file = join(dir, "diagram-" + new Date().toISOString().replace(/[:.]/g, "-") +
    "-" + Math.random().toString(36).slice(2, 8) + ".drawio");

  writeFileSync(file, xml, "utf8");

  await launch(cli, file);
  prune(dir, OPEN_KEEP, file);

  return { opened: true };
}

/**
 * Opens one existing file in draw.io Desktop. The caller has already resolved
 * the file from a Session-scoped address and confined it to that workspace;
 * this function adds the file-type check and the CLI availability check.
 *
 * @param {string} filePath - absolute path to an existing .drawio/.xml file
 * @returns {Promise<{opened: true}>}
 */
export async function openFile(filePath)
{
  if (typeof filePath !== "string" || filePath.trim() === "")
  {
    throw serviceError(400, "a file path is required");
  }

  const file = resolve(filePath);

  if (!existsSync(file) || !statSync(file).isFile())
  {
    throw serviceError(404, "file not found");
  }

  if (!/\.(drawio|xml)$/i.test(file))
  {
    throw serviceError(400, "only .drawio and .xml files can be opened in draw.io");
  }

  const cli = findDrawioCli();

  if (!cli)
  {
    throw serviceError(503, "draw.io Desktop is not installed");
  }

  await launch(cli, file);

  return { opened: true };
}

/**
 * Reads the `file/session/<id>/<path>` part of a resource address. Absolute
 * paths keep their leading slash (Windows then loses the one before the drive
 * letter); relative paths are resolved against the Session's workspace root by
 * resolveAddress().
 *
 * @param {string} address
 * @returns {{sessionId: string, path: string, absolute: boolean}}
 */
export function parseFileAddress(address)
{
  const text = typeof address === "string" ? address : "";

  if (!text.startsWith("dsh-resource://"))
  {
    throw serviceError(400, "a dsh-resource file address is required");
  }

  let url;

  try
  {
    url = new URL(text);
  }
  catch (error)
  {
    throw serviceError(400, "the resource address is not a valid URL");
  }

  if (url.protocol !== "dsh-resource:" || url.hostname.toLowerCase() !== "file")
  {
    throw serviceError(400, "only dsh-resource://file addresses are supported");
  }

  const prefix = "/session/";

  if (!url.pathname.startsWith(prefix))
  {
    throw serviceError(400, "only Session-scoped file addresses are supported");
  }

  const rest = url.pathname.slice(prefix.length);
  const slash = rest.indexOf("/");

  if (slash <= 0)
  {
    throw serviceError(400, "the resource address carries no file path");
  }

  const sessionId = decodeURIComponent(rest.slice(0, slash));
  let pathPart = decodeURIComponent(rest.slice(slash + 1));

  if (process.platform === "win32" && /^\/[A-Za-z]:\//.test(pathPart))
  {
    pathPart = pathPart.slice(1);
  }

  return {
    sessionId,
    path: pathPart,
    absolute: pathPart.startsWith("/") || /^[A-Za-z]:[\\/]/.test(pathPart),
    hostId: url.searchParams.get("host") ?? undefined,
  };
}

/**
 * The local filesystem root authorized for a Session's workspace file scope.
 *
 * DSH 0.3 returned `{ workspaceRoot }`. DSH 0.4 returns
 * `{ sessionId, roots: [{ host, rootDir }] }`, where `host` is either
 * `{ kind: "local" }` or an execution host. draw.io Desktop is a local GUI
 * application, so a scope containing only a remote execution host has no local
 * root to open and returns undefined.
 *
 * @param {{workspaceRoot?: string, roots?: Array<{host?: {kind?: string}, rootDir?: string}>}|null|undefined} scope
 * @returns {string|undefined}
 */
export function localWorkspaceRoot(scope)
{
  if (scope === null || typeof scope !== "object")
  {
    return undefined;
  }

  // DSH 0.3 shape, kept for the supported older hosts.
  if (typeof scope.workspaceRoot === "string" && scope.workspaceRoot !== "")
  {
    return scope.workspaceRoot;
  }

  // DSH 0.4 shape. A Session normally has one root binding; take the verified
  // local binding only, never a remote host's directory as a local path.
  if (Array.isArray(scope.roots))
  {
    const local = scope.roots.find(binding =>
      binding !== null && typeof binding === "object" &&
      binding.host !== null && typeof binding.host === "object" &&
      binding.host.kind === "local" &&
      typeof binding.rootDir === "string" && binding.rootDir !== "");

    if (local !== undefined)
    {
      return local.rootDir;
    }
  }

  return undefined;
}

/**
 * The absolute file a Session-scoped address names, confined to that
 * Session's workspace. A relative path is joined to the root; an absolute one
 * must still be inside it, so a page cannot hand the Host an arbitrary path.
 *
 * @param {string} address
 * @param {string} workspaceRoot
 * @returns {string}
 */
export function resolveAddress(address, workspaceRoot)
{
  const parsed = parseFileAddress(address);
  let root = resolve(workspaceRoot);
  let target = parsed.absolute ? resolve(parsed.path) : resolve(root, parsed.path);

  // A symlink inside the workspace must not be a door out of it.
  try { root = realpathSync(root); } catch (error) { /* the root is validated by scopeOf */ }
  try { target = realpathSync(target); } catch (error) { /* missing target: openFile reports 404 */ }

  const comparableRoot = process.platform === "win32" ? root.toLowerCase() : root;
  const comparableTarget = process.platform === "win32" ? target.toLowerCase() : target;
  const inside = comparableTarget === comparableRoot ||
    comparableTarget.startsWith(comparableRoot.endsWith(sep) ? comparableRoot : comparableRoot + sep);

  if (!inside)
  {
    throw serviceError(403, "the file is outside this Session's workspace");
  }

  return target;
}

/** Launches one file with the user's Desktop instance (default profile). */
async function launch(cli, file)
{
  const child = spawn(cli, [file], {
    detached: true,
    // `windowsHide: false` matters here: this launches the GUI, not an export.
    windowsHide: false,
    stdio: "ignore",
  });

  await new Promise(function(resolveSpawn, rejectSpawn)
  {
    child.once("spawn", resolveSpawn);
    child.once("error", rejectSpawn);
  }).catch(function(error)
  {
    throw serviceError(502, "could not launch draw.io Desktop: " +
      (error instanceof Error ? error.message : String(error)));
  });

  child.unref();
}

async function renderOnce(cli, xml, cachedFile)
{
  const dir = cacheDir("render");
  const stamp = process.pid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  const input = join(dir, "in-" + stamp + ".drawio");
  const output = join(dir, "out-" + stamp + ".svg");

  try
  {
    writeFileSync(input, xml, "utf8");
    await runDrawio(["-x", "-f", "svg", "--embed-svg-fonts", "true", "--theme", "auto", "-o", output, input]);

    const svg = readFileSync(output, "utf8");

    if (!svg.includes("<svg"))
    {
      throw serviceError(502, "the draw.io CLI produced no SVG");
    }

    try
    {
      writeFileSync(cachedFile, svg, "utf8");
      prune(dir, RENDER_KEEP, cachedFile);
    }
    catch (error)
    {
      // The render stands; only the next fallback pays for it again.
    }

    return { svg, cached: false };
  }
  finally
  {
    for (const file of [input, output])
    {
      try { unlinkSync(file); } catch (error) { /* already gone */ }
    }
  }
}

function assertXml(xml, maxBytes)
{
  if (typeof xml !== "string" || xml.trim() === "")
  {
    throw serviceError(400, "diagram XML is required");
  }

  if (!xml.trim().startsWith("<"))
  {
    throw serviceError(400, "body must be diagram XML");
  }

  if (Buffer.byteLength(xml, "utf8") > maxBytes)
  {
    throw serviceError(413, "diagram XML is larger than " + Math.round(maxBytes / 1024 / 1024) + " MB");
  }
}

/** The plugin's own cache root, outside the workspace and the runtime. */
function cacheDir(kind)
{
  let base;

  if (process.env.XDG_CACHE_HOME)
  {
    base = process.env.XDG_CACHE_HOME;
  }
  else if (platform() === "win32")
  {
    base = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
  }
  else if (platform() === "darwin")
  {
    base = join(homedir(), "Library", "Caches");
  }
  else
  {
    base = join(homedir(), ".cache");
  }

  const dir = join(base, "dsh-drawio-mcp", "host", kind);
  mkdirSync(dir, { recursive: true });

  return dir;
}

/** Keep the newest `keep` files, never the one just written. */
function prune(dir, keep, current)
{
  let names;

  try
  {
    names = readdirSync(dir);
  }
  catch (error)
  {
    return;
  }

  const entries = [];

  for (const name of names)
  {
    if (name === current.split(/[\\/]/).pop())
    {
      continue;
    }

    try
    {
      entries.push({ path: join(dir, name), mtime: statSync(join(dir, name)).mtimeMs });
    }
    catch (error)
    {
      // Gone between readdir and stat.
    }
  }

  entries.sort(function(left, right) { return right.mtime - left.mtime; });

  for (const entry of entries.slice(keep))
  {
    try { unlinkSync(entry.path); } catch (error) { /* in use */ }
  }
}

function serviceError(status, message)
{
  const error = new Error(message);
  error.statusCode = status;

  return error;
}
