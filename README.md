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
tail, and a sidebar preview for saved `.drawio` files. The agent draws with ten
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
- A collapsible panel at the **turn tail** — one per turn that drew something, so
  earlier turns keep their diagram after the tool rows collapse.
- A **sidebar preview** for a saved `.drawio` file, so opening one from the right
  Sidebar's Files page shows the diagram instead of its XML.

Every preview carries its own controls: zoom, a Fit / 1:1 toggle, drag to pan,
the page list when a file holds more than one page, and an icon button that
takes the drawing out as **SVG**: it serializes the picture the surface is
already showing, at its natural size, with no Host round trip and no CLI. The
button names itself in a tooltip and to a screen reader, and carries hover,
press and keyboard-focus states.

The bar sits centred under the drawing, at every zoom. It does not move when the
surface scrolls: a control that shifts while the user is zooming reads as the
surface answering something they did not ask.

**No browser unless asked.** `DRAWIO_BROWSER=off` keeps the server from opening a
tab; the card's *Edit in browser* and the sidebar's *Open in browser* are the
only controls that open one. *Open in desktop* launches the installed draw.io
application instead.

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
the tool row plus a panel at the end of the turn. Press ⤢ on the card to open the
diagram full-window, or **Edit in browser** to hand it to `app.diagrams.net`.
The card header also offers **Download .drawio**, which saves the document the
card is showing for draw.io Desktop to open, and **Open in desktop**, which
opens the same document in the installed application. To keep it in the
workspace, the agent can write the XML to a file and the sidebar preview will
render that file on open. The turn panel's row carries the same download and
desktop actions.

## Requirements

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0`** — declared as
  `engines.dsh`, so Plugin Manager refuses a host outside that range. It spans the
  published channel (`latest`) and the 0.2.3 alphas; the two clauses are separate
  because SemVer only lets a prerelease match a range whose comparator carries a
  prerelease on the same major.minor.patch. The client half uses `uiConversation`,
  `locale` and `documentPreviews`.
- **Node ≥ 22.19.0** — the sidebar preview compresses the document with
  `CompressionStream('deflate-raw')` and computes the fragment itself.
- **Network on first use** — the framed viewer, the ELK bundle, the shape index
  (≈4.8 MB once) and the icon service are fetched, not shipped. Offline, a diagram
  still renders from its own fragment; with draw.io Desktop installed the Host
  can also render a preview when the viewer script is unreachable. Without
  either, fit, `search_shapes` and icons degrade.
- **draw.io Desktop (optional, recommended)** — when its CLI is installed, the
  Mermaid and CSV tools convert the source on the server and send the preview a
  `#R` XML link, so a Mermaid diagram is drawn by draw.io's own converter and
  renderer; `save_diagram` can export and verify, `export_diagram` covers every
  format, `convert_diagram` handles Visio / Mermaid / CSV inputs,
  `arrange_diagram` runs the editor's layout engine, the card's *Open in
  desktop* opens a scratch copy, and a preview whose viewer script cannot load
  is rendered by the Host. Without it those two tools keep the stock
  `#create=` link, the preview falls back to rendering Mermaid in this page,
  the desktop action is hidden, and the file tools report that the CLI is
  missing.

## Configuration

Editing `cordis.patch.yml` and recomposing is the whole configuration.

| Setting | Default | Meaning |
|---|---|---|
| `command` | `!!js process.execPath` | The Node already hosting DSH. Do not hardcode an absolute path: it breaks on every nvm switch. |
| `cwd` | `!!js ctx.get('drawioRuntimeDir')` | Where the pinned server lives, published by this bundle's Host half from its own `import.meta.url` (see `index.js`). It is never derived from a package name or from the profile's layout, because a profile mounts the bundle under its install name — a local link, the registry name, a scoped publish — and the two disagree after any rename. The child's script argument is relative to it. |
| `env.DRAWIO_BROWSER` | on | `off` returns the link without opening a tab |
| `env.DRAWIO_BASE_URL` | `https://app.diagrams.net/` | Point at a self-hosted instance |
| `env.DRAWIO_ICON_SERVICE_URL` | `https://icons.diagrams.net/api/icons` | Brand/concept icons for `search_shapes`; `off` disables |
| `env.DRAWIO_ELK_URL` | draw.io CDN | Override the ELK bundle (http URL or local file path) |
| `env.DRAWIO_SHAPE_INDEX_URL` | jsdelivr | Override the shape index (≈4.8 MB on first `search_shapes`) |
| `env.DRAWIO_CLI` | auto-detected | Path to the draw.io executable that converts Mermaid and CSV, and that `save_diagram` / `export_diagram` run. The default install locations and `PATH` are searched (Windows `draw.io.exe`, macOS `/Applications/draw.io.app/…`, Linux `drawio`); set it for a portable or non-standard install. A missing CLI is re-probed, so installing Desktop mid-session is picked up by the next call. |
| `env.DRAWIO_NORMALIZE` | on | `off` keeps the stock `#create=` link for Mermaid and CSV |
| `env.DRAWIO_CLI_TIMEOUT_MS` | `90000` | Give up on a conversion or export after this; a conversion falls back to the stock `#create=` link, an export reports the timeout |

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
| The sidebar shows XML text instead of the diagram | The profile has no sidebar document-preview package. A viewer script failure alone is not enough to lose the preview: with Desktop installed, the Host renders the page locally. |
| `export_diagram` says draw.io is not installed | The CLI is looked up in `DRAWIO_CLI`, the usual install locations, then `PATH`. Check `draw.io.exe -V`; set `DRAWIO_CLI` for a portable install. A missing CLI is re-probed on the next call, but a plugin upgrade still needs a DSH restart. |
| `search_shapes` is slow the first time | It downloads a ≈4.8 MB shape index once, then caches it for the process. |
| A newly published version does not install from a mirror registry | Mirrors lag newly published packages; point `npm_config_registry` at `https://registry.npmjs.org` or wait. |

## Internals

### How it works

Each `open_drawio_*` call deflates the diagram, base64-encodes it into the URL
fragment, and hands back that URL. The diagram never leaves the machine: the
fragment is decoded by draw.io in the client. Beforehand the server repairs and
normalizes the XML — leaked tool-call tags, unescaped characters, edge parenting,
missing edge geometry, undersized containers.

The client half (`client.js`) adds two contributions:

- three `tool.call.toolview` entries keyed by tool name — the inline card;
- a **Turn-scoped conversation definition** (`drawioTurn`) that folds that turn's
  `tool/call` and `tool/result` events into `{ diagrams }` and publishes it with
  `buildLocationData`, plus a `conversation.chat.turnTail` entry that reads
  `turn.data.get('drawioTurn')`.

Deriving the panel from the session log rather than client memory is what makes
it per-turn and impossible to leak across sessions. Visible text goes through the
Client locale service under the `drawio` namespace.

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

The body renders the document in this page rather than framing it: the viewer
script is loaded once, the document is drawn off-screen, and only the resulting
SVG is kept and placed on a surface the component sizes itself. Zoom and pan are
then ours — `−`, a **Fit / 1:1** toggle (a corner frame for Fit, the digits `1:1`
for actual size), `+`, drag to pan, wheel to zoom — and
because the surface is exactly document × scale, every corner of the drawing is a
scroll position. The toggle alternates between the whole drawing and its real
pixel size: the viewer draws on a stage of its own, so 1:1 is that stage scale
inverted, not scale 1. The file never needs a Host round trip. A multi-page
`<mxfile>` keeps every page and page name, and shows `‹ 1/3 ›` beside the zoom
controls: the count opens a list of page names, the page on screen marked. A page
stored compressed in its `<diagram>` is inflated the way a share link's fragment
is. If the viewer script cannot load, the Host renders the page with the
installed Desktop CLI and the preview keeps its surface and controls; only when
that is unavailable too does the component fall back to framing
`viewer.diagrams.net` with the compressed fragment.

A Mermaid diagram arrives the other way — `#create={"type":"mermaid",…}`, source
text rather than a document — so it is rendered by Mermaid itself
(`mermaid@11` from jsDelivr, loaded once when the first one appears) and gets the
same surface, zoom controls and page list as a document. draw.io's own importer is
not reachable from the viewer script, which exposes no parser, and its output
differs from Mermaid's by styling only. A `create=` **CSV** link is still framed:
importing the table is draw.io-only, and the panel never waits on a document that
cannot arrive.

A keyed `sidebar.right.tab.document.action` puts two controls in the toolbar
before the reload control: **Open in browser** — the same fragment, pointed at
`app.diagrams.net`, the same destination as the card's *Edit in browser* — and
**Open in desktop**, which hands the file's own `dsh-resource://` address to the
Host and launches draw.io Desktop on the real file. Saving there updates the
preview in place, because the Sidebar refreshes a changed file.

The Host half registers four owner-only routes under `/drawio`: `status`,
`render`, `open` and `open-file`. The card sends diagram XML, never a path;
`render` and `open` write only generated files under the plugin's cache.
`open-file` is the one route that touches a user file: it resolves the address
against that Session's workspace root and refuses anything outside it, after
resolving symlinks.

That action is a control, not a caption: the same 28px height, radius and hover
surface as the row's own icon buttons, so it is a real target and answers the
pointer, while the accent colour keeps it the one action in a row of muted ones.
The viewer selector beside it names the **mode** ("图表" / "Diagram"), so "draw.io"
is not printed twice in one line; the menu it opens then reads "图表" and "纯文本",
two modes rather than a product and a format.

The viewer's own floating toolbar (zoom, fit, print) works inside the pane. Its
snapshot button copies to the clipboard and cannot be made to work from here: the
frame carries `allow="clipboard-write"`, which removes the *permissions policy*
refusal, but the browser still answers *Write permission denied* for a cross-origin
document — an embedder can delegate the policy, never grant the permission itself.
Export through the viewer's print dialog (save as PDF), or through **Open in
draw.io**, where the editor rather than a frame does the export.

The claim is a suffix, not a file type: the viewer menu still lists the plain text
implementation, so the XML source is one click away and an unrelated file merely
named `*.drawio` says so — with the same escape hatch named — instead of drawing
nothing.

### Exporting what is on screen

The icon button in a preview's corner takes the drawing out of the conversation
as **SVG**. It clones the picture the surface is already showing and downloads it
at its natural size: no Host round trip, no CLI, nothing to install.

That is deliberately the only format. A browser cannot write a PDF — only print
one — so a "PDF" button either opens a dialog or hides a round trip to the draw.io
CLI, and neither belongs in a control that says "export". A file that has to be a
PDF comes from `export_diagram`, which runs the real renderer and embeds the
fonts and the diagram along with it.

The SVG carries its fonts by reference rather than embedding them, so it is the
file to look at rather than the file to send; `export_diagram` is the path for a
self-contained artifact.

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
| `index.js` | Host half: publishes `drawioRuntimeDir` for the MCP row's `cwd` |
| `client.js` | Inline card, turn-tail panel, `drawioTurn` definition, sidebar `.drawio` preview, dictionaries |
| `runtime/` | Pinned `@drawio/mcp@1.13.1`; the row starts `node` on its stdio entry. Packed into the tarball, git-ignored in the repository. |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `docs/` | Plugin-detail document and its illustration, one per locale |
| `icon.svg` | Hand-drawn icon |
| `scripts/` | Dev tools, see below |
| `LICENSE`, `THIRD-PARTY-NOTICES.md` | This package's MIT license, and draw.io's Apache-2.0 text |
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

Only `prepare-runtime.mjs`, `repatch.mjs` and `validate.mjs` are published; the
rest are development tools in this repository.

| Script | Purpose |
|---|---|
| `render.mjs` | Render a `.drawio` file **or** a draw.io URL to PNG via headless Edge |
| `theme.mjs` | Re-skin a `.drawio` file with a palette (`dark`, `mono`) without touching geometry |
| `repatch.mjs` | Re-apply the vendored edits after `npm install`; idempotent |
| `prepare-runtime.mjs` | `npm ci` in `runtime/` + `repatch.mjs`; the `prepack` entry point |
| `validate.mjs` | Check the manifest, locales, patch YAML (including `!!js`) and icon |
| `probe.mjs` | Handshake the stdio server and list its tools without DSH |
| `inspect-url.mjs` | Decode a shared draw.io link and print its labels |
| `session-timeline.cjs` | Print one stored session's tool timeline (for "why didn't X happen") |
| `read-session.cjs` | Decompress a stored session log to text |

### Vendored patch

`runtime/node_modules/@drawio/mcp/src/index.js` carries three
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

Any install reverts all three — `npm run prepare-runtime` re-applies them, and
`scripts/repatch.mjs` exits non-zero rather than leaving an unpatched server
running. Each edit is recognised by its own sentinel, so a newer patch is applied
to a file that already carries an older one. Restart DSH afterwards so the child
reloads.

## Limitations

- `open_drawio_*` returns a link and never writes a file. Four tools write:
  `save_diagram` writes a `.drawio` (`create` refuses an existing file,
  `replace` backs it up first and returns a cell-level diff; `png` / `verify`
  render it through the CLI), `export_diagram` turns a saved file into svg /
  png / pdf / html / xml / jpg / json, `convert_diagram` turns a file draw.io
  opens into a `.drawio`, and `arrange_diagram` lays out one page of a saved
  document. The last three need draw.io Desktop; a replaced target is backed up
  first.
- Opening a diagram always creates a new untitled diagram; it can never modify a
  file saved in the cloud.
- The page tools accept local paths ending in `.drawio` or `.xml` only.
- The preview's own button exports SVG only: a browser cannot write a PDF, and a
  PDF control there would mean either a print dialog or a Host round trip behind
  a control that says "export". A PDF or PNG deliverable comes from
  `export_diagram` through the CLI, or from `scripts/render.mjs` (PNG, headless
  Edge) without it.
- The previews are read-only. Rendering normally uses draw.io's viewer script
  (`viewer.diagrams.net/js/viewer-static.min.js`). When that script cannot load
  and draw.io Desktop is installed, the Host renders the page with the CLI
  instead; with neither, the preview falls back to framing the viewer (which
  needs the same site) or shows the failure line. A profile without the sidebar
  document-preview package simply gets no claim, and the file is shown as text.
- The preview only wants XML. Mermaid and CSV become XML either through the
  draw.io desktop CLI (preferred) or, when it is absent, by rendering Mermaid in
  this page from the `#create=` payload — a second renderer whose layout and theme
  are not quite the editor's. Install draw.io Desktop, or set `DRAWIO_CLI`, if a
  Mermaid preview must match the editor exactly.

## Contributing

Issues and pull requests are welcome at
[github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp).

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm run prepare-runtime   # binds the vendored server into runtime/
npm test                  # syntax + manifest, locale, patch and icon checks
```

`npm test` is the same check CI runs. A change to `cordis.patch.yml` must keep the
MCP row free of absolute paths — CI greps for them — and a change to `client.js`
should be tried against a live DSH, because the client half only exists inside the
Web UI.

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

- **Diagram content never leaves the machine.** The document travels inside the URL
  fragment (`#R…`), which the browser decodes locally; the server never sends it
  anywhere. Only the viewer/editor site and the CDN assets are fetched.
- **The file tools read and write files the agent names.** `list_pages`,
  `get_page`, `set_page`, `save_diagram`, `export_diagram`, `convert_diagram`
  and `arrange_diagram` accept `.drawio` / `.xml` paths (and `convert_diagram`
  also reads `.vsdx`, `.mmd` and `.csv`); `runtime/…/pages.js` enforces the page
  suffixes. They inherit DSH's file policy, so under `read-only` they cannot
  write; under a permissive preset they can rewrite any matching file the
  process can reach. Treat a diagram path like any other write the agent
  proposes.
- **The CLI runs locally.** The four file-writing tools start the installed
  draw.io Desktop CLI on the paths the agent names (and on temporary copies),
  with a private Electron profile; *Open in desktop* launches the application
  with the user's own profile instead, so an open window receives the file. A
  document's remote images or libraries can be fetched, exactly as opening it
  in draw.io would; the document itself is never uploaded.
- **Desktop actions are Host-scoped.** `/drawio/status`, `/drawio/render`,
  `/drawio/open` and `/drawio/open-file` are owner-only Host routes. The card
  sends diagram XML, never a path, and rendering writes only generated files
  under the plugin's own cache. The sidebar sends its `dsh-resource://file/
  session/…` address; the Host resolves it against that Session's workspace
  root, refuses anything outside it, and resolves symlinks first.
- **Writes are atomic and structural.** `set_page` refuses a full `<mxfile>` and
  refuses content containing `<diagram>`, and it writes through a temp file plus
  rename, so a failed edit cannot truncate the original. `save_diagram`,
  `convert_diagram` and `arrange_diagram` back up a replaced target first.
- **No browser is opened implicitly.** `DRAWIO_BROWSER=off` is the shipped
  default; only the card's and sidebar's own buttons open the editor or the
  desktop application.

Report a vulnerability privately — see [`SECURITY.md`](SECURITY.md). Please do not
open a public issue for one.

## License

MIT — see [`LICENSE`](LICENSE). The draw.io MCP server it starts is Apache-2.0; see
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
