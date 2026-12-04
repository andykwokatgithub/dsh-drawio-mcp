# draw.io diagrams for DSH

Mounts the official draw.io MCP tool server (`@drawio/mcp`) as a stdio MCP
server and renders its diagrams in the conversation, so the agent's tools appear
as `mcp__drawio__*` and each result becomes a preview instead of a browser tab.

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

**Two places a diagram appears.**

- An inline card in the tool's own row, during and after the call.
- A collapsible panel at the **turn tail** — one per turn that drew something,
  so earlier turns keep their diagram after the tool rows collapse.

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
| `index.js` | Host half (`apply()` only) — the row exists so the bundle has its own entry |
| `client.js` | Inline card, turn-tail panel, `drawioTurn` definition, dictionaries |
| `runtime/` | Pinned `@drawio/mcp@1.13.1`; the row starts `node` on its stdio entry |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `icon.svg` | Hand-drawn icon |
| `scripts/` | Dev tools, see below |
| `diagrams/` | Output directory for saved diagrams (not part of the package) |

## Configuration

Editing `cordis.patch.yml` and recomposing is the whole configuration.

| Setting | Default | Meaning |
|---|---|---|
| `command` | `!!js process.execPath` | The Node already hosting DSH. Do not hardcode an absolute path: it breaks on every nvm switch. |
| `env.DRAWIO_BROWSER` | on | `off` returns the link without opening a tab |
| `env.DRAWIO_BASE_URL` | `https://app.diagrams.net/` | Point at a self-hosted instance |
| `env.DRAWIO_ICON_SERVICE_URL` | `https://icons.diagrams.net/api/icons` | Brand/concept icons for `search_shapes`; `off` disables |
| `env.DRAWIO_ELK_URL` | draw.io CDN | Override the ELK bundle (http URL or local file path) |
| `env.DRAWIO_SHAPE_INDEX_URL` | jsdelivr | Override the shape index (≈4.8 MB on first `search_shapes`) |

`toolLoading` is deliberately left at `eager`. The eight descriptions are long
(`open_drawio_xml` carries the whole XML ruleset), so `on-demand` would save
tokens — but this plugin is used frequently enough that paying a `load_tools`
round trip every time costs more than the tokens.

`runtime/` is pinned to `@drawio/mcp@1.13.1`. To upgrade: edit
`runtime/package.json`, `npm install` in `runtime/`, run
`node scripts/repatch.mjs`, then reconfigure the row so the child restarts.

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

| Script | Purpose |
|---|---|
| `render.mjs` | Render a `.drawio` file **or** a draw.io URL to PNG via headless Edge |
| `theme.mjs` | Re-skin a `.drawio` file with a palette (`dark`, `mono`) without touching geometry |
| `repatch.mjs` | Re-apply the vendored edits after `npm install`; idempotent |
| `validate.mjs` | Check the manifest, locales, patch YAML (including `!!js`) and icon |
| `probe.mjs` | Handshake the stdio server and list its tools without DSH |
| `inspect-url.mjs` | Decode a shared draw.io link and print its labels |
| `session-timeline.cjs` | Print one stored session's tool timeline (for "why didn't X happen") |
| `read-session.cjs` | Decompress a stored session log to text |

## Vendored patch

`runtime/node_modules/@drawio/mcp/src/index.js` carries two
`DSHPATCH(drawio-mcp-dsh)` edits to the text every `open_drawio_*` result ends
with. Upstream tells the model to hand the user the URL, which repeats a link
the conversation card already offers; the patch says not to. A `npm install` in
`runtime/` reverts both — run `node scripts/repatch.mjs` afterwards, then
restart the child so the server reloads.

## Limitations

- There is no save tool: `open_drawio_*` returns a link and never writes a file.
  Producing a `.drawio` file is a separate step (write the XML, then verify with
  `list_pages` / `get_page`).
- Opening a diagram always creates a new untitled diagram; it can never modify a
  file saved in the cloud.
- The page tools accept local paths ending in `.drawio` or `.xml` only.
- Export to PNG, SVG or PDF is not part of this server. `scripts/render.mjs`
  covers PNG locally; other formats need draw.io Desktop's CLI.
