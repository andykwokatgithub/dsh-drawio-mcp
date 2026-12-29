# User guide

**English** · [简体中文](USAGE.zh.md)

[Back to README](../README.md)

Tools, preview surfaces, requirements, configuration, troubleshooting, limitations
and the drawing conventions this repository follows.

**Contents** · [Tools](#tools) · [Where diagrams appear](#where-diagrams-appear) ·
[Quick start](#quick-start) · [Requirements](#requirements) ·
[Configuration](#configuration) · [Troubleshooting](#troubleshooting) ·
[Limitations](#limitations) · [Drawing conventions](#drawing-conventions)

## Tools

Twelve MCP tools are available under `mcp__drawio__*`.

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

## Where diagrams appear

A diagram shows up in three places:

- An inline card in the tool's own row, during and after the call.
- A collapsible panel at the **turn tail** — one per turn that drew or delivered
  a diagram, so earlier turns keep their diagram after the tool rows collapse.
- A **sidebar preview** for a saved `.drawio` file, so opening one from the right
  Sidebar's Files page shows the diagram instead of its XML.

### Preview controls

Every locally rendered preview (Desktop render or the bundled viewer) carries its
own controls: zoom, a Fit / 1:1 toggle, drag to pan, the page list when a file
holds more than one page, and a **Download .drawio** icon button: it saves the
complete `.drawio` document, with no Host round trip, no CLI and nothing to
install. A Mermaid or CSV `#create=` link has no `.drawio` document, so its button
is **Download source** and saves the `.mmd` or `.csv` source. The button names
itself in a tooltip and to a screen reader, and carries hover, press and
keyboard-focus states. Without Desktop the toolbar also offers **Edit online**:
only that click loads the official embedded editor, and **Download edited copy**
saves the result as a new `.drawio` without modifying the original file.

The bar sits centred under the drawing, at every zoom. It does not move when the
surface scrolls: a control that shifts while the user is zooming reads as the
surface answering something they did not ask.

### Browser and online editor

**No browser and no online editor unless asked.** `openBrowser` defaults to off;
the card's and sidebar's **Open in web app** controls open
`https://app.diagrams.net/`, while *Open in desktop* launches the installed
application. Desktop is preferred for previews, export, conversion and opening
when installed. Without Desktop,
**the bundled viewer/Mermaid/CSV table renders a local read-only preview
immediately**. Editing is an explicit second step: **Edit online** opens a large
dialog that loads the official `embed.diagrams.net` editor on demand. Offline,
timeout or editor errors produce clear, recoverable messages while the local
preview and original file stay untouched. `app.diagrams.net/#R` opens in a new tab
only when the user clicks it: it is an escape hatch, never an iframe or the
default first paint.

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
  keeps a legacy string fallback for 0.3, described in
  [Internals](INTERNALS.md#how-it-works).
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
  or `.csv` source for a Mermaid/CSV link); it no longer exports SVG. An SVG, PNG
  or PDF deliverable comes from `export_diagram` through the CLI, or from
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

## Drawing conventions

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

## See also

- [Internals](INTERNALS.md) — how previews, online editing and turn panels are implemented
- [Security model](SECURITY-MODEL.md) — where diagrams go and what the file tools can access
- [Contributing](../CONTRIBUTING.md) — development setup, tests, repository layout and releases
