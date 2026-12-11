# Changelog

## Unreleased

### Changed

- The **PDF** button makes a PDF file, not a print dialog. A browser cannot
  write one — only print one — so the Host does: the page posts the document to
  `/drawio/pdf`, the bundle runs `drawio -x -f pdf -e --crop -a` against a
  temporary copy and streams the bytes back. `--crop` keeps each page the
  drawing's own size instead of A4 (without it a wide diagram is scaled onto
  paper), `-e` keeps the diagram reopenable in draw.io, and `-a` exports every
  page: a multi-page document is one file, and a PDF of it missing pages is not
  that file. The page on screen was only ever a view of the document, so the
  Client lifts every page back into one `<mxfile>` before posting it.
  `--crop` also leaves the drawing against all four edges and the CLI's `-b` is
  ignored by it, so the finished file gets a 28 pt (~10 mm) margin instead: each
  page object is restated with a wider `/MediaBox` and a new cross-reference
  stream is appended to point at it — a PDF revision, not a rewrite. One export
  runs at a time — the CLI is Electron and takes seconds — and the button
  disables itself with a spinner while it waits.
  Without draw.io Desktop the route answers `{ available: false }`, the button
  relabels itself **Print / Save as PDF**, and the print path takes over, with
  the same margin. That path prints the page on screen: rendering every other
  page would mean a second viewer pass per page.
  A Mermaid preview exports from its source, not from a document: the Client
  posts `{ kind: "mermaid", text }` and the Host writes the source to a `.mmd`,
  which the same CLI imports. Before this, a Mermaid diagram had no document to
  hand over, so its PDF button could only print — the one case where the icon
  fell back while every draw.io preview beside it downloaded a file.
  The route keeps the Web server's default authorization (a live Peer), so a
  request from any other site is refused before the CLI is started.

### Added

- Every preview's toolbar now carries **SVG** and **PDF** beside the zoom
  controls. SVG serializes the drawing the surface is already showing and
  downloads it at its natural size, with no Host round trip; its fonts are
  referenced rather than embedded, so `export_diagram` remains the path when a
  self-contained file matters.
  Both are icon buttons rather than the words "SVG" and "PDF": a curve with its
  two anchors for vector, a page with a folded corner for the document, drawn in
  the same 14px * 1.4px outlined style as the rest of the plugin rather than
  pulled from a font. The format is the only thing the picture has to separate,
  so the action lives in `title` and `aria-label` — which now actually resolve
  through the locale ("导出 SVG" / "Export SVG"); they were wired into neither
  label dictionary before, so both buttons always announced the bare "SVG" and
  "PDF" in every language. Every toolbar control, not just the new two, gained
  hover, pressed and keyboard-focus states: the focus ring appears only for
  `:focus-visible`, so a pointer click does not paint one.
- `export_diagram`: export a saved `.drawio` file to svg / png / pdf / html /
  xml / jpg through the draw.io CLI. The parameters are deliberately eight —
  `format` (or `formats` for several at once), `out`, `scale`, `border`,
  `transparent`, `theme`, `size`, `page` / `pages` / `allPages`, `layers` —
  rather than the CLI's whole surface. SVG tells the CLI to embed its fonts, so
  a shared file cannot fall back to another face, and `-e` keeps it reopenable.
  An existing output is reported as a conflict instead of being overwritten;
  the CLI's own `-k` was rejected for that job because it renames the file to
  `<name>-1.svg` instead of refusing, which hands the caller a path that does
  not match what was written.
- The Mermaid/CSV conversion cache now includes the CLI's version (`-V`) in its
  key: upgrading draw.io changes what Mermaid compiles to, and the old cache
  kept serving the previous diagram. Conversions also pass `-u`, so the XML
  comes back uncompressed.
- `save_diagram`'s PNG export goes through `export_diagram` instead of repeating
  the CLI call.
- `save_diagram`, the tool that closes the delivery loop: it writes a diagram to
  a `.drawio` file, which no other tool ever did. Its defaults are conservative —
  `mode: "create"` refuses an existing file, so a guessed path cannot overwrite a
  diagram the user drew by hand. `mode: "replace"` copies the file to
  `<name>.bak-<stamp>` (three newest kept), swaps one page and returns a
  cell-level diff. Identical content is not written at all, so repeated calls do
  not churn the working tree, and the write is atomic. `png: true` exports
  `<name>.png` with the diagram embedded (`-e -s 2`), and `verify: true` renders
  the file back through the draw.io CLI and fails when it produces no SVG.
- `set_page` now goes through the same path: it backs the file up before swapping
  a page and reports `Diff: +n -n ~n`, so an edit that used to be invisible is
  now reversible and summarised.

### Changed

- The Mermaid and CSV tools convert their source to draw.io XML with the draw.io
  desktop CLI, when it is installed, and return a `#R` link: the link is now the
  diagram instead of the `#create=` recipe draw.io would have to convert in the
  browser. A preview therefore draws a Mermaid diagram with draw.io's own
  converter and renderer — the same one the editor opens — instead of loading a
  second Mermaid runtime from a CDN whose version and theme drift from the
  editor's. The conversion runs before the link is built (`runtime/normalize-via-cli.mjs`,
  applied by `scripts/repatch.mjs`), caches its result by source hash, and is
  bounded by `DRAWIO_CLI_TIMEOUT_MS`. Without the CLI, or when it fails or times
  out, the stock `#create=` link is kept. `DRAWIO_CLI` points the server at a
  non-standard executable; `DRAWIO_NORMALIZE=off` restores the previous behaviour.
- Every diagram preview — the conversation card, the turn panel, the Sidebar
  document tab and its window dialog — now renders the document in this page with
  draw.io's viewer script and keeps only the resulting SVG, instead of framing
  `viewer.diagrams.net`. Zoom, pan and fit belong to the plugin: the surface is
  sized document × scale, so every corner of the drawing is a scroll position. The
  framed viewer sized a scroll canvas of its own and shifted it inside the frame,
  which left the top-left strip of a zoomed page unreachable.
- Each preview carries its own controls: `−`, a **Fit / 1:1** toggle, `+`, drag to
  pan, and the wheel zooms at the pointer without a modifier. The toggle
  alternates between the whole drawing and its real pixel size — the viewer draws
  on a stage of its own, so 1:1 is that stage scale inverted. Two gestures stay
  with the surrounding scroller: scrolling down while the whole drawing is already
  in view, and a wheel at either zoom limit. The framed viewer stays as the
  fallback when the viewer script cannot be loaded, so an offline profile still
  shows a diagram.
- A multi-page document is paged in place: `‹ 1/3 ›` beside the zoom controls,
  and only when the file holds more than one page. The count itself opens the
  page list — a narrow pane cannot afford a second entry point beside two
  steppers — and closes on a click elsewhere or Escape. Pages stored compressed
  inside `<diagram>` are inflated the same way a share link's fragment is, so an
  editor-saved file pages exactly like an exported one.
- **View in window** — the turn panel's dialog — is sized by the window instead of
  a fixed cap: the scrim keeps a 20px margin and the dialog fills it (up to
  2600px wide), where `min(1400px, 94vw)` × `86vh` left a wide screen's drawing in
  a box about half its width. Filling the scrim's padded box also keeps a
  scrollbar's width out of the arithmetic that `100vw` would have counted twice.

### Fixed

- A `#R` link's base64 is URI-encoded — the link builder writes `+`, `/` and `=`
  as `%2B`, `%2F` and `%3D` — and `atob` rejects all three, so decoding a share
  link failed and every preview that started from a link fell back to framing
  `viewer.diagrams.net`: the conversation card, the turn panel and its window
  dialog kept draw.io's own toolbar and canvas quirks, while the Sidebar, which
  receives the file's bytes directly, painted its document in this page. The
  fragment is now decoded before it is inflated, so all four entry points share
  one renderer.
- A Mermaid or CSV diagram reaches the plugin as a `#create=` link. A Mermaid one
  is now rendered in this page by Mermaid itself and shares the surface, zoom
  controls and page list with a document preview; a CSV one is framed, since its
  import is draw.io-only. Either way the preview appears instead of sitting
  empty.
- A preview no longer waits on "drawing the diagram" forever: a document that
  produced no page, or one that failed to render, now shows the framed viewer or
  the failure line. Only an `#R` link carries a document this page can draw, and
  every other shape is decided before the local renderer is asked.

## 0.3.2 — 2026-12-08

### Added

- A plugin-detail page: `docs/DETAIL.md` and `docs/DETAIL.zh.md` each reference
  one text-free 640×300 illustration, declared through `meta.detail` in both
  locales, so Plugin Manager shows a feature image instead of falling back to
  the README.
- `SECURITY.md` and `CONTRIBUTING.md`: a private reporting path, and the
  development setup, CI rules and pull-request conventions, linked from both
  READMEs.

### Changed

- `scripts/validate.mjs` checks the declared detail documents: the file exists,
  holds exactly one image line, the image exists beside it, and the illustration
  declares no `<script>`, no `<text>` and no remote reference.
- CI validates on the manifest's floor Node version (`22.19.0`) as well as on the
  latest `22.x`, so `engines.node` cannot drift away from what is tested.

## 0.3.1 — 2026-12-08

### Added

- A Simplified Chinese README (`README.zh-CN.md`) with a language switch at the
  top of both files, so the plugin reads natively for the audience it is mostly
  used by as well as for English speakers.

### Changed

- The README was rewritten around what a reader looks for: badges, install from
  the registry and from a checkout, a quick-start example, a troubleshooting
  table, and the internals grouped under one heading.
- The client's fallback dictionary now follows the browser's language instead of
  always answering in Chinese: without the locale service, a Chinese browser gets
  Chinese and every other browser gets English.
- `scripts/validate.mjs` fails when `locale/en.json` and `locale/zh.json` do not
  carry the same keys with non-empty strings, so a half-translated locale cannot
  ship silently.

## 0.3.0 — 2026-12-08

First public release. The package was developed locally as `@local/drawio-mcp`;
0.3.0 is the first version published under the name **`dsh-drawio-mcp`** — the
unscoped `dsh-drawio` on npm belongs to another author.

### Added

- A `.drawio` preview in the right Sidebar, registered through the public
  `documentPreviews` extension point, with a mode menu that keeps the plain text
  viewer one click away.
- An **Open in draw.io** toolbar action beside that preview, pointing at the same
  fragment the framed viewer uses.
- A collapsible panel at each turn's tail, folded from the session log rather than
  from client memory, so a reload or a second session cannot mix diagrams.
- A focused modal preview (⤢) that mounts its frame only after the dialog has laid
  out, so the viewer fits the size it will actually have.

### Changed

- Renamed to `dsh-drawio-mcp`; the client module id and the sidebar preview id
  follow the package name. The tool namespace (`mcp__drawio__*`), the locale
  namespace and the `drawioTurn` projection key are unchanged, so existing
  sessions keep their panels.
- `engines.dsh` accepts `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0`: the
  published `latest` channel and the 0.2.3 alphas. SemVer matches a prerelease
  only against a range that carries a prerelease on the same major.minor.patch,
  so one clause alone would reject the other channel.
- The framed viewer now asks for `border=0`. The editor link carries a 10px page
  margin meant for a browser tab; in a frame that margin is dead space the viewer
  still counts when it fits the page.
- `cordis.patch.yml` takes the MCP row's `cwd` from the bundle's own Host half
  (`drawioRuntimeDir`, computed from `import.meta.url`) instead of an absolute
  checkout path or the package name, so a link, an alias, the published name and
  a future scoped publish all resolve.
- `runtime/node_modules` is no longer assumed to exist: `scripts/prepare-runtime.mjs`
  reproduces it from `runtime/package-lock.json` and re-applies the vendored patch.
  It runs on `prepack`, so the tarball ships the tree, and an install runs no
  build scripts at all.

### Fixed

- The MCP row started the server from a `cwd` built out of the package **name**
  (`node_modules/dsh-drawio-mcp/runtime`). A profile mounts a bundle under the
  name it was installed with, so once the package was renamed the two disagreed,
  the directory did not exist, and `child_process.spawn` reported the missing
  directory as `spawn C:\...\node.exe ENOENT`; the row never activated and the log
  read as a broken Node install. `scripts/validate.mjs` now rejects any
  `cwd`/`args` that spells the package name again.
- A long turn's earlier diagrams stayed invisible after reopening the session until
  the transcript was scrolled; the panel is now derived per turn from the log.
- `search_shapes` results and the XML reference no longer repeat the editor URL in
  the model-facing text.

### Known limitations

- No save or export tool: a diagram is returned as a link, never written to disk.
  Use `scripts/render.mjs` for a local PNG.
- The viewer, the ELK bundle, the shape index and the icon service are fetched from
  the network; offline, diagrams still render but fit/search/icons degrade.
