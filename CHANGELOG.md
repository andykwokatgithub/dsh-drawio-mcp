# Changelog

## 0.6.3 — 2026-12-31

### Fixed

- **Sidebar previews on DSH 0.4.1.** DSH 0.4.1 delivers browser-side document
  preview content (`content.data`) and `workspaceFiles.readBytes` results as a
  `Blob` instead of a `Uint8Array`. The Sidebar preview body and toolbar action
  now await the Blob read and ignore stale results after content replacement or
  unmount, instead of throwing during render and retiring the renderer. The
  saved-diagram turn panel accepts both forms, and legacy `Uint8Array` and
  string hosts keep working. Regression tests cover `Blob` and legacy bytes for
  all three paths, and the manifest contract test now checks
  `0.4.1-alpha.1` with the same prerelease-inclusive SemVer matching DSH uses.

### Changed

- **README listing assets.** Added a real DSH Desktop screenshot to the English
  and Simplified Chinese READMEs, the DSH Plugin (dsh-plugin.org) listing
  authorization statement, and a `screenshots.json` entry so storefronts can pick
  the same screenshot. No runtime changes.

## 0.6.2 — 2026-12-29

### Fixed

- **Saved-diagram turn panels on DSH 0.4.** The turn-tail panel now passes the
  diagram path as a `WorkspaceLocation` object to `workspaceFiles.readBytes`;
  the workspace-files compatibility adapter also upgrades a bare string path
  before the 0.4 call, while keeping the 0.3 string-path retry for older hosts.
  A saved or presented `.drawio` file in a turn panel no longer shows "Could not
  read this diagram file" on DSH 0.4. The tests cover the object contract, the
  legacy fallback and the rendered panel.

### Changed

- **A shorter README, with details moved into focused guides.** The English and
  Simplified Chinese READMEs now cover the overview, install, quick start,
  minimal configuration and a documentation map. The tool reference, full
  requirements, configuration and troubleshooting moved to `docs/USAGE.md` /
  `docs/USAGE.zh.md`; rendering, online-editor and turn-panel details moved to
  `docs/INTERNALS.md` / `docs/INTERNALS.zh.md`; the security model moved to
  `docs/SECURITY-MODEL.md` / `docs/SECURITY-MODEL.zh.md`. Repository layout,
  scripts, the vendored patch and releasing moved to `CONTRIBUTING.md`, and CI
  now checks that the new guides are included in the npm tarball.

## 0.6.1 — 2026-12-28

### Fixed

- **README missing on the npm package page.** The `0.6.0` tarball did contain
  `README.md`, but npm also packs every root `README*` file and its manifest
  normalizer selected `README.zh-CN.md` as `readmeFilename`. The registry then
  published that non-canonical filename and npmjs.com rendered no README for the
  package. The Simplified Chinese guide now lives at `i18n/README.zh-CN.md`
  (with its relative links rewritten); `README.md` is the only README at the
  package root and is listed in `files` with `i18n`.
- **Regression guard for npm packaging.** `scripts/validate.mjs` now fails
  unless `README.md` is the only root entry matching `README*`, and CI checks
  that both `README.md` and `i18n/README.zh-CN.md` are present in the packed
  tarball. No runtime behaviour changed from `0.6.0`.

## 0.6.0 — 2026-12-28

### Added

- **On-demand official online editor without Desktop.** Local preview toolbars
  and the simplified CSV header now offer **Edit online** when the Host reports
  no Desktop CLI and the links use the default official `app.diagrams.net` base.
  The action opens a large DSH-styled dialog that loads the official
  `embed.diagrams.net` editor only after the click. Documents load as full XML;
  Mermaid and CSV load through `descriptor` records. **Download edited copy**
  sends `{action: 'export', format: 'xml'}` and saves `diagram-edited.drawio`;
  existing files and previews are never written back or silently changed.
- **Explicit, recoverable editor states.** The dialog shows an accessible loading
  layer over the still-mounted local preview, a softer "slow network" note after
  about eight seconds, and a timeout error only after 45 seconds without the
  `init → load` handshake. Offline never mounts the iframe. Editor errors stop
  the load with a visible explanation and **Retry**, **Open web app in new tab**
  and **Back to local preview** actions. Failed downloads keep the editor and
  edits mounted so they remain retryable.
- **Dirty-edit protection.** Autosave snapshots track a revision so edits made
  while an export is in flight are not marked saved. Closing with undownloaded
  edits or an export in progress asks first; Escape cancels the confirmation,
  focus starts on **Keep editing**, and dirty state also registers `beforeunload`.
  The embedded editor follows DSH's light/dark background token, falling back to
  `prefers-color-scheme`.
- **Offline React/editor tests and dev tooling.** `scripts/test-editor.mjs` uses
  React 19, jsdom and semver to exercise the protocol, state machine, real dialog
  interactions and version range in `npm test` and CI. Root devDependencies add
  `react`, `react-dom`, `jsdom` and `semver`; published runtime dependencies are
  unchanged.

### Changed

- **Safer remote embedding.** The iframe is fixed to the official
  `embed.diagrams.net` origin with `sandbox="allow-scripts allow-same-origin
  allow-modals"`, `allow="clipboard-write"` and `referrerPolicy="no-referrer"`.
  Messages are posted only with the exact target origin and accepted only when
  `event.origin` and `event.source` both match that frame. Built-in save/exit
  buttons and new windows are disabled in favour of DSH's own status line and
  download action. `app.diagrams.net/#R` stays a user-clicked new-tab escape hatch
  and is never used as an iframe; no public embed is offered for a custom base URL.
- **No silent external-viewer fallback on failure.** If both Desktop and the
  bundled local renderer fail, the preview now shows a clear error with Retry,
  online-edit (when available) and new-tab actions. `viewer.diagrams.net` remains
  only for the legacy unknown-`#create` compatibility path. The unused
  `PreviewFallback` component is removed.
- Bilingual READMEs, `SECURITY.md`, `CONTRIBUTING.md`, locale descriptions and
  CI now describe and test the fallback states, the third-party data flow and the
  download-copy save semantics.

### Compatibility

- **DSH 0.4.0-rc.1.** `engines.dsh` gains `>=0.4.0-rc.1 <0.5.0` while retaining
  the existing 0.3 ranges. The workspace-files reader uses the 0.4
  `WorkspaceLocation` shape `(sessionId, { path, hostId? }, options, signal)`
  first and falls back to the 0.3 string-path call only when the newer call
  returned no data. The client registers `remote:workspaceFiles` (0.4 colon key)
  as well as the legacy `remote.workspaceFiles` dotted alias, deduplicating the
  reader and releasing it cleanly. Unaffected Host routes, MCP config fields,
  client slots, document-preview contract and the 20 used theme tokens were
  checked against the 0.4.0-rc.1 packages.
- Version bumped to 0.6.0. The package was installed and booted in an isolated
  DSH 0.4.0-rc.1 web profile; its Host routes and Web UI started cleanly. The
  upgrade also exposed the `/drawio/open-file` scope regression fixed below.

### Fixed

- **Sidebar "Open in desktop" failed on DSH 0.4.0-rc.1.** The Host's
  `/drawio/open-file` route still passed `scope.workspaceRoot` to
  `resolveAddress`, but 0.4 removed that property in favour of
  `scope.roots: [{ host, rootDir }]`. The undefined root made `path.resolve`
  throw `The "paths[0]" argument must be of type string. Received undefined`
  before draw.io was launched. `localWorkspaceRoot()` now accepts a verified
  local `rootDir` binding from 0.4 as well as the legacy 0.3 `workspaceRoot`;
  remote-execution-host-only scopes and `?host=` addresses are refused with a
  clear 422 instead of being treated as local paths. Runtime tests drive the
  actual route with both scope shapes and assert the remote refusals.

## 0.5.3 — 2026-12-19

### Fixed

- Cards, turn-tail panels, modal previews and right-Sidebar `.drawio` previews
  now render every built-in payload in-process instead of embedding the public
  `viewer.diagrams.net` when no Desktop CLI is installed. The public viewer's
  cold start downloads its whole online editor and can leave a white preview
  for tens of seconds without any loading feedback. Saved/`#R` documents use
  the bundled viewer, Mermaid uses the bundled Mermaid runtime, and CSV uses
  the local table; the external iframe remains only as a last-resort fallback.

## 0.5.2 — 2026-12-17

### Fixed

- `set_page` / `save_diagram` (replace) with unchanged content now report the
  real page index and name instead of `Page undefined`; the turn-tail panel also
  recognises that result.
- Backups carry millisecond stamps and are created exclusively, so two writes
  within the same second can no longer overwrite the previous backup.
- `export_diagram` with one format treats a not-yet-existing `out` directory
  ending in a separator as a directory instead of writing a file with that name.
- An over-limit Host route body receives a real `413` response; the request is
  drained instead of the socket being torn down before the answer.
- A saved-file turn panel that mounts before the workspace-files remote is
  ready stays in its loading state and retries when the reader arrives.
- Turn projection path extraction handles `arrange_diagram` page names that
  contain parentheses and skipped `set_page` results.

### Changed

- Modal preview: background scroll is contained; Escape in an open page list
  closes only the list; the focus trap matches the host Modal edge cases (dialog
  itself focused, top-layer stack, IME/modifier/`defaultPrevented` guards,
  `preventScroll` focus return); host Modal header typography, surface tokens
  and blurred mask; 28px stateful close/entry/menu buttons; Fit leaves room for
  the floating toolbar; loading shows an indeterminate progress bar and live
  announcements; failures use viewer-appropriate copy with Retry; keyboard
  panning and native touch pan/pinch; pager labels, live announcement, disabled
  ends and non-swallowed Tab; the "View in window" entry is labelled and
  distinct from Fit; backdrop dismissal only fires on backdrop clicks; rendered
  SVGs are cached across modal opens.
- Documentation, SECURITY and CONTRIBUTING now match the code (privacy path
  wording, tool/edit counts, unpublished/missing test-client, env mapping,
  contributing setup). A root `js-yaml` devDependency makes the patch-YAML check
  mandatory, and CI/release install tooling and the pinned runtime before tests.

## 0.5.1 — 2026-12-15

### Fixed

- The turn-tail panel now follows the file tools, not only `open_drawio_*`.
  Turns whose diagrams came from `save_diagram`, `convert_diagram`,
  `arrange_diagram` or `set_page` used to show the MCP tool rows with no
  diagram panel; the `drawioTurn` projection now records those saved paths and
  the panel reads them through the Session's workspace-files remote. A `.drawio`
  file delivered with `present` also produces a panel, and its final path
  replaces the file tools' intermediate targets so scratch files are not shown
  as extra panels.

## 0.5.0 — 2026-12-15

### Added

- **Desktop → web app → bundled viewer preview chain.** With draw.io Desktop
  installed, Host previews render locally through its CLI. Without it and
  online, the read-only `viewer.diagrams.net` web viewer is used, with **Preview
  locally** and **Open in web app** controls. Offline (or after choosing local
  preview), the bundled viewer/Mermaid renders the page; CSV uses a simplified
  local table.
- **Bundled browser assets.** `runtime/assets/viewer-static.min.js` (32.8.8) and
  `mermaid.min.js` (11.17.2) ship with the package and are served by the Host
  from `/drawio/assets/*`, so offline previews do not load a script from a CDN.
  `runtime/assets/manifest.json` pins their versions and SHA-256; licence files
  and third-party notices are included.
- **Open in desktop.** The conversation card and turn-tail panel open a scratch
  copy in draw.io Desktop, and the Sidebar opens the real file through its
  `dsh-resource://` address. Saving the Sidebar's file refreshes its preview in
  place.
- **Download .drawio / Download source.** The card and turn-tail panel save the
  document as `diagram.drawio` when it came from `#R` XML; Mermaid/CSV
  `#create=` results offer their source as `.mmd` or `.csv`. Both are
  client-side only.
- `export_diagram` batch exports, `convert_diagram`, `arrange_diagram`, and the
  additional export options (json, crop, width/height, quality, optimize,
  htmlTheme, uncompressed xml) remain available; the last three CLI-dependent
  operations need Desktop.
- **Host configuration.** The `drawio-diagram-card` row accepts `drawioCli`,
  `baseUrl` and `openBrowser`. The same resolved values are published as the
  `drawioRuntimeEnv` service and used by the MCP row, so a portable CLI or a
  self-hosted base URL reaches both halves. `openBrowser: true` lets a headless /
  SDK / ACP profile open the system browser directly.

### Changed

- The tool card header and the turn-tail panel now keep **Download .drawio**,
  **Open in desktop** and **Open in web app** inside one horizontal **⋯**
  overflow menu, matching the conversation header's three-dot glyph. Its rows
  keep the Sidebar open-with menu's monitor / globe glyphs and use a
  down-into-a-file glyph for download. Launch results stay beside the trigger as
  a live status, pending rows are disabled, and keyboard focus still returns to
  the trigger.
- The local preview toolbar's **Export SVG** button is now **Download .drawio**.
  It saves the complete original document — every page included — as a
  client-side `.drawio` download, matching the ⋯ menu action. A Mermaid
  `#create=` link has no document, so its button reads **Download source** and
  saves the `.mmd` source. Use `export_diagram` for SVG, PNG or PDF exports.
- The Sidebar's **open with** split control now uses this plugin's own local
  `Menu` component instead of loading `@deepseek-ai/dsh-client-ui-primitives` as
  a module. It keeps placement, arrow-key movement, Escape and focus return; the
  control follows the host header order instead of injecting a global style or
  rewriting another package's DOM. Its browser destination is now **Open in web
  app**; without Desktop it renders as a plain web-app link.
- **Open in browser / Edit in browser** labels became **Open in web app** to
  name the `app.diagrams.net` destination.
- The Host registers the four owner-only `/drawio` routes and the two
  authenticated `/drawio/assets/*` routes; both are covered by the security
  notes.
- A failed CLI run reports the CLI's own last line, and an option the installed
  CLI's `--help` does not list is refused by name. A missing CLI error now points
  at the draw.io web app as the alternative.
- The Desktop status is refreshed on window focus/visibility instead of being
  cached for the Client's lifetime; the response also carries the configured
  editor base URL.
- The modal preview gets a focus trap, initial focus and focus return; the page
  list gets keyboard navigation and focus handling. Its scrim leaves the Desktop
  caption strip unpainted and uses theme mask tokens, while viewport-relative
  gutters and the host's overlay-top inset keep its close button clear of the
  native window buttons.
- Documentation and the locale descriptions now state that the MCP file tools
  run with the Host process's filesystem permissions and are not sandboxed by
  DSH's file policy; the privacy wording distinguishes local preview from the
  online draw.io sites.

### Fixed

- Switching the preview back to the diagram no longer paints a lesser control
  for a frame: the desktop answer is kept beside its promise, so a remount starts
  with it.
- The cell-level diff compares cells after canonicalizing attribute order and
  whitespace, so a CLI round trip no longer reports untouched cells as changed.
- The CLI is re-probed when it is missing, and version/help probes are cached per
  executable, so a Desktop installed while the server runs is picked up by the
  next call.
- `save_diagram` with `png` and `verify` starts the renderer once: the PNG export
  is the proof, and the separate SVG check runs only when it failed.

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
  controls with a document preview; a CSV one is framed, since its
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
