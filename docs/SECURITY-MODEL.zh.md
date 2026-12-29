# 安全模型

[English](SECURITY-MODEL.md) · **简体中文**

[返回 README](../i18n/README.zh-CN.md)

本指南说明图表在哪里处理、本地文件工具能访问什么，以及远程界面受到哪些约束。
漏洞报告请遵循仓库安全政策 [`SECURITY.md`](../SECURITY.md)（英文）。

## 图表去向

**图表去向取决于路径。** MCP 服务器把压缩后的图表放进返回链接的 URL fragment；
fragment 不随 HTTP 请求上传，由对话卡片与侧栏在浏览器里解码。有 Desktop 时，
客户端把图表 XML POST 给本插件自己的 Host 路由（`/drawio/render`、`/drawio/open`），
由本机 Desktop CLI 处理。无 Desktop 时，内置预览由随包 viewer/Mermaid/CSV 表格
在本机处理，不访问外部图表服务。

**按需在线编辑是远程第三方路径：** 只有用户点 **在线编辑** 后，客户端才加载
`https://embed.diagrams.net/` 的脚本，并把图表内容通过 `postMessage` 交给 iframe。
官方说明编辑器数据在客户端传递，桌面与本地预览不会加载该远程脚本；但远程编辑器
代码客观上有能力接触图表内容，并会发起自身的静态资源与运营请求（包括图表/CSV
在线导入时的字体等）。主动点开 **在网页版中打开** 会把 `#R` / `#create` 片段交给
`app.diagrams.net`。未识别的旧 `#create` 兼容路径才可能使用 `viewer.diagrams.net`。
敏感图只用 Desktop 或随包本地预览；不要把敏感图送到公共在线编辑器，自建 `baseUrl`
时插件不会自动启用公共 embed。`search_shapes` 的图形索引、ELK 包和图标服务仍可能
访问外部源。

## 本地文件访问

**文件工具会读写 agent 指定的文件。** `list_pages`、`get_page`、`set_page`、
`save_diagram`、`export_diagram`、`convert_diagram` 和 `arrange_diagram` 接受
`.drawio` / `.xml` 路径（`convert_diagram` 还会读 `.vsdx`、`.mmd`、`.csv`）；
`runtime/…/pages.js` 校验页面文件后缀。**这些工具不是 DSH 原生文件工具，不经过
DSH 的文件沙箱或 `read-only` 策略**；它们在 DSH Host 进程的权限下写盘，能改写
该进程可触及的匹配文件。`runtime/normalize-via-cli.mjs` 和这些写路径直接使用
`node:fs`。把图表路径当作 agent 提出的其他本机写操作一样对待；需要严格限制时
不要向不受信任的 agent 暴露这些工具，或使用隔离的 DSH profile/账号。

## CLI 执行

**CLI 在本机运行。** 需要 CLI 的操作（`export_diagram`、`convert_diagram`、
`arrange_diagram`，以及带 `png` / `verify` 的 `save_diagram`）会用私有的
Electron profile 启动已安装的 draw.io Desktop 命令行，处理 agent 指定的路径和
临时副本。文档引用的远程图片或素材库可能被下载，和在 draw.io 里打开一样；本地
CLI 不上传文档。*在桌面版打开* 改用用户自己的 profile 启动应用，这样已打开的
窗口会收到文件。

## Host 路由

**桌面动作限定在 Host 侧。** `/drawio/status`、`/drawio/render`、`/drawio/open`
和 `/drawio/open-file` 都是仅限 owner 的 Host 路由。卡片只提交图表 XML，从不提交
路径；渲染只写入插件自己缓存目录下的生成文件。侧栏提交 `dsh-resource://file/
session/…` 地址，Host 按该 Session 的 workspace 根解析，拒绝根外路径，并先解析
符号链接。两条 `/drawio/assets/*` 静态资源路由只要求认证，不发用户数据。

## 写入安全

**写入是原子且结构化的。** `set_page` 拒绝包含 `<diagram>` 的内容，并通过临时文件
加 rename 写入，所以失败的编辑不会截断原文件。
`save_diagram`、`set_page`、`convert_diagram` 和 `arrange_diagram` 覆盖已有目标时先备份。

## 浏览器行为

**默认不弹浏览器。** `openBrowser` 未设置时跟随 `DRAWIO_BROWSER`，出厂为 off；
只有卡片和侧栏自己的按钮会打开网页版或桌面应用。headless / SDK / ACP profile
可显式设 `openBrowser: true`，让 `open_drawio_*` 直接打开系统浏览器。

## 嵌入式在线编辑器

**嵌入式在线编辑器受约束。** 代码只在用户点击后挂载官方 `embed.diagrams.net`；
iframe 设 `sandbox="allow-scripts allow-same-origin allow-modals"`，不放行顶层导航
或弹窗逃逸；`postMessage` 的发送目标固定为精确 origin，接收同时校验 `origin`
与 `source`。弹窗与内置编辑器工具栏均由 DSH 的 React 组件绘制，不使用 `eval`、
动态远程脚本注入或 `dangerouslySetInnerHTML` 注入 XML；导出由 DSH 自己接收
`export.xml` 并作为浏览器下载保存，不自动写盘。需要在网络层完全禁止第三方编辑器
的环境，可采用出口策略阻断 `embed.diagrams.net`，失败会显示明确错误并保留本地预览。

## 报告漏洞

漏洞请私下报告——见仓库安全政策 [`SECURITY.md`](../SECURITY.md)（英文），不要为它
开公开 issue。

## 另见

- [使用指南](USAGE.zh.md) —— 工具、环境要求、配置与故障排查
- [实现细节](INTERNALS.zh.md) —— 渲染路径、在线编辑器协议与路由细节
