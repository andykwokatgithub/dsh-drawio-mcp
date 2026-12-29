# draw.io diagrams for DeepSeek Harness

**English** · [简体中文](i18n/README.zh-CN.md)

[![npm version](https://img.shields.io/npm/v/dsh-drawio-mcp.svg)](https://www.npmjs.com/package/dsh-drawio-mcp)
[![CI](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/dsh-drawio-mcp.svg)](LICENSE)
[![node](https://img.shields.io/node/v/dsh-drawio-mcp.svg)](package.json)
[![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5-blue)](https://github.com/deepseek-ai/deepseek-harness)

Mounts the official [draw.io MCP server](https://github.com/jgraph/drawio-mcp)
(`@drawio/mcp`) as a stdio MCP server inside DeepSeek Harness, and renders what it
returns in the conversation: an inline card, a turn-tail panel, and a Sidebar
preview for saved `.drawio` files. The agent draws with twelve `mcp__drawio__*`
tools; you look at the result without leaving the chat, and no browser tab opens
unless you ask.

![DSH Desktop showing a draw.io service architecture diagram rendered in the conversation and in the sidebar preview for the saved .drawio file](docs/screenshot.png)

*Real DSH Desktop screenshot: a draw.io service-architecture diagram rendered in
the conversation (left) and in the sidebar preview for the saved `.drawio` file
(right).*

**Contents** · [What you get](#what-you-get) · [Install](#install) ·
[Quick start](#quick-start) · [Requirements](#requirements) ·
[Configuration](#configuration) · [Documentation](#documentation) ·
[Contributing](#contributing) · [Community listings](#community-listings) ·
[Security](#security) · [License](#license)

## What you get

- **Twelve MCP tools.** Draw with `open_drawio_xml`, `open_drawio_mermaid` and
  `open_drawio_csv`; get authoring rules and shapes with `get_drawio_reference`
  and `search_shapes`; work with saved files through `list_pages`, `get_page`,
  `set_page`, `save_diagram`, `export_diagram`, `convert_diagram` and
  `arrange_diagram`.
- **Three places a diagram appears.** An inline card in the tool row, a
  collapsible panel at the end of the turn that drew or delivered it, and a
  rendered preview when a `.drawio` file is opened from the Sidebar.
- **Local previews with or without draw.io Desktop.** Desktop is preferred when
  installed. Without it, the bundled viewer, Mermaid and CSV table render a
  read-only preview in-process, with zoom, pan, page navigation and download
  controls.
- **Editing stays explicit.** Previews are read-only. Without Desktop, **Edit
  online** opens the official embedded editor on demand; **Download edited copy**
  saves a new `.drawio` and never modifies the original. **Open in web app** and
  **Open in desktop** are also click-only actions.
- **File workflows when you need them.** Save, page-edit, convert, lay out or
  export diagrams to svg, png, pdf, html, xml, jpg or json. Replaced targets are
  backed up first. `export_diagram`, `convert_diagram`, `arrange_diagram` and
  `save_diagram`'s `png` / `verify` options need draw.io Desktop.

## Install

Into a profile that already runs DSH:

```bash
dsh plugin --profile web add dsh-drawio-mcp
```

Restart DSH afterwards: the MCP row is composed at boot. The package ships the
pinned, patched `@drawio/mcp@1.13.1` server, so installation runs no build
scripts and the runtime needs no network.

From a checkout:

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
dsh plugin --profile web add link:./dsh-drawio-mcp
```

## Quick start

Ask for a diagram in plain language:

> Draw a diagram of this service: an API gateway in front of two Node services
> and a Postgres primary, with the queue fanning out to both services.

The agent calls `mcp__drawio__open_drawio_xml`; the result appears as a card in the
tool row and a panel at the end of the turn. Use **View in window** or the **⋯**
(**More actions**) menu to download, open in desktop or open in the web app. Turns
that save, convert, arrange or present a `.drawio` file get the same panel even
without an `open_drawio_*` call.

The [User guide](docs/USAGE.md#quick-start) walks through the card, turn-panel and
file-tool flows in more detail.

## Requirements

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0 || >=0.3.0-rc.2 <0.4.0 || >=0.4.0-rc.1 <0.5.0`**
  — declared as `engines.dsh`; Plugin Manager refuses hosts outside that range.
- **Node ≥ 22.19.0**
- **draw.io Desktop (optional, recommended)** — adds CLI rendering, export,
  conversion, layout and full-fidelity previews. Without it, previews and the
  on-demand official online editor still work; CLI-dependent file tools report
  the missing Desktop CLI.
- **Network only when needed** — preview assets ship in the package;
  `search_shapes` downloads its shape index on first use, and online editing loads
  the official editor only after you click **Edit online**.

See [Requirements](docs/USAGE.md#requirements) for the full compatibility and
network details.

## Configuration

Override the Host row in the profile's `cordis.patch.yml`; do not edit the
bundle's own patch:

```yaml
- id: drawio-diagram-card
  name: dsh-drawio-mcp
  config:
    drawioCli: ''
    baseUrl: ''
    openBrowser: false
```

`drawioCli` sets the Desktop executable, `baseUrl` changes the web-app base, and
`openBrowser: true` makes `open_drawio_*` open the browser directly for headless /
SDK / ACP profiles. See [Configuration](docs/USAGE.md#configuration) for
defaults, environment variables and MCP-row notes.

## Documentation

| Document | What it covers |
|---|---|
| [User guide](docs/USAGE.md) | Tool reference, previews, requirements, configuration, troubleshooting, limitations, drawing conventions |
| [Internals](docs/INTERNALS.md) | Rendering paths, on-demand online editor, Sidebar preview, downloads, turn panels |
| [Security model](docs/SECURITY-MODEL.md) | Where diagrams go, local file access, Host routes, write safety, embedded editor isolation |
| [Contributing](CONTRIBUTING.md) | Development setup, tests, CI rules, repository layout, scripts, vendored patch, releases |
| [Changelog](CHANGELOG.md) | Release notes for each version |

## Contributing

Issues and pull requests are welcome at
[github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp).
Development setup, tests, CI rules, repository layout, scripts, the vendored patch
and the release process are documented in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Community listings

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

## Security

Local previews keep diagram data on the device; online editing is opt-in, and the
file tools run with DSH Host permissions outside DSH's file sandbox. Read the
[security model](docs/SECURITY-MODEL.md) before using them with sensitive diagrams
or untrusted agents. Report a vulnerability privately — see
[`SECURITY.md`](SECURITY.md); please do not open a public issue for one.

## License

MIT — see [`LICENSE`](LICENSE). The draw.io MCP server and the bundled draw.io
viewer are Apache-2.0, and Mermaid is MIT; see
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
