# Changelog

## Unreleased

### Changed

- `engines.dsh` now also accepts `0.2.2-rc.5`, the published `latest` release, so
  Plugin Manager no longer refuses the bundle on the stable channel. SemVer only
  matches a prerelease against a range that carries a prerelease on the same
  major.minor.patch, so the requirement is
  `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0`: one clause alone rejects the
  other channel.

### Fixed

- The MCP row started the server from a `cwd` built out of the package **name**
  (`node_modules/dsh-drawio-mcp/runtime`). A profile mounts a bundle under the
  name it was installed with — the `dsh-drawio` link here — so once the package
  was renamed the two disagreed, the directory did not exist, and
  `child_process.spawn` reported the missing directory as
  `spawn C:\...\node.exe ENOENT`; the row never activated and the log read as a
  broken Node install. The location now comes from the Host half's own
  `import.meta.url` and reaches the row as the `drawioRuntimeDir` service, so no
  package name and no profile layout is involved: an alias, a link, the
  published name and a future scoped publish all resolve. A missing runtime
  fails with the expected entry path and the command that rebuilds it, and
  `scripts/validate.mjs` now rejects any `cwd`/`args` that spells the package
  name again.

## 0.3.0 — 2026-12-05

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
- The framed viewer now asks for `border=0`. The editor link carries a 10px page
  margin meant for a browser tab; in a frame that margin is dead space the viewer
  still counts when it fits the page.
- `cordis.patch.yml` resolves the MCP server from the installed profile
  (`$DSH_PROFILE_DIR/node_modules/dsh-drawio-mcp/runtime`) instead of an absolute
  checkout path, so the bundle is installable from anywhere.
- `runtime/node_modules` is no longer assumed to exist: `scripts/prepare-runtime.mjs`
  reproduces it from `runtime/package-lock.json` and re-applies the vendored patch.
  It runs on `prepack`, so the tarball ships the tree, and an install runs no
  build scripts at all.

### Fixed

- A long turn's earlier diagrams stayed invisible after reopening the session until
  the transcript was scrolled; the panel is now derived per turn from the log.
- `search_shapes` results and the XML reference no longer repeat the editor URL in
  the model-facing text.

### Known limitations

- No save or export tool: a diagram is returned as a link, never written to disk.
  Use `scripts/render.mjs` for a local PNG.
- The viewer, the ELK bundle, the shape index and the icon service are fetched from
  the network; offline, diagrams still render but fit/search/icons degrade.
