# Internals

**English** · [简体中文](INTERNALS.zh.md)

[Back to README](../README.md)

How the plugin turns MCP results into local previews, how on-demand online
editing and saved-file previews work, and why turn panels behave the way they do.
User-facing behavior lives in the [User guide](USAGE.md); repository layout,
scripts and the vendored patch are in [CONTRIBUTING.md](../CONTRIBUTING.md).

**Contents** · [How it works](#how-it-works) ·
[Online editing (without Desktop)](#online-editing-without-desktop) ·
[Saved files in the right Sidebar](#saved-files-in-the-right-sidebar) ·
[Downloading the document](#downloading-the-document) ·
[Only loaded turns have panels](#only-loaded-turns-have-panels)

## How it works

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

## Online editing (without Desktop)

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

## Saved files in the right Sidebar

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

## Downloading the document

The down-arrow icon button in a local preview's toolbar saves the diagram's
source as **Download .drawio**. It writes the complete document —
every page included — from its original XML, with no Host round trip, no CLI and
nothing to install. A Mermaid or CSV `#create=` link has no `.drawio` document of
its own; that button reads **Download source** and saves the `.mmd` or `.csv`
source instead.

This replaces the old **Export SVG** action. For an SVG, PNG or PDF deliverable,
use `export_diagram`: it runs the real draw.io Desktop renderer, covers every
export format and embeds the fonts and the diagram itself. You can also open the
preview in draw.io Desktop from the Sidebar and save from there.

## Only loaded turns have panels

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

## See also

- [User guide](USAGE.md) — tools, requirements, configuration and troubleshooting
- [Security model](SECURITY-MODEL.md) — data paths, file access and editor isolation
- [Contributing](../CONTRIBUTING.md) — repository layout, scripts, vendored patch and releases
