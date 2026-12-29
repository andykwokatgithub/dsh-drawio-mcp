# Contributing

Issues and pull requests are welcome at
[github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp).

## Set up

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm install               # root devDependencies: js-yaml, React, jsdom, semver
npm run prepare-runtime   # binds the vendored server into runtime/
npm test                  # syntax + manifest + runtime + projection + React/jsdom editor suites
```

CI runs the same three check scripts on the floor Node version the manifest
declares (`22.19.0`) and on the latest `22.x`, plus its own syntax, absolute-path,
build-script and tarball-content checks. `npm test` also syntax-checks
`runtime/normalize-via-cli.mjs`; it does not run the CI-only checks.

## Documentation

English and Simplified Chinese guides are maintained as pairs — change both when
behavior, configuration or structure changes:

| English | 简体中文 |
|---|---|
| [`README.md`](README.md) | [`i18n/README.zh-CN.md`](i18n/README.zh-CN.md) |
| [`docs/USAGE.md`](docs/USAGE.md) | [`docs/USAGE.zh.md`](docs/USAGE.zh.md) |
| [`docs/INTERNALS.md`](docs/INTERNALS.md) | [`docs/INTERNALS.zh.md`](docs/INTERNALS.zh.md) |
| [`docs/SECURITY-MODEL.md`](docs/SECURITY-MODEL.md) | [`docs/SECURITY-MODEL.zh.md`](docs/SECURITY-MODEL.zh.md) |

`docs/DETAIL.md` and `docs/DETAIL.zh.md` are the Plugin Manager detail documents,
not guides; each must stay exactly one image line, with `docs/preview.svg` beside
them. Keep developer docs (`CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`) in
English. Keep localized guides outside the package root: only `README.md` may
match `README*` there.

## Repository layout

| Path | Role |
|---|---|
| `package.json` | Bundle manifest: `dsh.bundle.patch` + `dsh.client`, `engines.dsh`, `engines.node` |
| `cordis.patch.yml` | Two rows: the `dsh-mcp-client` stdio server and this package's Host half |
| `index.js` | Host half: publishes `drawioRuntimeDir` / `drawioRuntimeEnv`, registers the Desktop/preview routes and `/drawio/assets/*` static routes |
| `client.js` | Inline card, turn-tail panel, `drawioTurn` definition, sidebar `.drawio` preview, embed editor, dictionaries |
| `runtime/` | Pinned `@drawio/mcp@1.13.1` (git-ignored, rebuilt by `prepack`) plus the bundled viewer/Mermaid assets and licence files |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `docs/` | User, internals and security guides in English and Chinese, plus the Plugin Manager detail documents and illustration |
| `icon.svg` | Hand-drawn icon |
| `scripts/` | Dev tools, see [Scripts](#scripts) |
| `LICENSE`, `THIRD-PARTY-NOTICES.md` | This package's MIT license, plus the draw.io viewer, Mermaid and `@drawio/mcp` licence notices |
| `CHANGELOG.md` | Release notes per version |
| `README.md`, `i18n/README.zh-CN.md` | The landing page, in English and Simplified Chinese. Only `README.md` stays at the package root so npm always selects the English guide for the package page. |
| `CONTRIBUTING.md`, `SECURITY.md` | This development guide and the vulnerability-reporting policy |
| `.github/workflows/` | `ci.yml` (validation) and `release.yml` (publish on a GitHub Release) |
| `diagrams/` | Output directory for saved diagrams (not part of the package) |

## Rules CI enforces

- `cordis.patch.yml` must contain no absolute path (`C:\`, `/home/`, `/Users/`),
  and no `cwd`/`args` may spell the package name again — the profile mounts a
  bundle under whatever name it was installed with. The patch check is mandatory:
  `validate.mjs` fails when `js-yaml` is not installed.
- `package.json` must keep no `preinstall`/`install`/`postinstall` script: pnpm
  refuses to install a package whose build scripts were not approved, and
  `dsh plugin add` fails outright when it meets one. `prepack` is what binds the
  runtime into the tarball.
- The tarball must carry the runtime it starts
  (`runtime/node_modules/@drawio/mcp/src/index.js`), the README pair, and the
  `docs/` files the README and Plugin Manager reference: `DETAIL.md`,
  `DETAIL.zh.md`, `preview.svg`, `USAGE.md`, `USAGE.zh.md`, `INTERNALS.md`,
  `INTERNALS.zh.md`, `SECURITY-MODEL.md` and `SECURITY-MODEL.zh.md`.
- `locale/en.json` and `locale/zh.json` must carry the same keys, none of them
  empty, and a declared `meta.detail` must exist and hold exactly one image line
  whose 640×300 SVG has no text, script or remote reference.

## Pull requests

- One topic per PR, and say what you tested: `npm test` does not exercise the
  Web UI.
- A `client.js` change should be tried in a live DSH — the client half only
  exists inside the Web UI — and a screenshot of the result helps the review.
- Offline editor tests cover protocol origin/source checks, state transitions and
  React behavior. When touching the embed path, also verify real
  `embed.diagrams.net` in a browser when the network allows it, including the
  desktop-absent gate, download and explicit timeout/offline states.
- Add an `## Unreleased` entry to `CHANGELOG.md` describing the user-visible
  change; the release workflow publishes whatever the version and tag agree on.
- The README and guides are bilingual: change `README.md` and
  `i18n/README.zh-CN.md` together, and change `docs/USAGE.md` / `docs/USAGE.zh.md`,
  `docs/INTERNALS.md` / `docs/INTERNALS.zh.md`, and `docs/SECURITY-MODEL.md` /
  `docs/SECURITY-MODEL.zh.md` in pairs. Keep localized guides outside the package
  root: `scripts/validate.mjs` fails when any root README besides `README.md`
  would shadow npm's canonical package README.

## Scripts

Only `prepare-runtime.mjs`, `repatch.mjs`, `validate.mjs`, `test-runtime.mjs`,
`test-client.mjs` and `test-editor.mjs` are published; the rest are development
tools in this repository.

| Script | Purpose |
|---|---|
| `render.mjs` | Render a `.drawio` file **or** a draw.io URL to PNG via headless Edge |
| `theme.mjs` | Re-skin a `.drawio` file with a palette (`dark`, `mono`) without touching geometry |
| `repatch.mjs` | Re-apply the vendored edits after `npm install`; idempotent |
| `prepare-runtime.mjs` | `npm ci` in `runtime/` + `repatch.mjs`; the `prepack` entry point |
| `validate.mjs` | Check the manifest, locales, patch YAML (including `!!js`), icon and bundled asset hashes; fails if `js-yaml` is not installed |
| `test-runtime.mjs` | Check the Host config schema, path containment, configured CLI resolution, save/backup behaviour, export path resolution and the 413 route response |
| `test-client.mjs` | Check the Client `drawioTurn` projection against event fixtures (no browser) |
| `test-editor.mjs` | Use Node assertions, React 19, jsdom and official semver to cover the embed protocol/state machine, real component interactions (loading, dirty, export failure, discard confirmation, offline, slow, timeout, retry isolation, editor error), the dual workspace-files contract and the accepted `engines.dsh` range; no network access |
| `probe.mjs` | Handshake the stdio server and list its tools without DSH |
| `inspect-url.mjs` | Decode a shared draw.io link and print its labels |
| `session-timeline.cjs` | Print one stored session's tool timeline (for "why didn't X happen") |
| `read-session.cjs` | Decompress a stored session log to text |

## Vendored patch

`runtime/node_modules/@drawio/mcp/src/index.js` carries twelve
`DSHPATCH(drawio-mcp-dsh)` edits:

1. The text every `open_drawio_*` result ends with. Upstream tells the model to
   hand the user the URL, which repeats a link the conversation card already
   offers; the patch says not to.
2. The same note for `DRAWIO_BROWSER=off`.
3. Before the link is built, a Mermaid or CSV source is converted to XML by the
   draw.io desktop CLI (`runtime/normalize-via-cli.mjs`, kept outside
   `node_modules` so an install preserves it) and the tool emits a `#R` link
   instead of `#create={...}`. A `#create=` link is a recipe draw.io converts in
   the browser, not a diagram: a preview would need a Mermaid renderer of its own,
   in a version that drifts from the editor's. With the conversion, the editor
   opens a real document and the preview draws the same thing.
4. The four file-level tools — `save_diagram`, `export_diagram`,
   `convert_diagram`, `arrange_diagram` — get their descriptions and handlers
   (eight edits), and `set_page` is routed through `save_diagram`'s replace path
   so a page rewrite is backed up and returns a cell-level diff.

Any install reverts them — `npm run prepare-runtime` re-applies them, and
`scripts/repatch.mjs` exits non-zero rather than leaving an unpatched server
running. Each edit is recognised by its own sentinel, so a newer patch is applied
to a file that already carries an older one. Restart DSH afterwards so the child
reloads.

## Releasing

Publishing is driven by a GitHub Release, so the tag, the changelog and the
published tarball cannot drift apart:

1. Bump `version` in `package.json` and move the changelog's `## Unreleased`
   entries into the matching `## <version>` section.
2. `git commit`, then tag exactly `v<version>` and push both.
3. Draft a GitHub Release on that tag and publish it.

`.github/workflows/release.yml` then checks that the release tag equals the
manifest version, runs `npm publish` against the public registry, and attaches an
npm provenance attestation. A release marked **pre-release** publishes under the
`next` dist-tag instead of `latest`.

The workflow authenticates with the repository secret `NPM_TOKEN`; the package's
`publishConfig` pins `registry.npmjs.org`, so a contributor whose local `registry`
is a mirror still publishes to the right place. Never run `npm publish` from a
checkout that still has uncommitted changes — `prepack` binds the runtime into the
tarball, but the attestation points at the pushed commit.

`prepack` runs `npm ci` inside `runtime/`, so `npm pack` and `npm publish` need
network once; the published tarball needs none.
