# DeepSeek Harness 的 draw.io 图表

[English](../README.md) · **简体中文**

[![npm 版本](https://img.shields.io/npm/v/dsh-drawio-mcp.svg)](https://www.npmjs.com/package/dsh-drawio-mcp)
[![CI](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml)
[![许可证](https://img.shields.io/npm/l/dsh-drawio-mcp.svg)](../LICENSE)
[![Node](https://img.shields.io/node/v/dsh-drawio-mcp.svg)](../package.json)
[![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5-blue)](https://github.com/deepseek-ai/deepseek-harness)

把官方 [draw.io MCP 服务器](https://github.com/jgraph/drawio-mcp)（`@drawio/mcp`）
以 stdio MCP 的形式接进 DeepSeek Harness，并把它的产出渲染在对话里：工具行里的
内联卡片、每轮末尾的可折叠面板，以及右侧栏对已保存 `.drawio` 文件的预览。agent
通过 `mcp__drawio__*` 下的十二个工具画图；你不用离开对话就能看图，除非主动点按钮，
不会打开浏览器标签页。

![在 DSH Desktop 对话中渲染的 draw.io 服务架构图，以及右侧栏对已保存 .drawio 文件的预览](../docs/screenshot.png)

*DSH Desktop 实机截图：同一张服务架构图渲染在左侧对话中，右侧栏显示已保存 `.drawio` 文件的预览。*

**目录** · [你将获得什么](#你将获得什么) · [安装](#安装) · [快速上手](#快速上手) ·
[环境要求](#环境要求) · [配置](#配置) · [文档](#文档) · [参与贡献](#参与贡献) ·
[社区收录](#社区收录) · [安全说明](#安全说明) · [许可证](#许可证)

## 你将获得什么

- **十二个 MCP 工具。** 用 `open_drawio_xml`、`open_drawio_mermaid` 和
  `open_drawio_csv` 画图；用 `get_drawio_reference` 和 `search_shapes` 获取写作规则
  与图形；通过 `list_pages`、`get_page`、`set_page`、`save_diagram`、
  `export_diagram`、`convert_diagram` 和 `arrange_diagram` 处理已保存的文件。
- **图表出现在三个位置。** 工具行里的内联卡片、画过图或交付过图表的轮次末尾的
  可折叠面板，以及从右侧栏打开 `.drawio` 文件时的渲染预览。
- **无论是否安装 draw.io Desktop 都有本地预览。** 已安装时优先使用 Desktop。
  没有它时，随包的 viewer、Mermaid 和 CSV 表格在页面内渲染只读预览，带缩放、平移、
  页面导航和下载控件。
- **编辑始终是显式操作。** 预览是只读的。没有 Desktop 时，**在线编辑** 按需打开
  官方嵌入编辑器；**下载编辑副本** 保存新的 `.drawio`，绝不修改原文件。
  **在网页版中打开** 和 **在桌面版打开** 也都只在用户点击时执行。
- **需要时可走文件工作流。** 保存、按页编辑、转换、布局，或把图表导出为 svg、png、
  pdf、html、xml、jpg、json。覆盖已有目标前会先备份。`export_diagram`、
  `convert_diagram`、`arrange_diagram` 以及 `save_diagram` 的 `png` / `verify`
  选项需要 draw.io Desktop。

## 安装

装进一个已经在跑 DSH 的 profile：

```bash
dsh plugin --profile web add dsh-drawio-mcp
```

然后重启 DSH：MCP 行在启动时组合。包内自带钉住版本并已打补丁的
`@drawio/mcp@1.13.1` 服务器，所以安装过程不跑构建脚本，运行时也不需要网络。

如果从本地 checkout 安装：

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
dsh plugin --profile web add link:./dsh-drawio-mcp
```

## 快速上手

用自然语言描述你要的图：

> 画一张服务架构图：最前面是 API 网关，后面接两个 Node 服务和一个 Postgres 主库，
> 消息队列再分发到两个服务。

agent 会调用 `mcp__drawio__open_drawio_xml`，结果会以工具行的卡片和本轮末尾的面板
出现。用 **以窗口查看** 或 **⋯**（“更多操作”）菜单下载文档、在桌面版打开或在网页版
中打开。用 `save_diagram`、`convert_diagram`、`arrange_diagram` 或 `present` 交付
`.drawio` 文件的轮次，即使没有调用 `open_drawio_*`，也会得到同样的面板。

[使用指南](../docs/USAGE.zh.md#快速上手) 会更详细地介绍卡片、轮末面板和文件工具流程。

## 环境要求

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0 || >=0.3.0-rc.2 <0.4.0 || >=0.4.0-rc.1 <0.5.0`**
  —— 声明在 `engines.dsh` 里；超出范围的宿主会被 Plugin Manager 拒绝。
- **Node ≥ 22.19.0**
- **draw.io Desktop（可选，推荐）** —— 提供命令行渲染、导出、转换、布局和完全一致的
  预览效果。没有它时，预览和按需打开的官方在线编辑器仍然可用；依赖 CLI 的文件工具
  会报告未安装 Desktop 命令行。
- **网络只在需要时使用** —— 预览资源随包发布；`search_shapes` 首次使用时下载图形
  索引，在线编辑只在你点击 **在线编辑** 后加载官方编辑器。

完整的兼容性与网络说明见[环境要求](../docs/USAGE.zh.md#环境要求)。

## 配置

在 profile 的 `cordis.patch.yml` 中覆盖 Host 行；不要改 bundle 自带的 patch：

```yaml
- id: drawio-diagram-card
  name: dsh-drawio-mcp
  config:
    drawioCli: ''
    baseUrl: ''
    openBrowser: false
```

`drawioCli` 设置 Desktop 可执行文件，`baseUrl` 更改 Web 版基址，
`openBrowser: true` 让 headless / SDK / ACP profile 的 `open_drawio_*` 直接打开
浏览器。默认值、环境变量和 MCP 行说明见[配置](../docs/USAGE.zh.md#配置)。

## 文档

| 文档 | 内容 |
|---|---|
| [使用指南](../docs/USAGE.zh.md) | 工具参考、预览、环境要求、配置、故障排查、已知限制、绘图约定 |
| [实现细节](../docs/INTERNALS.zh.md) | 渲染路径、按需在线编辑器、右侧栏预览、下载、轮末面板 |
| [安全模型](../docs/SECURITY-MODEL.zh.md) | 图表去向、本地文件访问、Host 路由、写入安全、嵌入编辑器隔离 |
| [参与贡献](../CONTRIBUTING.md)（英文） | 开发环境、测试、CI 规则、仓库结构、脚本、仓库内补丁、发版 |
| [更新日志](../CHANGELOG.md)（英文） | 各版本的发布说明 |

## 参与贡献

欢迎在 [github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp)
提 issue 和 PR。开发环境、测试、CI 规则、仓库结构、脚本、仓库内补丁和发版流程记录在
[`CONTRIBUTING.md`](../CONTRIBUTING.md)（英文）中。

## 社区收录

本项目作者授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库并展示插件信息。

## 安全说明

本地预览让图表数据留在设备上；在线编辑需显式开启，文件工具以 DSH Host 权限运行，
不经过 DSH 的文件沙箱。在用于敏感图表或不受信任的 agent 之前，请阅读
[安全模型](../docs/SECURITY-MODEL.zh.md)。漏洞请私下报告——见
[`SECURITY.md`](../SECURITY.md)（英文）；请不要为它开公开 issue。

## 许可证

MIT —— 见 [`LICENSE`](../LICENSE)。draw.io MCP 服务器和随包 draw.io viewer 是
Apache-2.0，Mermaid 是 MIT；见
[`THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md)。
