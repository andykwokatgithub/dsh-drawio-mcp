// Mermaid / CSV → draw.io XML, through the draw.io desktop CLI.
//
// The stock tools hand the browser a #create={"type":"mermaid"|"csv"} link:
// that is a recipe draw.io converts in the browser, not a diagram. A preview
// that wants a thumbnail before that conversion happens therefore needs a
// renderer of its own — the plugin used to load Mermaid from a CDN, which
// brought a second parser, a second theme and a version that drifts from the
// one draw.io uses.
//
// The desktop build of draw.io ships the same converter (its `-x -f xml`
// export runs EditorUi.isMermaidElkFlowchart and the same Mermaid parser the
// editor does), so it can perform that conversion once, here. The tools then
// emit the #R XML link the preview already knows how to draw, and the editor
// opens a real document instead of a conversion instruction.
//
// Everything in this module is best-effort. No CLI, a failed conversion or a
// timeout all return null, and the caller keeps the stock #create= URL: the
// diagram still opens in draw.io, the preview falls back to its Mermaid path.
//
// Environment:
//   DRAWIO_CLI              explicit path to the draw.io executable
//   DRAWIO_NORMALIZE        off|none|0|false disables the conversion
//   DRAWIO_CLI_TIMEOUT_MS   conversion timeout (default 90000)

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const DISABLED = /^(off|none|0|false)$/i;
const TIMEOUT_MS = Number(process.env.DRAWIO_CLI_TIMEOUT_MS) > 0
  ? Number(process.env.DRAWIO_CLI_TIMEOUT_MS)
  : 90000;

// One conversion at a time would be enough (the tools are called one after
// another), but a retry of the same source must not start a second Electron:
// keyed by the source, so the second caller awaits the first result.
const inFlight = new Map();
let cliPath;
let configuredCli = "";

/**
 * Sets the CLI path supplied by the Host plugin's configuration. An empty
 * value clears the override, so the ordinary environment and install
 * candidates remain available.
 *
 * @param {string} [path]
 */
export function configureDrawioCli(path)
{
  const next = typeof path === "string" ? path.trim() : "";

  if (next === configuredCli)
  {
    return;
  }

  configuredCli = next;
  // A configured override changes which executable wins; also forget the
  // previously discovered path so the next call can re-probe the candidates.
  cliPath = undefined;
}

/** Whether DRAWIO_NORMALIZE turned the conversion off. */
export function normalizeDisabled()
{
  return DISABLED.test(process.env.DRAWIO_NORMALIZE || "");
}

/**
 * The draw.io executable, or null. Candidates in order: the Host plugin's
 * configured path, DRAWIO_CLI, the platform's usual install locations, then
 * the PATH.
 *
 * @returns {string|null}
 */
export function findDrawioCli()
{
  // A missing CLI is deliberately not cached: a Desktop installed while the
  // server is running has to be found by the next call, not by a restart.
  // A found path is re-checked for the same reason at the other end — an
  // uninstall or a moved install must not keep handing out a dead path.
  if (cliPath !== undefined && cliPath !== null && isExecutable(cliPath))
  {
    return cliPath;
  }

  if (cliPath !== undefined)
  {
    cliPath = undefined;
  }

  const candidates = [];

  if (configuredCli)
  {
    candidates.push(configuredCli);
  }

  if (process.env.DRAWIO_CLI)
  {
    candidates.push(process.env.DRAWIO_CLI);
  }

  if (process.platform === "win32")
  {
    const bases = [
      process.env.ProgramFiles,
      process.env["ProgramFiles(x86)"],
      process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Programs") : null,
    ];
    const names = ["draw.io.exe", "drawio.exe"];

    for (const base of bases)
    {
      if (base)
      {
        for (const name of names)
        {
          candidates.push(join(base, "draw.io", name));
        }
      }
    }

    candidates.push(...names);
  }
  else if (process.platform === "darwin")
  {
    candidates.push(
      "/Applications/draw.io.app/Contents/MacOS/draw.io",
      "/Applications/drawio.app/Contents/MacOS/drawio",
      "drawio",
      "draw.io",
    );
  }
  else
  {
    candidates.push(
      "/usr/bin/drawio",
      "/usr/local/bin/drawio",
      "/opt/drawio/drawio",
      "/snap/bin/drawio",
      "drawio",
      "draw.io",
    );
  }

  cliPath = candidates.find(isExecutable) ?? null;

  return cliPath;
}

function isExecutable(candidate)
{
  if (!candidate)
  {
    return false;
  }

  // A bare name is a PATH lookup: every directory on PATH is probed, because
  // existsSync("drawio") would resolve against the process working directory.
  if (!candidate.includes("/") && !candidate.includes("\\"))
  {
    const dirs = (process.env.PATH || "").split(delimiter);

    return dirs.some(function(dir) { return dir && existsSync(join(dir, candidate)); });
  }

  return existsSync(candidate);
}

function cacheDir()
{
  const dir = join(tmpdir(), "dsh-drawio-mcp-normalize");

  try
  {
    mkdirSync(dir, { recursive: true });
  }
  catch (error)
  {
    return null;
  }

  return dir;
}

function cacheKey(exe, version, type, text)
{
  // The version is part of the key: upgrading draw.io changes what Mermaid
  // compiles to, and a cache that ignores that keeps serving the old diagram.
  return createHash("sha256")
    .update(exe).update("\0").update(version).update("\0")
    .update(type).update("\0").update(text)
    .digest("hex");
}

let versionPromise;
let versionExe;

/**
 * The CLI's version string, or "" when it cannot be read. Cached per
 * executable: a Desktop installed while the server runs is re-probed instead
 * of answered from a stale cache.
 *
 * @returns {Promise<string>}
 */
export function drawioVersion()
{
  const exe = findDrawioCli();

  // The version belongs to the executable that answered it. An empty answer
  // cached before Desktop was installed must not outlive the install.
  if (versionPromise !== undefined && versionExe === exe)
  {
    return versionPromise;
  }

  versionExe = exe;
  versionPromise = exe === null
    ? Promise.resolve("")
    : runCapture(exe, ["-V"], 15000).then(
        text => text.trim().split(/\r?\n/)[0] || "",
        () => "",
      );

  return versionPromise;
}

let helpPromise;
let helpExe;

/**
 * The CLI's own `--help` text, or "" when it cannot be read. Cached per
 * executable for the same reason the version is: an install must not be
 * answered from a stale probe.
 *
 * @returns {Promise<string>}
 */
export function drawioHelp()
{
  const exe = findDrawioCli();

  if (helpPromise !== undefined && helpExe === exe)
  {
    return helpPromise;
  }

  helpExe = exe;
  helpPromise = exe === null
    ? Promise.resolve("")
    : runCapture(exe, ["--help"], 20000).catch(() => "");

  return helpPromise;
}

/**
 * Whether the installed CLI's help lists one option. `null` means the help
 * could not be read, which is the caller's cue to let the CLI answer instead
 * of refusing an option that may exist.
 *
 * @param {string} flag - the long form, e.g. "--crop"
 * @returns {Promise<boolean|null>}
 */
export async function drawioSupports(flag)
{
  const help = await drawioHelp();

  if (help === "")
  {
    return null;
  }

  return help.includes(flag);
}

function runCapture(exe, args, timeoutMs)
{
  return new Promise(function(resolve, reject)
  {
    let child;

    try
    {
      child = spawn(exe, args, {
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
        cwd: tmpdir(),
      });
    }
    catch (error)
    {
      reject(error);
      return;
    }

    let text = "";
    let settled = false;

    const timer = setTimeout(function()
    {
      if (settled)
      {
        return;
      }

      settled = true;
      killTree(child);
      reject(new Error("timed out after " + timeoutMs + " ms"));
    }, timeoutMs);

    child.stdout.on("data", function(chunk) { text += chunk.toString(); });
    child.on("error", function(error)
    {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", function(code)
    {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code === 0) resolve(text);
      else reject(new Error("draw.io exited with code " + code));
    });
  });
}

/**
 * Converts Mermaid or CSV source to the mxGraphModel XML of the diagram
 * draw.io builds from it.
 *
 * @param {string} text - the tool's diagram source
 * @param {"mermaid"|"csv"} type
 * @returns {Promise<{xml: string, cached: boolean}|null>}
 */
export async function normalizeToXml(text, type)
{
  if (type !== "mermaid" && type !== "csv")
  {
    return null;
  }

  if (normalizeDisabled())
  {
    return null;
  }

  const exe = findDrawioCli();

  if (!exe || !text || !text.trim())
  {
    return null;
  }

  const version = await drawioVersion();
  const dir = cacheDir();

  if (!dir)
  {
    return null;
  }

  const key = cacheKey(exe, version, type, text);
  const cachedFile = join(dir, key + ".xml");

  if (existsSync(cachedFile))
  {
    try
    {
      const xml = readFileSync(cachedFile, "utf8");

      if (xml.includes("<mxGraphModel"))
      {
        return { xml: xml, cached: true };
      }
    }
    catch (error)
    {
      // Unreadable cache entry: fall through and convert again.
    }
  }

  if (inFlight.has(key))
  {
    return inFlight.get(key);
  }

  const job = convert(exe, text, type, dir, cachedFile).finally(function()
  {
    inFlight.delete(key);
  });

  inFlight.set(key, job);

  return job;
}

async function convert(exe, text, type, dir, cachedFile)
{
  const stamp = process.pid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  const input = join(dir, "in-" + stamp + (type === "csv" ? ".csv" : ".mmd"));
  const output = join(dir, "out-" + stamp + ".drawio");

  // A private Electron profile: without it the CLI shares the single-instance
  // lock of a draw.io window the user has open, and the export either goes to
  // that window or waits for it to close.
  const profile = join(dir, "profile");

  try
  {
    writeFileSync(input, text, "utf8");
  }
  catch (error)
  {
    return null;
  }

  try
  {
    // -u keeps the XML uncompressed: one less layer to decode, and the result
    // stays readable when someone has to inspect it.
    await run(exe, ["--user-data-dir=" + profile, "--disable-gpu", "-x", "-f", "xml", "-u", "-o", output, input], TIMEOUT_MS);
  }
  catch (error)
  {
    console.error("[normalize-via-cli] conversion failed: " +
      (error instanceof Error ? error.message : String(error)));
    cleanup(input, output);

    return null;
  }

  let xml = null;

  try
  {
    xml = extractGraphModel(readFileSync(output, "utf8"));
  }
  catch (error)
  {
    xml = null;
  }

  cleanup(input, output);

  if (xml == null)
  {
    console.error("[normalize-via-cli] no mxGraphModel in the CLI output");

    return null;
  }

  try
  {
    writeFileSync(cachedFile, xml, "utf8");
  }
  catch (error)
  {
    // The conversion stands; only the next call pays for it again.
  }

  return { xml: xml, cached: false };
}

function cleanup()
{
  for (const file of arguments)
  {
    try { unlinkSync(file); } catch (error) { /* already gone */ }
  }
}

/**
 * The first mxGraphModel of a .drawio file. draw.io writes `<diagram>` as
 * inline XML, but an editor-saved file may store the page deflate-compressed
 * and base64-encoded, so that shape is inflated rather than skipped.
 *
 * @param {string} fileText
 * @returns {string|null}
 */
function extractGraphModel(fileText)
{
  const inline = /<mxGraphModel\b[\s\S]*?<\/mxGraphModel>/.exec(fileText);

  if (inline)
  {
    return inline[0];
  }

  const diagram = /<diagram\b[^>]*>([\s\S]*?)<\/diagram>/.exec(fileText);

  if (!diagram)
  {
    return null;
  }

  const body = diagram[1].trim();

  if (!body || body.includes("<"))
  {
    return null;
  }

  return inflateGraphModel(body);
}

/**
 * Inflates a compressed page: base64 → raw deflate → URI-decoded XML.
 * pako is the runtime's own dependency (the server imports it), so this runs
 * without adding anything.
 *
 * @param {string} body
 * @returns {string|null}
 */
function inflateGraphModel(body)
{
  try
  {
    const createRequire = requireFromHere();

    if (!createRequire)
    {
      return null;
    }

    const pako = createRequire("pako");
    const raw = Buffer.from(body, "base64");
    const inflated = pako.inflateRaw(raw, { to: "string" });
    const text = decodeURIComponent(inflated);
    const model = /<mxGraphModel\b[\s\S]*?<\/mxGraphModel>/.exec(text);

    return model ? model[0] : null;
  }
  catch (error)
  {
    return null;
  }
}

let cachedRequire;

function requireFromHere()
{
  if (cachedRequire !== undefined)
  {
    return cachedRequire;
  }

  try
  {
    const { createRequire } = process.getBuiltinModule("node:module");

    cachedRequire = createRequire(import.meta.url);
  }
  catch (error)
  {
    cachedRequire = null;
  }

  return cachedRequire;
}

function run(exe, args, timeoutMs)
{
  return new Promise(function(resolve, reject)
  {
    let child;

    try
    {
      child = spawn(exe, args, {
        // The CLI's own message is the only useful part of a failed export
        // ("input file/directory not found", an unsupported flag, a crash).
        // Discarding it left the caller with a bare exit code.
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        cwd: tmpdir(),
      });
    }
    catch (error)
    {
      reject(error);

      return;
    }

    let settled = false;
    let output = "";

    const remember = function(chunk)
    {
      // Electron can be noisy on startup and the log has no bound; the tail
      // is what names the failure, so keep only that.
      output = (output + chunk.toString()).slice(-8192);
    };

    child.stdout.on("data", remember);
    child.stderr.on("data", remember);

    const timer = setTimeout(function()
    {
      if (settled)
      {
        return;
      }

      settled = true;
      killTree(child);
      reject(new Error("timed out after " + timeoutMs + " ms" + tail(output)));
    }, timeoutMs);

    child.on("error", function(error)
    {
      if (settled)
      {
        return;
      }

      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on("exit", function(code)
    {
      if (settled)
      {
        return;
      }

      settled = true;
      clearTimeout(timer);

      if (code === 0)
      {
        resolve();
      }
      else
      {
        reject(new Error("draw.io exited with code " + code + tail(output)));
      }
    });
  });
}

/**
 * The last meaningful line of a CLI run, for an error that names the cause.
 * Chromium's own `ERROR:`/`WARNING:` lines and the `[pid:...]` prefixes are
 * dropped when anything else was printed; a run with only those still reports
 * its last line rather than nothing.
 *
 * @param {string} output
 * @returns {string} ": <line>", or "" when the run printed nothing
 */
function tail(output)
{
  const lines = String(output)
    .split(/\r?\n/)
    .map(function(line) { return line.trim(); })
    .filter(function(line) { return line !== ""; });

  if (lines.length === 0)
  {
    return "";
  }

  const meaningful = lines.filter(function(line)
  {
    return !/^(ERROR:|WARNING:|INFO:|\[)/.test(line);
  });
  const line = (meaningful.length > 0 ? meaningful : lines).slice(-1)[0];

  return ": " + line.slice(0, 300);
}

/**
 * Runs the draw.io CLI once, in a private Electron profile so a window the
 * user has open keeps its single-instance lock. Shared with the save path,
 * which exports PNG and renders a check SVG the same way.
 *
 * @param {string[]} args - draw.io arguments, without the executable
 * @param {number} [timeoutMs]
 */
export async function runDrawio(args, timeoutMs)
{
  const exe = findDrawioCli();

  if (!exe)
  {
    throw new Error(
      "draw.io Desktop is not installed. Use the draw.io web app (https://app.diagrams.net/) " +
      "for this operation, or install draw.io Desktop (set DRAWIO_CLI for a portable copy).");
  }

  const profile = join(cacheDir() ?? tmpdir(), "profile");

  await run(exe, ["--user-data-dir=" + profile, "--disable-gpu", ...args], timeoutMs ?? TIMEOUT_MS);
}

function killTree(child)
{
  if (process.platform === "win32" && child.pid)
  {
    // Draw.io is Electron: the process that was spawned is the browser
    // process, and the export runs in a child of it. Killing only the parent
    // leaves that child holding the exported file open.
    try
    {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    }
    catch (error)
    {
      // Fall through to the plain kill below.
    }
  }

  try { child.kill("SIGKILL"); } catch (error) { /* already gone */ }
}
