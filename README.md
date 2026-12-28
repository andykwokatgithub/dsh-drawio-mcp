# draw.io diagrams for DeepSeek Harness

**English** · [简体中文](i18n/README.zh-CN.md)

[![npm version](https://img.shields.io/npm/v/dsh-drawio-mcp.svg)](https://www.npmjs.com/package/dsh-drawio-mcp)
[![CI](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/dsh-drawio-mcp.svg)](LICENSE)
[![node](https://img.shields.io/node/v/dsh-drawio-mcp.svg)](package.json)
[![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5-blue)](https://github.com/deepseek-ai/deepseek-harness)

Mounts the official [draw.io MCP server](https://github.com/jgraph/drawio-mcp)
(`@drawio/mcp`) as a stdio MCP server inside DeepSeek Harness, and renders what
it returns in the conversation: an inline card, a collapsible panel at the turn
tail, and a sidebar preview for saved `.drawio` files. The agent draws with twelve
tools under `mcp__drawio__*`; you look at the result without leaving the chat, and
no browser tab opens unless you ask for one. Without Desktop, you can also open the
official embedded editor on demand and download an edited copy.

**Contents** · [Features](#features) · [Install](#install) · [Quick start](#quick-start) ·
[Requirements](#requirements) · [Configuration](#configuration) ·
[Troubleshooting](#troubleshooting) · [Internals](#internals) · [Limitations](#limitations) ·
[Contributing](#contributing) · [Security](#security) · [License](#license)

## Features

**Twelve MCP tools.**

| Tool | What it does |
|---|---|
| `open_drawio_xml` | Draw from mxGraph XML; optional `lightbox`, `dark`, `postLayout: elk`, `direction`, `routing: libavoid` |
| `open_drawio_mermaid` | Convert Mermaid (28 types) to an editable diagram |
| `open_drawio_csv` | Convert CSV rows to a diagram (org charts, tables) |
| `get_drawio_reference` | The full XML or Mermaid authoring reference |
| `search_shapes` | ~10,000 library shapes, returned as ready-to-use style strings |
| `list_pages` / `get_page` / `set_page` | Read and rewrite one page of a local `.drawio` file |
| `save_diagram` | Write a diagram to a `.drawio` file; `create` (default) refuses an existing file, `replace` backs it up first and returns a cell diff; `png` and `verify` export and render it |
| `export_diagram` | Export a saved file to svg / png / pdf / html / xml / jpg / json with the draw.io CLI; a directory path batches every diagram under it (`recursive` for subfolders) into one output folder; SVG carries its fonts and the diagram XML; PDF crop, width/height fit, JPEG quality, SVG optimize and HTML theme are available; existing outputs are kept unless `overwrite` |
| `convert_diagram` | Convert a file draw.io opens (`.vsdx`, `.mmd` / `.mermaid`, `.csv`, `.drawio`, `.xml`) into a `.drawio`; optional `layout` / `normalize`; an existing target is backed up when overwritten |
| `arrange_diagram` | Lay out one page of a saved document with draw.io's own engine (presets or Layout-dialog JSON); backs the file up, returns a cell diff, and leaves a page that already has that shape untouched |

**Three places a diagram appears.**

- An inline card in the tool's own row, during and after the call.
- A collapsible panel at the **turn tail** — one per turn that drew or delivered
  a diagram, so earlier turns keep their diagram after the tool rows collapse.
- A **sidebar preview** for a saved `.drawio` file, so opening one from the right
  Sidebar's Files page shows the diagram instead of its XML.

Every locally rendered preview (Desktop render or the bundled viewer) carries its
own controls: zoom, a Fit / 1:1 toggle, drag to pan, the page list when a file
holds more than one page, and a **Download .drawio** icon button: it saves the
complete `.drawio` document, with no Host round trip, no CLI and nothing to
install. A Mermaid or CSV `#create=` link has no `.drawio` document, so its button is
**Download source** and saves the `.mmd` or `.csv` source. The button names itself in a
tooltip and to a screen reader, and carries hover, press and keyboard-focus
states. Without Desktop the toolbar also offers **Edit online**: only that click
loads the official embedded editor, and **Download edited copy** saves the result as
a new `.drawio` without modifying the original file.

The bar sits centred under the drawing, at every zoom. It does not move when the
surface scrolls: a control that shifts while the user is zooming reads as the
surface answering something they did not ask.

**No browser and no online editor unless asked.** `openBrowser` defaults to off;
the card's and sidebar's **Open in web app** controls open `https://app.diagrams.net/`,
while *Open in desktop* launches the installed application. Desktop is preferred
for previews, export, conversion and opening when installed. Without Desktop,
**the bundled viewer/Mermaid/CSV table renders a local read-only preview immediately**.
Editing is an explicit second step: **Edit online** opens a large dialog that loads
the official `embed.diagrams.net` editor on demand. Offline, timeout or editor errors
produce clear, recoverable messages while the local preview and original file stay
untouched. `app.diagrams.net/#R` opens in a new tab only when the user clicks it: it
is an escape hatch, never an iframe or the default first paint.

## Install

Into a profile that already runs DSH:

```bash
dsh plugin --profile web add dsh-drawio-mcp
```

Then restart DSH: the MCP row is composed at boot. The tarball carries the pinned
`@drawio/mcp@1.13.1` server it starts, already patched, so the install runs no
build scripts, needs no network for the runtime and asks pnpm for no build
approval. `npm run prepare-runtime` rebuilds that copy from `runtime/` when you
are working in a checkout.

Installing from a checkout instead (development setup):

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
dsh plugin --profile web add link:./dsh-drawio-mcp
```

## Quick start

Ask for a diagram in plain language:

> Draw a diagram of this service: an API gateway in front of two Node services
> and a Postgres primary, with the queue fanning out to both services.

The agent calls `mcp__drawio__open_drawio_xml`, and the result renders as a card in
the tool row plus a panel at the end of the turn. Press **View in window** on the
turn panel to read the diagram full-window. The card header and the turn panel's
row each carry a single **⋯** (**More actions**) button, with the same glyph as
the conversation header's overflow menu. Its menu holds the three actions:
**Download .drawio**, which saves the document for draw.io Desktop to open;
**Open in desktop**, which opens the same document in the installed application;
and **Open in web app**, which hands it to `app.diagrams.net`. To keep it in the
workspace, the agent can write the XML to a file and the sidebar preview will
render that file on open.

The panel follows the file tools too. If the agent uses `save_diagram`,
`convert_diagram`, `arrange_diagram` or `set_page`, or delivers a `.drawio`
file with `present`, that turn still gets the same turn-tail panel; it does not
require an `open_drawio_*` call. The panel reads the document through the
Session's workspace-files remote and expands to the same local preview.

## Requirements

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0 || >=0.3.0-rc.2 <0.4.0 || >=0.4.0-rc.1 <0.5.0`**
  — declared as `engines.dsh`, so Plugin Manager refuses a host outside that
  range. The client half uses `uiConversation`, `locale`,
  `documentPreviews` and the sidebars' document-action slot. DSH 0.4.0-rc.1
  changed `workspaceFiles.readBytes` to take a `WorkspaceLocation`; the plugin
  keeps a legacy string fallback for 0.3, described below.
- **Node ≥ 22.19.0** — the sidebar preview compresses the document with
  `CompressionStream('deflate-raw')` and computes the fragment itself.
- **Network and the web app only when needed** — the viewer, Mermaid, the local
  CSV table and the licence texts ship in `runtime/assets/`; they render
  previews without a CDN download. `search_shapes`'s shape index (≈4.8 MB on
  first use) and the icon service still use the network. Without Desktop, the
  cards, turn panels, window preview and right Sidebar all render in-process
  with those bundled assets. Online editing is explicit: only **Edit online**
  hands the diagram to the official `embed.diagrams.net` editor, and it is offered
  only when `baseUrl` is the default `https://app.diagrams.net/`. A custom or
  self-hosted base is never silently sent to the public editor and keeps local
  preview plus its new-tab links. `baseUrl` / `DRAWIO_BASE_URL` can point those
  links at a self-hosted instance.
- **draw.io Desktop (optional, recommended)** — when its CLI is installed, the
  Host renders previews with Desktop first, `save_diagram` can export and
  verify, `export_diagram` covers every format, `convert_diagram` handles
  Visio / Mermaid / CSV inputs, `arrange_diagram` runs the editor's layout
  engine, and *Open in desktop* opens a scratch copy. Mermaid and CSV are
  converted to XML on the server first. Without Desktop, previews use the
  bundled read-only renderer, and CLI-dependent file tools report the missing
  CLI and point to the web app.

## Configuration

Override the Host row in the profile's `cordis.patch.yml`; do not edit the
bundle's own patch.

```yaml
- id: drawio-diagram-card
  name: dsh-drawio-mcp
  config:
    drawioCli: ''
    baseUrl: ''
    openBrowser: false
```

| Field | Default | Meaning |
|---|---|---|
| `drawioCli` | `''` (auto-detect) | Path to the draw.io executable; empty uses the process `DRAWIO_CLI`, then the usual install locations and `PATH`. The same value goes to the Host routes and the MCP child. Set it for a portable or non-standard install. |
| `baseUrl` | `''` (`https://app.diagrams.net/`) | Web-app base for edit/open links; empty uses process `DRAWIO_BASE_URL`. Without Desktop, the official embedded online editor is offered on demand only for the default `app.diagrams.net`; a self-hosted base uses the bundled local preview and keeps new-tab links on the configured instance, so the diagram is not sent to the public editor. |
| `openBrowser` | unset | `true` opens the system browser from `open_drawio_*`; leave off for Web/Desktop. Set it for headless / SDK / ACP profiles that have no Web client. Unset follows process `DRAWIO_BROWSER`. |

The MCP row's `command`, `cwd`, `args` and `env` are generated by the bundle
from the Host service; do not override its `env`, or the unified
`DRAWIO_BROWSER` / `DRAWIO_BASE_URL` / `DRAWIO_CLI` values are lost. Advanced
variables still come from the DSH process environment:
`DRAWIO_ICON_SERVICE_URL`, `DRAWIO_ELK_URL`, `DRAWIO_SHAPE_INDEX_URL`,
`DRAWIO_NORMALIZE` and `DRAWIO_CLI_TIMEOUT_MS`.

`toolLoading` is deliberately left at `eager`. The twelve descriptions are long
(`open_drawio_xml` carries the whole XML ruleset), so `on-demand` would save
tokens — but this plugin is used frequently enough that paying a `load_tools`
round trip every time costs more than the tokens.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The twelve `mcp__drawio__*` tools are missing | The MCP row is composed at boot. Restart DSH after installing or upgrading. |
| `spawn C:\…\node.exe ENOENT` in the DSH log | The row's `cwd` pointed at a directory that does not exist. This version derives it from the bundle itself; if a stale patch still pins a path, remove the override. |
| A card says *非绘图文件* / *Unexpected token inside opening tag* | The diagram XML is malformed (an unescaped quote inside a `style` is the usual culprit). Ask the agent to re-emit the XML, or fix the attribute. |
| The sidebar shows XML text instead of the diagram | The profile has no sidebar document-preview package. Otherwise the preview renders in-process with the bundled viewer, or through the Desktop CLI when installed. |
| A preview spins or stays blank without Desktop | Built-in previews use the bundled viewer/Mermaid/CSV table without a network round trip. Check whether the local preview has appeared; a local render failure now shows an explicit error with Retry / online edit / web-app actions instead of silently framing an external viewer. |
| After clicking Edit online, a message says you are offline or the editor was not ready in time | Online editing needs the network and the first cold load can take several seconds. The dialog shows progress first, softens the message after about 8 seconds, and only reports a timeout if the `init → load` handshake has not completed after 45 seconds. Retry, open the web app in a new tab, or return to the local preview; the original file is never modified. |
| How do I keep changes made in the online editor? | Click **Download edited copy** in the dialog footer. The browser saves `diagram-edited.drawio`. This version only downloads a copy; it does not write back to the DSH workspace or the original file. Edited Mermaid/CSV content is also saved as `.drawio` XML. |
| `export_diagram` / `convert_diagram` / `arrange_diagram` says draw.io is not installed | These tools need the Desktop CLI. It is looked up through `drawioCli`, `DRAWIO_CLI`, the usual install locations, then `PATH`. Check `draw.io.exe -V`; set `drawioCli` on the Host row for a portable install, or use the web app manually. |
| `search_shapes` is slow the first time | It downloads the ≈4.8 MB shape index on first use; the process keeps it in memory and a per-user disk cache revalidates it with ETag on later starts. |
| A newly published version does not install from a mirror registry | Mirrors lag newly published packages; point `npm_config_registry` at `https://registry.npmjs.org` or wait. |

## Internals

### How it works

Each `open_drawio_*` call returns a draw.io URL whose fragment carries the
diagram: the MCP server compresses and encodes the tool's `content` argument and
puts it in that fragment. The browser decodes it and renders with the installed
Desktop CLI when available, otherwise in-process with the bundled
viewer/Mermaid/CSV table. `app.diagrams.net/#R` in a new tab remains a fallback;
inline editing without Desktop uses the official `embed.diagrams.net` surface
instead of trying to frame the unframeable `app.diagrams.net`. Only an unknown
`#create` payload with neither a local renderer nor an embed load path keeps the
legacy external read-only `viewer.diagrams.net` compatibility path. Regular
previews and local render failures no longer wait for that external page. With
Desktop, the Client POSTs the diagram XML to this plugin's own Host routes
(`/drawio/render`, `/drawio/open`), which process it locally through the Desktop
CLI. Beforehand the server repairs and normalizes the XML — leaked
tool-call tags, unescaped characters, edge parenting, missing edge geometry,
undersized containers.

The client half (`client.js`) adds two contributions:

- three `tool.call.toolview` entries keyed by tool name — the inline card;
- a **Turn-scoped conversation definition** (`drawioTurn`) that folds that turn's
  `open_drawio_*` results into URL diagrams, and its `save_diagram`,
  `convert_diagram`, `arrange_diagram`, `set_page` and `deliverables/presented`
  events into saved `.drawio` file paths; it publishes `{ diagrams, files }`
  with `buildLocationData`, plus a `conversation.chat.turnTail` entry that reads
  `turn.data.get('drawioTurn')`.

Deriving the panel from the session log rather than client memory is what makes
it per-turn and impossible to leak across sessions. Visible text goes through the
Client locale service under the `drawio` namespace.

The file entries are read through `remote.workspaceFiles.readBytes`, the same
Session-confined remote the Sidebar preview uses. DSH 0.4 takes
`(sessionId, { path, hostId? }, options, signal)` and requires an absolute path;
DSH 0.3 takes `(sessionId, path, options, signal)`. The adapter first passes a
`WorkspaceLocation`; if the newer call returns no data it retries the legacy
string path, so saved files remain readable on both majors. The associated service
is injected under both `remote:workspaceFiles` (the 0.4 colon key) and
`remote.workspaceFiles` (the 0.3 dotted key). A reader Set deduplicates the two
aliases and notifies subscribers on release, so compatibility never holds a
duplicate or drops the reader too early. When a turn presents `.drawio` files,
those final deliveries replace the file tools' intermediate targets (scratch
files are not shown as extra panels).

The definition is registered through `ctx.inject(['uiConversation'], …)`, not
`ctx.get()` inside `apply`: the conversation service is not guaranteed to exist
while this Client module applies, and a registration that silently never happens
costs every turn panel.

### Online editing (without Desktop)

The **Edit online** action appears in the local toolbar or CSV header only when
the Host reports `available: false`, the links use the default official editor
base, and a complete payload exists for the editor. It is not shown on the Desktop
path and is never preloaded or warmed in the background.

- **Official entry.** A click opens a large modal dialog and only then creates an
  iframe for
  `https://embed.diagrams.net/?embed=1&proto=json&spin=1&libraries=1&noSaveBtn=1&saveAndExit=0&noExitBtn=1&suppressNewWindows=1`.
  `app.diagrams.net` refuses to be framed by `frame-ancestors`, so it is never
  used as an iframe source.
- **Protocol.** Only JSON-string events from that iframe window with
  `origin === "https://embed.diagrams.net"` are accepted. Every `postMessage`
  uses that exact `targetOrigin`, never `*`. After `init` the host sends `load`:
  documents receive their complete XML (`autosave: 1`, `modified`, title and a
  dark flag); Mermaid/CSV send `descriptor: { format, data }`. Only a `load`
  response moves the dialog to ready. The XML round trip covers all three payload
  classes and was verified over real `init → load → export`.
- **Loading and error states.** While loading, an accessible progress bar and
  explanatory layer sit over the still-mounted local preview. After about eight
  seconds the text acknowledges a possibly slow network; only 45 seconds without
  the handshake becomes a timeout error. Offline never mounts the iframe at all
  and shows an immediate explanation. Editor errors or a `load` carrying
  `error` stop that load with an explicit failure. Every failure offers **Retry**,
  **Open web app in new tab** and **Back to local preview**. A local render
  failure likewise shows an explicit error with Retry / online edit / new-tab
  actions instead of silently replacing itself with an external read-only viewer.
- **Copy download, not write-back.** DSH draws the dialog header, close control,
  status line and **Download edited copy** action. That action sends
  `{action: "export", format: "xml"}`; when `export.xml` arrives, the browser saves
  `diagram-edited.drawio` and the footer confirms the original was not modified.
  Edited Mermaid/CSV content is also saved as `.drawio` XML, and the UI says so.
- **No silent loss.** `autosave` marks the state dirty and increments a revision.
  If newer edits arrive while an export is in flight, the older snapshot downloads
  but the dialog stays dirty. Closing with undownloaded changes or an export in
  flight opens a confirmation focused on **Keep editing**; Escape only cancels
  the confirmation and only **Discard and close** drops the edits. Dirty state
  also installs a `beforeunload` warning. Export errors or a ten-second export
  timeout keep the editor mounted and the edits retryable.
- **Isolation and theme.** The iframe uses
  `sandbox="allow-scripts allow-same-origin allow-modals"`,
  `allow="clipboard-write"` and `referrerPolicy="no-referrer"`. It gets no
  top-navigation or sandbox-escape permission; new-window features are disabled
  by the URL parameter. The `load` message's `dark` reads DSH's theme background
  token and falls back to `prefers-color-scheme`. The dialog reuses host-style
  modal behavior: scroll lock, an Escape/Tab focus trap, focus restoration and
  nesting above the existing preview window.

### Saved files in the right Sidebar

Any file opened in the right Sidebar is rendered by the `text` document tab, which
asks `documentPreviews` which implementation claims the file's suffix. Two further
registrations, both public extension points of that package:

- `documentPreviews.register` with `extensions: ['drawio', 'drawio.xml']`,
  `priority: 'extension'` and `loading: 'bytes-complete'` — this claims the
  suffix, so the file is read once as bytes and handed to the body;
- `slots.register` on the keyed `sidebar.right.tab.document` under the same id —
  the body that draws it.

The body renders with the installed **Desktop** engine when available;
otherwise it loads the bundled viewer script, draws the document in-process and
keeps only the resulting SVG on a surface the component sizes itself. It does
not wait for the public web viewer. Zoom and pan are then ours — `−`, a
**Fit / 1:1** toggle, `+`, drag to pan, wheel to zoom — and because the surface
is exactly document × scale, every corner of the drawing is a scroll position.
The toggle alternates between the whole drawing and its real pixel size: the
viewer draws on a stage of its own, so 1:1 is that stage scale inverted, not
scale 1. The bundled mode never needs a Host round trip. A multi-page `<mxfile>`
keeps every page and page name, and shows `‹ 1/3 ›` beside the zoom controls;
the count opens a list of page names. A page stored compressed in its
`<diagram>` is inflated like a share-link fragment.

A Mermaid diagram arrives the other way — `#create={"type":"mermaid",…}`, source
text rather than a document. With Desktop, the MCP tool may convert it to XML
first. Otherwise the bundled Mermaid 11.17.2 renders it in-process, online or
offline, on the same surface and zoom controls as a document (one drawing, so no
page list). draw.io's own importer is not reachable from the viewer script, so
its output differs from Mermaid's by styling only. A `create=` **CSV** link
uses a simplified local table when Desktop is unavailable; it does not
reproduce draw.io's automatic layout or styling.

A keyed `sidebar.right.tab.document.action` contributes the “Open with” control.
With draw.io Desktop installed it is a split button: the primary is a monitor
icon whose tooltip and accessible name read **Open in desktop**; clicking it
hands the file's own `dsh-resource://` address to the Host, which launches the
real file, so saving there updates the preview in place because the Sidebar
refreshes a changed file. The caret opens a menu listing **Open in desktop** and
**Open in web app** — the same fragment pointed at `app.diagrams.net`, the same
destination as the card's link. Without Desktop (or while the status is
unknown), that side is an **Open in web app** link; while the status is still
unknown it stays hidden. The menu is this plugin's own component: fixed
positioning, arrow-key walk, Escape and post-selection focus return, without
loading another Harness Client package. The address comes from the tab's own
content id; the keyed action slot forwards the bytes only.

The control follows the host header's order; it no longer injects a global
style or rewrites another package's DOM, so Tab order and visual order agree.

The Host half registers four owner-only routes under `/drawio`: `status`,
`render`, `open` and `open-file`, plus two `auth: 'required'` static assets at
`/drawio/assets/viewer-static.min.js` and `/drawio/assets/mermaid.min.js`. The
card sends diagram XML, never a path; `render` and `open` write only generated
files under the plugin's cache. `open-file` is the one route that touches a user
file: it resolves the address against that Session's workspace root and refuses
anything outside it, after resolving symlinks. DSH 0.4 replaced the scope's
`workspaceRoot` with `roots: [{ host, rootDir }]`; the route accepts the verified
local `rootDir` binding and the legacy 0.3 property, while remote-execution-host-only
paths and addresses carrying `?host=` are refused clearly instead of being
mistaken for local desktop paths.

That action is a 24px outlined split, with the same metrics as the platform's own
open-with button in the same row: a 0.5px border, the same hairline divider and a
hover surface per segment, so each segment is a real target and one row does not
show two shapes. The viewer selector beside it names the **mode** ("图表" /
"Diagram"), so "draw.io" is not printed twice in one line; the menu it opens then
reads "图表" and "纯文本", two modes rather than a product and a format. It keeps
the platform's word form: the mode name is the one text in that row that says
what is on screen.

Without Desktop, the **Edit online** dialog gets its menus, tool buttons, page
tabs and shape libraries from the official editor inside the iframe. The outer
title, provider label, close control, status line and **Download edited copy**
belong to this plugin. The vendor's Save / Save and exit / Exit buttons are hidden
through URL parameters; the host asks for the current XML with `export` and saves
it as a browser download. That avoids duplicate save controls and any impression
that the original file was rewritten. The iframe's `allow` delegates only
`clipboard-write`, giving the editor a policy basis for copy actions; actual
system-clipboard behaviour still depends on the browser and a user gesture, and
this plugin's download does not rely on the clipboard. The legacy external
`viewer.diagrams.net` path for unknown `#create` payloads keeps its own read-only
toolbar.

The claim is a suffix, not a file type: the viewer menu still lists the plain text
implementation, so the XML source is one click away and an unrelated file merely
named `*.drawio` says so — with the same escape hatch named — instead of drawing
nothing.

### Downloading the document

The down-arrow icon button in a local preview's toolbar saves the diagram's
source as **Download .drawio**. It writes the complete document —
every page included — from its original XML, with no Host round trip, no CLI and
nothing to install. A Mermaid `#create=` link has no `.drawio` document of its
own; that button reads **Download source** and saves the `.mmd` source instead.

This replaces the old **Export SVG** action. For an SVG, PNG or PDF deliverable,
use `export_diagram`: it runs the real draw.io Desktop renderer, covers every
export format and embeds the fonts and the diagram itself. You can also open the
preview in draw.io Desktop from the Sidebar and save from there.

### Only loaded turns have panels

The panel can only describe turns the Client has loaded, and the UI opens a session
with a **windowed** view of its log: `HISTORY_PAGE_OPTIONS` asks for
`maxMessages: 500` with `turnWindow: { minMessages: 50, minTurns: 2 }`, and the
host's `paginate` cuts at the second-from-last `turn/start`. Reopening a long
session therefore starts at roughly the last two turns.

A turn outside that window has no events to fold, so it has no panel — and if those
last turns drew nothing, the reopened conversation shows no panel at all even
though every earlier diagram is still in the log. Scrolling up calls `loadOlder()`,
which prepends the older page and folds it, and the panels appear in the turns that
come into view. The diagram itself is never lost: it is in `tool/result` for as
long as the session exists.

### Repository layout

| Path | Role |
|---|---|
| `package.json` | Bundle manifest: `dsh.bundle.patch` + `dsh.client`, `engines.dsh`, `engines.node` |
| `cordis.patch.yml` | Two rows: the `dsh-mcp-client` stdio server and this package's Host half |
| `index.js` | Host half: publishes `drawioRuntimeDir` / `drawioRuntimeEnv`, registers the Desktop/preview routes and `/drawio/assets/*` static routes |
| `client.js` | Inline card, turn-tail panel, `drawioTurn` definition, sidebar `.drawio` preview, dictionaries |
| `runtime/` | Pinned `@drawio/mcp@1.13.1` (git-ignored, rebuilt by `prepack`) plus the bundled viewer/Mermaid assets and licence files |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `docs/` | Plugin-detail document and its illustration, one per locale |
| `icon.svg` | Hand-drawn icon |
| `scripts/` | Dev tools, see below |
| `LICENSE`, `THIRD-PARTY-NOTICES.md` | This package's MIT license, plus the draw.io viewer, Mermaid and `@drawio/mcp` licence notices |
| `CHANGELOG.md` | Release notes per version |
| `README.md`, `i18n/README.zh-CN.md` | This document, in English and Simplified Chinese. Only `README.md` stays at the package root so npm always selects the English guide for the package page. |
| `.github/workflows/` | `ci.yml` (validation) and `release.yml` (publish on a GitHub Release) |
| `diagrams/` | Output directory for saved diagrams (not part of the package) |

### Drawing conventions this repository settled on

These came from real defects; they are the difference between a diagram that looks
right and one that has a line through a box.

- **Hand-placed XML:** pass `routing: "libavoid"`. It reroutes connectors *around*
  shapes while keeping your vertex positions.
- **`postLayout: "elk"`** is for Mermaid flowcharts with ≥20 nodes, ≥3 decisions, a
  back-edge, or ≥3 endpoints. **Never** for XML with swimlanes or nested
  containers — it re-places everything and destroys the nesting. It is also
  mutually exclusive with `routing`.
- **Phone/card frames:** make the frame a `swimlane` so the title band is drawn by
  the shape and clipped by its rounded outline. Overlaying a square header
  rectangle on a rounded frame is what makes corners stick out.
- **Outgoing controls** go on the side the edge leaves toward; a button sitting
  inboard of its neighbours forces the connector through them.
- **Render before delivering.** SVG/XML alone will not reveal a crossing line or a
  clipped corner; `scripts/render.mjs` will.

### Scripts

Only `prepare-runtime.mjs`, `repatch.mjs`, `validate.mjs`, `test-runtime.mjs`,
`test-client.mjs` and `test-editor.mjs` are published; the rest are development
tools in this repository.

| Script | Purpose |
|---|---|
| `render.mjs` | Render a `.drawio` file **or** a draw.io URL to PNG via headless Edge |
| `theme.mjs` | Re-skin a `.drawio` file with a palette (`dark`, `mono`) without touching geometry |
| `repatch.mjs` | Re-apply the vendored edits after `npm install`; idempotent |
| `prepare-runtime.mjs` | `npm ci` in `runtime/` + `repatch.mjs`; the `prepack` entry point |
| `validate.mjs` | Check the manifest, locales, patch YAML (including `!!js`), icon and bundled asset hashes; fails if `js-yaml` is not installed |
| `test-runtime.mjs` | Check the Host config schema, path containment, configured CLI resolution, save/backup behaviour, export path resolution and the 413 route response |
| `test-client.mjs` | Check the Client `drawioTurn` projection against event fixtures (no browser) |
| `test-editor.mjs` | Use Node assertions, React 19, jsdom and official semver to cover the embed protocol/state machine, real component interactions (loading, dirty, export failure, discard confirmation, offline, slow, timeout, retry isolation, editor error), the dual workspace-files contract and the accepted `engines.dsh` range; no network access |
| `probe.mjs` | Handshake the stdio server and list its tools without DSH |
| `inspect-url.mjs` | Decode a shared draw.io link and print its labels |
| `session-timeline.cjs` | Print one stored session's tool timeline (for "why didn't X happen") |
| `read-session.cjs` | Decompress a stored session log to text |

### Vendored patch

`runtime/node_modules/@drawio/mcp/src/index.js` carries twelve
`DSHPATCH(drawio-mcp-dsh)` edits:

1. The text every `open_drawio_*` result ends with. Upstream tells the model to
   hand the user the URL, which repeats a link the conversation card already
   offers; the patch says not to.
2. The same note for `DRAWIO_BROWSER=off`.
3. Before the link is built, a Mermaid or CSV source is converted to XML by the
   draw.io desktop CLI (`runtime/normalize-via-cli.mjs`, kept outside
   `node_modules` so an install preserves it) and the tool emits a `#R` link
   instead of `#create={...}`. A `#create=` link is a recipe draw.io converts in
   the browser, not a diagram: a preview would need a Mermaid renderer of its own,
   in a version that drifts from the editor's. With the conversion, the editor
   opens a real document and the preview draws the same thing.
4. The four file-level tools — `save_diagram`, `export_diagram`,
   `convert_diagram`, `arrange_diagram` — get their descriptions and handlers
   (eight edits), and `set_page` is routed through `save_diagram`'s replace path
   so a page rewrite is backed up and returns a cell-level diff.

Any install reverts them — `npm run prepare-runtime` re-applies them, and
`scripts/repatch.mjs` exits non-zero rather than leaving an unpatched server
running. Each edit is recognised by its own sentinel, so a newer patch is applied
to a file that already carries an older one. Restart DSH afterwards so the child
reloads.

## Limitations

- `open_drawio_*` returns a link and never writes a file. Five tools write:
  `save_diagram` writes a `.drawio` (`create` refuses an existing file,
  `replace` backs it up first and returns a cell-level diff; `png` / `verify`
  render it through the CLI), `set_page` rewrites one page of an existing file
  (backup first, then a cell-level diff), `export_diagram` turns a saved file into svg /
  png / pdf / html / xml / jpg / json, `convert_diagram` turns a file draw.io
  opens into a `.drawio`, and `arrange_diagram` lays out one page of a saved
  document. The last three need draw.io Desktop, as do `save_diagram`'s `png`
  and `verify`; a replaced target is backed up first.
- Opening a diagram always creates a new untitled diagram; it can never modify a
  file saved in the cloud.
- The page tools accept local paths ending in `.drawio` or `.xml` only.
- The preview toolbar's download button saves the `.drawio` source (or the `.mmd`
  source for a Mermaid link); it no longer exports SVG. An SVG, PNG or PDF
  deliverable comes from `export_diagram` through the CLI, or from
  `scripts/render.mjs` (PNG, headless Edge) without it.
- **Previews are read-only; online editing is a separate, explicitly opened
  modal.** Previews choose **Desktop → bundled renderer** for every built-in
  payload. With Desktop, the Host renders through the CLI; without it the bundled
  `viewer-static.min.js` renders documents in-process, including right-Sidebar
  files and turn-tail panels. A profile without the sidebar document-preview
  package simply gets no claim, and the file is shown as text. Without Desktop,
  **Edit online** opens the official embedded editor, which needs the network.
  When that third-party editor is unavailable (offline, restricted, timed out or
  a protocol error), the local preview remains and the dialog explains what
  happened. `viewer.diagrams.net` is kept only for the legacy unknown-#create
  compatibility path; it is no longer a local-render failure fallback.
- **Online editing downloads a copy; it does not write back.** The exported file
  is saved by the browser as `diagram-edited.drawio`. It does not change the
  original `.drawio`, the bytes opened by the Sidebar or the original preview in
  the conversation, and it is not saved into the workspace automatically. To keep
  it, the user chooses where to save the downloaded file or explicitly asks the
  agent to write with `save_diagram` / `set_page`.
- Mermaid without Desktop uses the bundled Mermaid renderer in-process — a
  second renderer whose layout and theme are not quite the editor's. CSV
  without Desktop shows only the local simplified table, not draw.io's
  automatic layout. Install draw.io Desktop or set `drawioCli` when a preview must
  match the editor exactly, or use **Edit online** on demand and download a
  `.drawio` copy.

## Contributing

Issues and pull requests are welcome at
[github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp).

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm install               # root devDependencies: js-yaml, React, jsdom, semver
npm run prepare-runtime   # binds the vendored server into runtime/
npm test                  # syntax + manifest, locale, patch, icon and asset checks
```

CI runs the same test scripts on Node 22.19.0 and 22.x, including the React/jsdom
editor behavior and protocol checks, plus syntax checks, the absolute-path grep
and the build-script and tarball-content checks. `npm test` also syntax-checks
`runtime/normalize-via-cli.mjs` but does not run those CI-only checks. A change to
`cordis.patch.yml` must keep the MCP row free of absolute paths — CI greps for
them — and a change to `client.js` should be tried against a live DSH, because the
client half only exists inside the Web UI. The real external embed protocol also
needs a browser check where `embed.diagrams.net` is reachable; offline unit tests
do not replace that check.

The development setup, the rules CI enforces and the pull-request conventions live
in [`CONTRIBUTING.md`](CONTRIBUTING.md).

### Releasing

Publishing is driven by a GitHub Release, so the tag, the changelog and the
published tarball cannot drift apart:

1. Bump `version` in `package.json` and move the changelog's `## Unreleased`
   entries into the matching `## <version>` section.
2. `git commit`, then tag exactly `v<version>` and push both.
3. Draft a GitHub Release on that tag and publish it.

`.github/workflows/release.yml` then checks that the release tag equals the
manifest version, runs `npm publish` against the public registry, and attaches an
npm provenance attestation. A release marked **pre-release** publishes under the
`next` dist-tag instead of `latest`.

The workflow authenticates with the repository secret `NPM_TOKEN`; the package's
`publishConfig` pins `registry.npmjs.org`, so a contributor whose local `registry`
is a mirror still publishes to the right place. Never run `npm publish` from a
checkout that still has uncommitted changes — `prepack` binds the runtime into the
tarball, but the attestation points at the pushed commit.

`prepack` runs `npm ci` inside `runtime/`, so `npm pack` and `npm publish` need
network once; the published tarball needs none.

## Security

- **Where the diagram goes depends on the path.** The MCP server puts the
  compressed diagram into the URL fragment of the link it returns; the fragment
  is not uploaded with an HTTP request. The conversation card and Sidebar decode
  it in the browser. With Desktop, the Client POSTs the diagram XML to this
  plugin's own Host routes (`/drawio/render`, `/drawio/open`), which process it
  locally through the Desktop CLI. Without Desktop, the bundled
  viewer/Mermaid/CSV table processes built-in previews locally without contacting
  an external diagram service. **On-demand online editing is the remote
  third-party path:** only after the user clicks **Edit online** does the Client
  load scripts from `https://embed.diagrams.net/` and hand the diagram to that
  iframe via `postMessage`. The vendor states that editor data travels
  client-side; Desktop and local previews do not load those remote scripts, but
  remote editor code is in a position to access the diagram and makes its own
  asset and operational requests. Clicking **Open in web app** hands the
  `#R` / `#create` fragment to `app.diagrams.net` directly. Only the legacy
  unknown-#create path may use `viewer.diagrams.net`. Use Desktop or the bundled
  local preview for sensitive diagrams; do not send them to the public online
  editor. With a custom `baseUrl`, the public embed editor is not offered
  automatically. The shape index, ELK bundle and icon service may still use
  external sources.
- **The file tools read and write files the agent names.** `list_pages`,
  `get_page`, `set_page`, `save_diagram`, `export_diagram`, `convert_diagram`
  and `arrange_diagram` accept `.drawio` / `.xml` paths (and `convert_diagram`
  also reads `.vsdx`, `.mmd` and `.csv`); `runtime/…/pages.js` enforces the page
  suffixes. **They are not DSH-native file tools and do not go through DSH's file
  sandbox or `read-only` policy.** They write under the DSH Host process's
  permissions and can rewrite matching files that process can reach; the code
  uses `node:fs` directly. Treat a diagram path like any other local write the
  agent proposes; do not expose these tools to an untrusted agent, or use an
  isolated DSH profile/account when strict confinement is required.
- **The CLI runs locally.** The CLI-backed operations (`export_diagram`,
  `convert_diagram`, `arrange_diagram`, and `save_diagram` with `png` / `verify`)
  start the installed draw.io Desktop CLI on the paths the agent names (and on
  temporary copies), with a private Electron profile; *Open in desktop*
  launches the application with the user's own profile instead, so an open
  window receives the file. A document's remote images or libraries can be
  fetched, exactly as opening it in draw.io would; the local CLI does not upload
  the document.
- **Desktop actions are Host-scoped.** `/drawio/status`, `/drawio/render`,
  `/drawio/open` and `/drawio/open-file` are owner-only Host routes. The card
  sends diagram XML, never a path, and rendering writes only generated files
  under the plugin's own cache. The sidebar sends its `dsh-resource://file/
  session/…` address; the Host resolves it against that Session's workspace
  root, refuses anything outside it, and resolves symlinks first. The two
  `/drawio/assets/*` static routes require authentication but carry no user
  data.
- **Writes are atomic and structural.** `set_page` refuses content containing
  `<diagram>` and writes through a temp file plus rename, so a failed edit
  cannot truncate the original. `save_diagram`, `set_page`, `convert_diagram` and
  `arrange_diagram` back up a replaced target first.
- **No implicit browser by default.** `openBrowser` follows `DRAWIO_BROWSER`
  (off in the shipped profile); only the card and sidebar's own buttons open
  the web app or desktop application. A headless/SDK/ACP profile can set
  `openBrowser: true` so `open_drawio_*` opens the browser directly.
- **The embedded online editor is constrained.** Its code is mounted only after
  the user clicks, only from the official `embed.diagrams.net`; the iframe sets
  `sandbox="allow-scripts allow-same-origin allow-modals"`, with no
  top-navigation or sandbox-escape allowance. `postMessage` sends only to that
  exact origin and accepts only messages with that `origin` and the expected
  `source`. The dialog and editor toolbar are rendered by DSH React components
  without `eval`, dynamic remote script injection or `dangerouslySetInnerHTML`
  for XML. Export is an `export.xml` event saved as a browser download by DSH,
  never an automatic disk write. Environments that must block third-party
  editors at the network layer can deny `embed.diagrams.net`; the failure is
  explicit and the local preview stays available.

Report a vulnerability privately — see [`SECURITY.md`](SECURITY.md). Please do not
open a public issue for one.

## License

MIT — see [`LICENSE`](LICENSE). The draw.io MCP server is Apache-2.0, the bundled
draw.io viewer is Apache-2.0, and Mermaid is MIT; see
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
