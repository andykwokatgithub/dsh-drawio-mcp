# draw.io diagrams for DeepSeek Harness

**English** · [简体中文](README.zh-CN.md)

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
no browser tab opens unless you ask for one.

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
states. The online web viewer uses its own toolbar instead.

The bar sits centred under the drawing, at every zoom. It does not move when the
surface scrolls: a control that shifts while the user is zooming reads as the
surface answering something they did not ask.

**No browser unless asked.** `openBrowser` defaults to off; the card's and
sidebar's **Open in web app** controls open `https://app.diagrams.net/`, while
*Open in desktop* launches the installed application. Desktop is preferred for
previews, export, conversion and opening when it is installed. Without it,
online editing/export goes through the web app; when the web app is unreachable,
the bundled viewer/Mermaid/CSV table provides a read-only offline preview.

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

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0 || >=0.3.0-rc.2 <0.4.0`**
  — declared as `engines.dsh`, so Plugin Manager refuses a host outside that
  range. The client half uses `uiConversation`, `locale`,
  `documentPreviews` and the sidebars' document-action slot.
- **Node ≥ 22.19.0** — the sidebar preview compresses the document with
  `CompressionStream('deflate-raw')` and computes the fragment itself.
- **Network and the web app only when needed** — the viewer, Mermaid, the local
  CSV table and the licence texts ship in `runtime/assets/`; they do not need
  a CDN download. `search_shapes`'s shape index (≈4.8 MB on first use) and the
  icon service still use the network. Without Desktop and online, the inline
  preview uses `viewer.diagrams.net` and editing/export uses
  `https://app.diagrams.net/`; without network, the bundled viewer/Mermaid/CSV
  table is the read-only fallback. `baseUrl` / `DRAWIO_BASE_URL` can point the
  editor link at a self-hosted instance.
- **draw.io Desktop (optional, recommended)** — when its CLI is installed, the
  Host renders previews with Desktop first, `save_diagram` can export and
  verify, `export_diagram` covers every format, `convert_diagram` handles
  Visio / Mermaid / CSV inputs, `arrange_diagram` runs the editor's layout
  engine, and *Open in desktop* opens a scratch copy. Mermaid and CSV are
  converted to XML on the server first. Without Desktop, the online path uses
  the web app, the offline path uses the bundled read-only preview, and
  CLI-dependent file tools report the missing CLI and point to the web app.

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
| `baseUrl` | `''` (`https://app.diagrams.net/`) | Web-app base for edit/open links; empty uses process `DRAWIO_BASE_URL`. Without Desktop, the inline web viewer is used only for the default `app.diagrams.net`; a self-hosted base uses the bundled viewer by default so the diagram is not sent to the public viewer. |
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
| The sidebar shows XML text instead of the diagram | The profile has no sidebar document-preview package. If only the online viewer is unreachable: with Desktop, the Host renders through the CLI; without it, click **Preview locally** at the bottom, or let the bundled viewer take over. |
| A preview spins or stays blank without Desktop | The online path uses `viewer.diagrams.net` first; click **Preview locally** if that is blocked. Offline uses the bundled viewer/Mermaid, and CSV uses a local simplified table. |
| `export_diagram` / `convert_diagram` / `arrange_diagram` says draw.io is not installed | These tools need the Desktop CLI. It is looked up through `drawioCli`, `DRAWIO_CLI`, the usual install locations, then `PATH`. Check `draw.io.exe -V`; set `drawioCli` on the Host row for a portable install, or use the web app manually. |
| `search_shapes` is slow the first time | It downloads the ≈4.8 MB shape index on first use; the process keeps it in memory and a per-user disk cache revalidates it with ETag on later starts. |
| A newly published version does not install from a mirror registry | Mirrors lag newly published packages; point `npm_config_registry` at `https://registry.npmjs.org` or wait. |

## Internals

### How it works

Each `open_drawio_*` call returns a draw.io URL whose fragment carries the
diagram: the MCP server compresses and encodes the tool's `content` argument and
puts it in that fragment. The browser decodes it and renders in this order: the
installed Desktop CLI; with no Desktop and online, `viewer.diagrams.net`
(edit/export opens `app.diagrams.net`); offline, the bundled viewer/Mermaid/CSV
table. Only the web paths hand the fragment to a draw.io site. With Desktop, the
Client POSTs the diagram XML to this plugin's own Host routes (`/drawio/render`,
`/drawio/open`), which process it locally through the Desktop CLI. Beforehand
the server repairs and normalizes the XML — leaked tool-call tags, unescaped
characters, edge parenting, missing edge geometry, undersized containers.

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

The file entries are read with `remote.workspaceFiles.readBytes(sessionId,
path, …)`, the same Session-confined remote the Sidebar preview uses. When a turn
presents `.drawio` files, those final deliveries replace the file tools'
intermediate targets (scratch files are not shown as extra panels).

The definition is registered through `ctx.inject(['uiConversation'], …)`, not
`ctx.get()` inside `apply`: the conversation service is not guaranteed to exist
while this Client module applies, and a registration that silently never happens
costs every turn panel.

### Saved files in the right Sidebar

Any file opened in the right Sidebar is rendered by the `text` document tab, which
asks `documentPreviews` which implementation claims the file's suffix. Two further
registrations, both public extension points of that package:

- `documentPreviews.register` with `extensions: ['drawio', 'drawio.xml']`,
  `priority: 'extension'` and `loading: 'bytes-complete'` — this claims the
  suffix, so the file is read once as bytes and handed to the body;
- `slots.register` on the keyed `sidebar.right.tab.document` under the same id —
  the body that draws it.

The body renders in **Desktop → web app → bundled viewer** order. With Desktop,
the Host renders the page through the CLI to SVG. Without Desktop and online, it
shows the read-only `viewer.diagrams.net` web viewer (with **Preview locally**
below, and **Open in web app** in the card/sidebar). Offline, or after choosing
local preview, it loads the bundled viewer script, draws the document off-screen
and keeps only the resulting SVG on a surface the component sizes itself. Zoom
and pan are then ours — `−`, a **Fit / 1:1** toggle, `+`, drag to pan, wheel to
zoom — and because the surface is exactly document × scale, every corner of the
drawing is a scroll position. The toggle alternates between the whole drawing
and its real pixel size: the viewer draws on a stage of its own, so 1:1 is that
stage scale inverted, not scale 1. The local mode never needs a Host round trip.
A multi-page `<mxfile>` keeps every page and page name, and shows `‹ 1/3 ›`
beside the zoom controls; the count opens a list of page names. A page stored
compressed in its `<diagram>` is inflated like a share-link fragment. The web
preview mode uses the viewer's own toolbar.

A Mermaid diagram arrives the other way — `#create={"type":"mermaid",…}`, source
text rather than a document. With Desktop, the MCP tool converts it to XML first;
without Desktop and online, the web viewer handles it; offline, the bundled
Mermaid 11.17.2 renders it on the same surface and zoom controls as a document
(one drawing, so no page list). draw.io's own importer is not reachable from the viewer script, so
its output differs from Mermaid's by styling only. A `create=` **CSV** link is
shown by the web viewer when online; offline it falls back to a simplified local
table that does not reproduce draw.io's layout or styling.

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
anything outside it, after resolving symlinks.

That action is a 24px outlined split, with the same metrics as the platform's own
open-with button in the same row: a 0.5px border, the same hairline divider and a
hover surface per segment, so each segment is a real target and one row does not
show two shapes. The viewer selector beside it names the **mode** ("图表" /
"Diagram"), so "draw.io" is not printed twice in one line; the menu it opens then
reads "图表" and "纯文本", two modes rather than a product and a format. It keeps
the platform's word form: the mode name is the one text in that row that says
what is on screen.

The web viewer's own floating toolbar (zoom, fit, print) works in web-preview
mode. Its snapshot button copies to the clipboard and cannot be made to work
from here: the frame carries `allow="clipboard-write"`, which removes the
*permissions policy* refusal, but the browser still answers *Write permission
denied* for a cross-origin document — an embedder can delegate the policy, never
grant the permission itself. Export through the web viewer's print dialog (save
as PDF), or through **Open in web app**, where the editor rather than a frame
does the export. Local preview mode uses this plugin's own download button: the
complete `.drawio` document, or the Mermaid source.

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
| `README.md`, `README.zh-CN.md` | This document, in English and Simplified Chinese |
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

Only `prepare-runtime.mjs`, `repatch.mjs`, `validate.mjs`, `test-runtime.mjs`
and `test-client.mjs` are published; the rest are development tools in this
repository.

| Script | Purpose |
|---|---|
| `render.mjs` | Render a `.drawio` file **or** a draw.io URL to PNG via headless Edge |
| `theme.mjs` | Re-skin a `.drawio` file with a palette (`dark`, `mono`) without touching geometry |
| `repatch.mjs` | Re-apply the vendored edits after `npm install`; idempotent |
| `prepare-runtime.mjs` | `npm ci` in `runtime/` + `repatch.mjs`; the `prepack` entry point |
| `validate.mjs` | Check the manifest, locales, patch YAML (including `!!js`), icon and bundled asset hashes; fails if `js-yaml` is not installed |
| `test-runtime.mjs` | Check the Host config schema, path containment, configured CLI resolution, save/backup behaviour, export path resolution and the 413 route response |
| `test-client.mjs` | Check the Client `drawioTurn` projection against event fixtures (no browser) |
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
- The previews are read-only and choose **Desktop → web app → bundled viewer**.
  With Desktop, the Host renders through the CLI; without it and online, the
  read-only `viewer.diagrams.net` is used; offline, or after **Preview locally**,
  the bundled `viewer-static.min.js` renders the page. A profile without the
  sidebar document-preview package simply gets no claim, and the file is shown as
  text. The web path needs `viewer.diagrams.net`; a blocked network falls back to
  local preview automatically when the browser reports offline, or from the
  footer button.
- Mermaid without Desktop and online goes to the web viewer; offline the bundled
  Mermaid renders it — a second renderer whose layout and theme are not quite
  the editor's. CSV uses the web viewer online; offline it shows only the local
  simplified table, not draw.io's automatic layout. Install draw.io Desktop or
  set `drawioCli` if a preview must match the editor exactly.

## Contributing

Issues and pull requests are welcome at
[github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp).

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm install               # root devDependency (js-yaml) for the patch check
npm run prepare-runtime   # binds the vendored server into runtime/
npm test                  # syntax + manifest, locale, patch, icon and asset checks
```

CI runs the same three scripts on Node 22.19.0 and 22.x, plus syntax checks, the
absolute-path grep and the build-script and tarball-content checks. `npm test`
also syntax-checks `runtime/normalize-via-cli.mjs` but does not run those
CI-only checks. A change to `cordis.patch.yml` must keep the MCP row free of
absolute paths — CI greps for them — and a change to `client.js` should be tried
against a live DSH, because the client half only exists inside the Web UI.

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
  locally through the Desktop CLI. Without Desktop and online, the read-only
  viewer is `viewer.diagrams.net` and edit/export is `app.diagrams.net`; those
  sites can access the diagram content. Prefer Desktop or a trusted self-hosted
  `baseUrl` for sensitive diagrams (the inline preview then uses the bundled
  viewer). The shape index, ELK bundle and icon service may still use external
  sources.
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

Report a vulnerability privately — see [`SECURITY.md`](SECURITY.md). Please do not
open a public issue for one.

## License

MIT — see [`LICENSE`](LICENSE). The draw.io MCP server is Apache-2.0, the bundled
draw.io viewer is Apache-2.0, and Mermaid is MIT; see
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
