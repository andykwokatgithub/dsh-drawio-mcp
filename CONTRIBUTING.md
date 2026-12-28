# Contributing

Issues and pull requests are welcome.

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

## What lives where

| Path | Change it when |
|---|---|
| `client.js` | the card, turn panel, sidebar preview, on-demand embed editor, fallback states or their strings change |
| `cordis.patch.yml` | the MCP row's command, args, cwd, env or startup behaviour changes |
| `index.js` | the Host half must publish something the patch injects (the runtime directory and the resolved runtime env) |
| `locale/{en,zh}.json` | the Plugin Manager title, description or detail document changes |
| `docs/` | the plugin-detail page or its illustration changes |
| `scripts/` | a dev tool changes; `prepare-runtime`, `repatch`, `validate`, `test-runtime`, `test-client` and `test-editor` ship with the package |

## Rules CI enforces

- `cordis.patch.yml` must contain no absolute path (`C:\`, `/home/`, `/Users/`),
  and no `cwd`/`args` may spell the package name again — the profile mounts a
  bundle under whatever name it was installed with. The patch check is mandatory:
  `validate.mjs` fails when `js-yaml` is not installed.
- `package.json` must keep no `preinstall`/`install`/`postinstall` script: pnpm
  refuses to install a package whose build scripts were not approved, and
  `dsh plugin add` fails outright when it meets one. `prepack` is what binds the
  runtime into the tarball.
- The tarball must carry `runtime/node_modules/@drawio/mcp/src/index.js` and the
  three `docs/` files.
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
- The README is bilingual: change `README.md` and `i18n/README.zh-CN.md` together. Keep localized guides outside the package root: `scripts/validate.mjs` fails when any root README besides `README.md` would shadow npm's canonical package README.
