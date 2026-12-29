# Security model

**English** · [简体中文](SECURITY-MODEL.zh.md)

[Back to README](../README.md)

Where diagrams are processed, what the local file tools can access and how remote
surfaces are constrained. For reporting a vulnerability, follow the repository
security policy [`SECURITY.md`](../SECURITY.md).

## Where diagrams go

**Where the diagram goes depends on the path.** The MCP server puts the
compressed diagram into the URL fragment of the link it returns; the fragment
is not uploaded with an HTTP request. The conversation card and Sidebar decode
it in the browser. With Desktop, the Client POSTs the diagram XML to this
plugin's own Host routes (`/drawio/render`, `/drawio/open`), which process it
locally through the Desktop CLI. Without Desktop, the bundled
viewer/Mermaid/CSV table processes built-in previews locally without contacting
an external diagram service.

**On-demand online editing is the remote third-party path.** Only after the user
clicks **Edit online** does the Client load scripts from
`https://embed.diagrams.net/` and hand the diagram to that iframe via
`postMessage`. The vendor states that editor data travels client-side; Desktop
and local previews do not load those remote scripts, but remote editor code is in
a position to access the diagram and makes its own asset and operational
requests, including fonts during online Mermaid/CSV imports. Clicking
**Open in web app** hands the `#R` / `#create` fragment to
`app.diagrams.net` directly. Only the legacy unknown-#create path may use
`viewer.diagrams.net`. Use Desktop or the bundled local preview for sensitive
diagrams; do not send them to the public online editor. With a custom `baseUrl`,
the public embed editor is not offered automatically. The shape index, ELK bundle
and icon service may still use external sources.

## Local file access

**The file tools read and write files the agent names.** `list_pages`,
`get_page`, `set_page`, `save_diagram`, `export_diagram`, `convert_diagram`
and `arrange_diagram` accept `.drawio` / `.xml` paths (and `convert_diagram`
also reads `.vsdx`, `.mmd` and `.csv`); `runtime/…/pages.js` enforces the page
suffixes. **They are not DSH-native file tools and do not go through DSH's file
sandbox or `read-only` policy.** They write under the DSH Host process's
permissions and can rewrite matching files that process can reach; the code
uses `node:fs` directly. Treat a diagram path like any other local write the
agent proposes; do not expose these tools to an untrusted agent, or use an
isolated DSH profile/account when strict confinement is required.

## CLI execution

**The CLI runs locally.** The CLI-backed operations (`export_diagram`,
`convert_diagram`, `arrange_diagram`, and `save_diagram` with `png` / `verify`)
start the installed draw.io Desktop CLI on the paths the agent names (and on
temporary copies), with a private Electron profile; *Open in desktop*
launches the application with the user's own profile instead, so an open
window receives the file. A document's remote images or libraries can be
fetched, exactly as opening it in draw.io would; the local CLI does not upload
the document.

## Host routes

**Desktop actions are Host-scoped.** `/drawio/status`, `/drawio/render`,
`/drawio/open` and `/drawio/open-file` are owner-only Host routes. The card
sends diagram XML, never a path, and rendering writes only generated files
under the plugin's own cache. The sidebar sends its `dsh-resource://file/
session/…` address; the Host resolves it against that Session's workspace
root, refuses anything outside it, and resolves symlinks first. The two
`/drawio/assets/*` static routes require authentication but carry no user
data.

## Write safety

**Writes are atomic and structural.** `set_page` refuses content containing
`<diagram>` and writes through a temp file plus rename, so a failed edit
cannot truncate the original. `save_diagram`, `set_page`, `convert_diagram` and
`arrange_diagram` back up a replaced target first.

## Browser behavior

**No implicit browser by default.** `openBrowser` follows `DRAWIO_BROWSER`
(off in the shipped profile); only the card and sidebar's own buttons open
the web app or desktop application. A headless/SDK/ACP profile can set
`openBrowser: true` so `open_drawio_*` opens the browser directly.

## Embedded online editor

**The embedded online editor is constrained.** Its code is mounted only after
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

## Reporting a vulnerability

Report a vulnerability privately — see the repository security policy
[`SECURITY.md`](../SECURITY.md). Please do not open a public issue for one.

## See also

- [User guide](USAGE.md) — tools, requirements, configuration and troubleshooting
- [Internals](INTERNALS.md) — rendering paths, online editor protocol and route details
