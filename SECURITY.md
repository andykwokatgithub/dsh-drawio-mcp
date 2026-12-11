# Security policy

## Supported versions

The latest published version of `dsh-drawio-mcp` receives security fixes; older
0.x versions do not.

## Reporting a vulnerability

Report privately through GitHub's
[private vulnerability reporting](https://github.com/andykwokatgithub/dsh-drawio-mcp/security/advisories/new).
Do not open a public issue for a vulnerability. Include the version from
`package.json`, what an attacker gains, and the smallest reproduction you have.

This is a spare-time project: reports are handled on a best-effort basis, with no
response-time guarantee.

## What a report should consider

- The plugin starts a local stdio MCP server (`@drawio/mcp@1.13.1`, Apache-2.0)
  with `process.execPath`. The runtime ships inside the tarball and
  `scripts/repatch.mjs` adds the file-level tools (`save_diagram`,
  `export_diagram`, `convert_diagram`, `arrange_diagram`) and adjusts the
  result text.
- `list_pages`, `get_page`, `set_page`, `save_diagram`, `export_diagram`,
  `convert_diagram` and `arrange_diagram` read and write local files the agent
  names; `convert_diagram` also reads `.vsdx`, `.mmd` and `.csv`. They inherit
  DSH's file policy: under `read-only` they cannot write, and under a permissive
  preset they can rewrite any matching file the process can reach. Treat a
  diagram path like any other write the agent proposes.
- The file tools run the installed draw.io Desktop CLI on those paths and on
  temporary copies, with a private Electron profile. The CLI can fetch remote
  images or libraries a document references, as opening that document in draw.io
  would; the document itself is never uploaded.
- The plugin registers four owner-only Host routes: `/drawio/status`,
  `/drawio/render`, `/drawio/open` and `/drawio/open-file`. `render` and `open`
  accept diagram XML, never a path, and write only generated files under the
  plugin's cache. `open-file` accepts a `dsh-resource://file/session/…` address,
  resolves it against that Session's workspace root, refuses anything outside
  it, and resolves symlinks before the check. `open` and `open-file` launch the
  installed desktop application with the user's own profile; the export and
  render paths keep the private profile.
- Diagram content travels inside the URL fragment (`#R…`) and is decoded by
  draw.io in the browser. The MCP server never uploads it.
- The viewer and editor pages, the ELK bundle, the shape index and the icon
  service are fetched at use time. Their URLs are configurable
  (`DRAWIO_BASE_URL`, `DRAWIO_ELK_URL`, `DRAWIO_SHAPE_INDEX_URL`,
  `DRAWIO_ICON_SERVICE_URL`); pointing them at a hostile host is an operator
  decision, not a plugin vulnerability.
- The vendored `runtime/` tree is pinned by `runtime/package-lock.json`,
  installed at pack time from the public registry, and contains no native
  modules. A tarball published from this repository therefore runs the same
  pure-JS server on every platform.

## Dependencies

The package declares no npm runtime dependencies outside the vendored
`runtime/` tree, and the workflow that publishes it installs nothing else.
