# draw.io diagrams for DSH

Mounts the official draw.io MCP tool server (`@drawio/mcp`) as a stdio MCP
server and renders its diagrams in the conversation, so the agent's tools appear
as `mcp__drawio__*` and each result becomes a preview instead of a browser tab.

## Install

```bash
# into a profile that already runs DSH
dsh plugin --profile web add dsh-drawio-mcp
```

The tarball carries the pinned `@drawio/mcp@1.13.1` server it starts, already
patched, so install runs no build scripts, needs no network and asks pnpm for no
build approval. `npm pack` binds that copy through `prepack`; to rebuild it after
editing `runtime/`:

```bash
npm run prepare-runtime
```

Restart DSH afterwards: the MCP row is composed at boot.

## Requirements

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0`** — declared as
  `engines.dsh`, so Plugin Manager refuses a host outside that range. It spans the
  published channel (`latest` = 0.2.2-rc.5) and the 0.2.3 alphas; the two clauses
  are separate because SemVer only lets a prerelease match a range whose
  comparator carries a prerelease on the same major.minor.patch. The client half
  uses `uiConversation`, `locale` and `documentPreviews`.
- **Node ≥ 22.19.0** — the sidebar preview compresses the document with
  `CompressionStream('deflate-raw')` and computes the fragment itself.
- **Network on first use** — the framed viewer, the ELK bundle, the shape index
  (≈4.8 MB once) and the icon service are fetched, not shipped. Offline, a diagram
  still renders from its own fragment, but fit, `search_shapes` and icons degrade.

## What it does

**Eight MCP tools.** Three create diagrams, the rest support them.

| Tool | What it does |
|---|---|
| `open_drawio_xml` | Draw from mxGraph XML; optional `lightbox`, `dark`, `postLayout: elk`, `direction`, `routing: libavoid` |
| `open_drawio_mermaid` | Convert Mermaid (28 types) to an editable diagram |
| `open_drawio_csv` | Convert CSV rows to a diagram (org charts, tables) |
| `get_drawio_reference` | The full XML or Mermaid authoring reference |
| `search_shapes` | ~10,000 library shapes, returned as ready-to-use style strings |
| `list_pages` / `get_page` / `set_page` | Read and rewrite one page of a local `.drawio` file |

**Three places a diagram appears.**

- An inline card in the tool's own row, during and after the call.
- A collapsible panel at the **turn tail** — one per turn that drew something,
  so earlier turns keep their diagram after the tool rows collapse.
- A **sidebar preview** for a saved `.drawio` file, so opening one from the right
  Sidebar's Files page shows the diagram instead of its XML.

**No browser unless asked.** `DRAWIO_BROWSER=off` keeps the server from opening
a tab; the card's own *Edit in browser* button is the only thing that opens the
draw.io editor.

## How it works

Each `open_drawio_*` call deflates the diagram, base64-encodes it into the URL
fragment, and hands back that URL. The diagram never leaves the machine: the
fragment is decoded by draw.io in the client. Beforehand the server repairs and
normalizes the XML — leaked tool-call tags, unescaped characters, edge
parenting, missing edge geometry, undersized containers.

The client half (`client.js`) adds two contributions:

- three `tool.call.toolview` entries keyed by tool name — the inline card;
- a **Turn-scoped conversation definition** (`drawioTurn`) that folds that
  turn's `tool/call` and `tool/result` events into `{ diagrams }` and publishes
  it with `buildLocationData`, plus a `conversation.chat.turnTail` entry that
  reads `turn.data.get('drawioTurn')`.

Deriving the panel from the session log rather than client memory is what makes
it per-turn and impossible to leak across sessions. Visible text goes through the
Client locale service under the `drawio` namespace.

The definition is registered through `ctx.inject(['uiConversation'], …)`, not
`ctx.get()` inside `apply`: the conversation service is not guaranteed to exist
while this Client module applies, and a registration that silently never happens
costs every turn panel.

### Saved files in the right Sidebar

Any file opened in the right Sidebar is rendered by the `text` document tab,
which asks `documentPreviews` which implementation claims the file's suffix. Two
further registrations, both public extension points of that package:

- `documentPreviews.register` with `extensions: ['drawio', 'drawio.xml']`,
  `priority: 'extension'` and `loading: 'bytes-complete'` — this claims the
  suffix, so the file is read once as bytes and handed to the body;
- `slots.register` on the keyed `sidebar.right.tab.document` under the same id —
  the body that draws it.

The body rebuilds the fragment the viewer expects —
`#R` + base64 of `deflateRaw(encodeURIComponent(xml))`, the same representation
`scripts/render.mjs` writes — and frames `viewer.diagrams.net`. Compression is
the browser's own `CompressionStream('deflate-raw')`; the file never needs a Host
round trip, and a multi-page `<mxfile>` keeps every page and page name.

The pane is the sidebar's width, so a dense diagram fits to it and no longer
reads. A keyed `sidebar.right.tab.document.action` — the same fragment, pointed
at `app.diagrams.net` — puts **Open in draw.io** in the toolbar before the
reload control, where the diagram can be zoomed and panned at full window size.
That is the same destination the card's own *Edit in browser* button opens.

That action is a control, not a caption: the same 28px height, radius and hover
surface as the row's own icon buttons, so it is a real target and answers the
pointer, while the accent colour keeps it the one action in a row of muted ones.
The viewer selector beside it names the **mode** ("图表" / "Diagram"), so
"draw.io" is not printed twice in one line; the menu it opens then reads
"图表" and "纯文本", two modes rather than a product and a format.

The viewer's own floating toolbar (zoom, fit, print) works inside the pane. Its
snapshot button copies to the clipboard and cannot be made to work from here:
the frame carries `allow="clipboard-write"`, which removes the *permissions
policy* refusal, but the browser still answers *Write permission denied* for a
cross-origin document — an embedder can delegate the policy, never grant the
permission itself. Export through the viewer's print dialog (save as PDF), or
through **Open in draw.io**, where the editor rather than a frame does the
export.

The claim is a suffix, not a file type: the viewer menu still lists the plain
text implementation, so the XML source is one click away and an unrelated file
merely named `*.drawio` says so — with the same escape hatch named — instead of
drawing nothing.

### Only loaded turns have panels

The panel can only describe turns the Client has loaded, and the UI opens a
session with a **windowed** view of its log: `HISTORY_PAGE_OPTIONS` asks for
`maxMessages: 500` with `turnWindow: { minMessages: 50, minTurns: 2 }`, and the
host's `paginate` cuts at the second-from-last `turn/start`. Reopening a long
session therefore starts at roughly the last two turns.

A turn outside that window has no events to fold, so it has no panel — and if
those last turns drew nothing, the reopened conversation shows no panel at all
even though every earlier diagram is still in the log. Scrolling up calls
`loadOlder()`, which prepends the older page and folds it, and the panels appear
in the turns that come into view. The diagram itself is never lost: it is in
`tool/result` for as long as the session exists.

## Layout

| Path | Role |
|---|---|
| `package.json` | Bundle manifest: `dsh.bundle.patch` + `dsh.client`, `engines.node` |
| `cordis.patch.yml` | Two rows: the `dsh-mcp-client` stdio server and this package's Host half |
| `index.js` | Host half — publishes the vendored runtime's location to the MCP row, and refuses to start when that runtime is missing |
| `client.js` | Inline card, turn-tail panel, `drawioTurn` definition, sidebar `.drawio` preview, dictionaries |
| `runtime/` | Pinned `@drawio/mcp@1.13.1`; the row starts `node` on its stdio entry. Packed into the tarball, git-ignored in the repository. |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `icon.svg` | Hand-drawn icon |
| `scripts/` | Dev tools, see below |
| `LICENSE`, `THIRD-PARTY-NOTICES.md` | This package's MIT license, and draw.io's Apache-2.0 text |
| `CHANGELOG.md` | Release notes per version |
| `.github/workflows/ci.yml` | Syntax, manifest, path-leak and tarball checks |
| `diagrams/` | Output directory for saved diagrams (not part of the package) |

## Configuration

Editing `cordis.patch.yml` and recomposing is the whole configuration.

| Setting | Default | Meaning |
|---|---|---|
| `command` | `!!js process.execPath` | The Node already hosting DSH. Do not hardcode an absolute path: it breaks on every nvm switch. |
| `cwd` | `!!js ctx.get('drawioRuntimeDir')` | Where the pinned server lives, published by this bundle's Host half from its own `import.meta.url` (see `index.js`). It is never derived from a package name or from the profile's layout, because a profile mounts the bundle under its install name — `dsh-drawio` for a local link, the package name from the registry — and the two disagree after any rename. The child's script argument is relative to it. |
| `env.DRAWIO_BROWSER` | on | `off` returns the link without opening a tab |
| `env.DRAWIO_BASE_URL` | `https://app.diagrams.net/` | Point at a self-hosted instance |
| `env.DRAWIO_ICON_SERVICE_URL` | `https://icons.diagrams.net/api/icons` | Brand/concept icons for `search_shapes`; `off` disables |
| `env.DRAWIO_ELK_URL` | draw.io CDN | Override the ELK bundle (http URL or local file path) |
| `env.DRAWIO_SHAPE_INDEX_URL` | jsdelivr | Override the shape index (≈4.8 MB on first `search_shapes`) |

`toolLoading` is deliberately left at `eager`. The eight descriptions are long
(`open_drawio_xml` carries the whole XML ruleset), so `on-demand` would save
tokens — but this plugin is used frequently enough that paying a `load_tools`
round trip every time costs more than the tokens.

`runtime/` is pinned to `@drawio/mcp@1.13.1`. Its `node_modules` is not in git —
`npm run prepare-runtime` reproduces it from `runtime/package-lock.json` and
re-applies the patch — but `prepack` runs the same script, so the published
tarball ships the tree and an install never downloads it. To upgrade: edit
`runtime/package.json`, run `npm run prepare-runtime`, then restart DSH so the
child starts the new server.

## Drawing conventions this repository settled on

These came from real defects; they are the difference between a diagram that
looks right and one that has a line through a box.

- **Hand-placed XML:** pass `routing: "libavoid"`. It reroutes connectors
  *around* shapes while keeping your vertex positions.
- **`postLayout: "elk"`** is for Mermaid flowcharts with ≥20 nodes, ≥3 decisions,
  a back-edge, or ≥3 endpoints. **Never** for XML with swimlanes or nested
  containers — it re-places everything and destroys the nesting. It is also
  mutually exclusive with `routing`.
- **Phone/card frames:** make the frame a `swimlane` so the title band is drawn
  by the shape and clipped by its rounded outline. Overlaying a square header
  rectangle on a rounded frame is what makes corners stick out.
- **Outgoing controls** go on the side the edge leaves toward; a button sitting
  inboard of its neighbours forces the connector through them.
- **Render before delivering.** SVG/XML alone will not reveal a crossing line or
  a clipped corner; `scripts/render.mjs` will.

## Scripts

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

## Vendored patch

`runtime/node_modules/@drawio/mcp/src/index.js` carries two
`DSHPATCH(drawio-mcp-dsh)` edits to the text every `open_drawio_*` result ends
with. Upstream tells the model to hand the user the URL, which repeats a link
the conversation card already offers; the patch says not to. Any install reverts
both — `npm run prepare-runtime` re-applies them, and `scripts/repatch.mjs` exits
non-zero rather than leaving an unpatched server running. Restart DSH afterwards
so the child reloads.

## Limitations

- There is no save tool: `open_drawio_*` returns a link and never writes a file.
  Producing a `.drawio` file is a separate step (write the XML, then verify with
  `list_pages` / `get_page`).
- Opening a diagram always creates a new untitled diagram; it can never modify a
  file saved in the cloud.
- The page tools accept local paths ending in `.drawio` or `.xml` only.
- Export to PNG, SVG or PDF is not part of this server. `scripts/render.mjs`
  covers PNG locally; other formats need draw.io Desktop's CLI.
- The sidebar preview is read-only and needs `viewer.diagrams.net` reachable: the
  fragment carries the document, but the viewer application itself is that site.
  A profile without the sidebar document-preview package simply gets no claim,
  and the file is shown as text.

## Releasing

Publishing is driven by a GitHub Release, so the tag, the changelog and the
published tarball cannot drift apart:

1. Bump `version` in `package.json` and move the changelog's `## Unreleased`
   entries into the matching `## <version>` section.
2. `git commit`, then tag exactly `v<version>` and push both.
3. Draft a GitHub Release on that tag and publish it.

`.github/workflows/release.yml` then checks that the release tag equals the
manifest version, runs `npm publish` against the public registry, and attaches
an npm provenance attestation. A release marked **pre-release** publishes under
the `next` dist-tag instead of `latest`.

The npm token used by the workflow lives in the repository secret `NPM_TOKEN`; the
package's `publishConfig` pins `registry.npmjs.org` so a contributor whose local
`registry` is a mirror still publishes to the right place. Never run
`npm publish` from a checkout that still has uncommitted changes — `prepack` binds
the runtime into the tarball, but the attestation points at the pushed commit.

## Security

- **Diagram content never leaves the machine.** The document travels inside the
  URL fragment (`#R…`), which the browser decodes locally; the server never sends
  it anywhere. Only the viewer/editor site and the CDN assets are fetched.
- **The page tools read and write files the agent names.** `list_pages`,
  `get_page` and `set_page` accept any path ending in `.drawio` or `.xml`
  (`runtime/…/pages.js` enforces the suffix, nothing more). They inherit DSH's
  file policy, so under `read-only` they cannot write; under a permissive preset
  they can rewrite any matching file the process can reach. Treat a diagram path
  like any other write the agent proposes.
- **Writes are atomic and structural.** `set_page` refuses a full `<mxfile>` and
  refuses content containing `<diagram>`, and it writes through a temp file plus
  rename, so a failed edit cannot truncate the original.
- **No browser is opened implicitly.** `DRAWIO_BROWSER=off` is the shipped
  default; only the card's own button opens the editor.

## License

MIT — see `LICENSE`. The draw.io MCP server it starts is Apache-2.0; see
`THIRD-PARTY-NOTICES.md`.
