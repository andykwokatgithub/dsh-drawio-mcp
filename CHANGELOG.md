# Changelog

## Unreleased

### Added

- **Open in desktop**: the conversation card and its turn-tail panel open their
  document as a scratch copy in draw.io Desktop, and the Sidebar opens the real
  file through its `dsh-resource://` address. The app is launched with the
  user's own profile, so an already-open window receives the file; saving the
  Sidebar's file refreshes its preview in place.
- A preview whose viewer script cannot load now falls back to the Host: the
  installed Desktop CLI renders the page to SVG, and the preview keeps the same
  surface and controls. The framed viewer remains the last resort.
- The conversation card's header and the turn-tail panel's row offer
  **Download .drawio**: each decodes its own `#R` fragment and saves the
  document as `diagram.drawio`, the file to hand to draw.io Desktop. It is
  client-side only — no Host round trip and no CLI.
- `export_diagram` also exports a directory in one batch: one CLI run per
  format over every `.drawio`, `.vsdx`, `.mmd`, `.mermaid` or `.csv` under it
  (`recursive` for subfolders), with `out` required and a per-file `timeout`.
  The CLI flattens output into that directory, so two sources with the same
  basename are refused before anything is written.
- `convert_diagram`: turn a `.vsdx`, `.mmd` / `.mermaid`, `.csv`, `.drawio` or
  `.xml` into a `.drawio` through the draw.io CLI, with optional `layout` and
  `normalize`. `out` defaults to the source name for non-draw.io sources; an
  existing target is refused unless `overwrite=true` and backed up when it is
  replaced; every page is laid out, one CLI run per page.
- `arrange_diagram`: lay out one page of a saved document with the CLI's own
  presets or the Layout dialog's JSON. It backs the file up, returns a
  cell-level diff, and leaves an already-arranged page untouched.
- `export_diagram` can also write `json`, crop a PDF to the diagram, fit an
  image or PDF into `width`/`height`, set JPEG `quality`, shrink an SVG with
  `optimize` (opt-in: it drops the embedded fonts), and theme the HTML viewer
  with `htmlTheme`. Its `xml` output is uncompressed, and a missing output
  directory is created instead of failing the CLI.

### Changed

- The Sidebar's **Open in draw.io** is now **Open in browser**, beside **Open in
  desktop**, so the two destinations name themselves.
- A failed CLI run now reports the CLI's own last line (`input file/directory
  not found`, a rejected flag) instead of a bare exit code, and an option the
  installed CLI's `--help` does not list is refused by name rather than
  silently ignored.
- The CLI is re-probed when it is missing, and the version and help probes are
  cached per executable, so a Desktop installed while the server runs is used
  without a restart.
- `save_diagram` with `png` and `verify` starts the renderer once: the PNG
  export is the proof, and the separate SVG check runs only when it failed.
- The desktop actions use four owner-only Host routes; the card sends diagram
  XML, and the Sidebar's address is resolved to its Session workspace root
  before anything is launched.

### Fixed

- The cell-level diff compares cells after canonicalizing attribute order and
  whitespace, so a CLI round trip no longer reports untouched cells as changed.

## 0.4.0 — 2026-12-11

### Added

- Every preview's toolbar now carries an **export SVG** button beside the zoom
  controls. It serializes the drawing the surface is already showing and
  downloads it at its natural size, with no Host round trip and no CLI; its fonts
  are referenced rather than embedded, so `export_diagram` remains the path when
  a self-contained file matters. SVG is the only format there is: a browser
  cannot write a PDF, only print one, and a control that says "export" should
  neither open a dialog nor hide a round trip.
  The button is an icon rather than the word "SVG": an arrow going down into a
  tray. It cannot say "SVG" — three letters of a format are a smudge at this
  size, and a disk says where a file goes but not what it is — so it says what
  the click does, which is take the drawing out into a file. The format lives in
  `title` and `aria-label`, which now actually resolve through the locale
  ("导出 SVG" / "Export SVG"); they had never been wired into the label
  dictionary, so the button announced a bare "SVG" in every language.
  Every control in the bar is drawn now, rather than set in the interface font:
  chevrons for the page steppers, a line and a cross for zoom, the download
  arrow, the frame and the digits. They share one metric — a 16px canvas in one
  14-unit box, so every mark lands on the same 1.6px stroke, every glyph's ink
  spans 8.6–9.6 units, and each is centred on the button. Two marks sit outside
  that on purpose: `1:1` runs at 10.5 units and weight 800, because type has to
  be bolder and slightly larger than a 1.6px stroke before it reads as equal to
  it; and the page caret inside the `1/3` control keeps a 1.2px stroke, because
  it is a mark in a 12px text control and is sized to that text, not to the icons.
  Every control carries hover, pressed and keyboard-focus states, and the focus
  ring appears only for `:focus-visible`, so a pointer click does not paint one.
  The Fit / 1:1 toggle shows the action rather than the state: a corner frame
  offers Fit, and `1:1` offers actual size. The ratio is set in the interface
  font inside the icon rather than drawn by hand — at 16px a real font's
  letterforms are the only ones that stay legible, and a hand-drawn "1" reads as
  an arrow — with `textLength` pinning the width so another system font cannot
  widen the mark.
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
- The README's limitations still said export was not a standalone tool, and that
  `save_diagram` was the only tool that writes, after `export_diagram` shipped.
  Both now describe the two tools, and the export bullet is only about the
  preview button that stays SVG-only.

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
