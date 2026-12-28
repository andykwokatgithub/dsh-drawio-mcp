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
不会弹出浏览器标签页。没有 Desktop 时，还可以在对话里按需打开官方嵌入编辑器，修改后下载副本。

**目录** · [功能](#功能) · [安装](#安装) · [快速上手](#快速上手) ·
[环境要求](#环境要求) · [配置](#配置) · [故障排查](#故障排查) ·
[实现细节](#实现细节) · [已知限制](#已知限制) · [参与贡献](#参与贡献) ·
[安全说明](#安全说明) · [许可证](#许可证)

## 功能

**十二个 MCP 工具。**

| 工具 | 作用 |
|---|---|
| `open_drawio_xml` | 用 mxGraph XML 画图；可选 `lightbox`、`dark`、`postLayout: elk`、`direction`、`routing: libavoid` |
| `open_drawio_mermaid` | 把 Mermaid（支持 28 种图）转成可编辑图表 |
| `open_drawio_csv` | 把 CSV 行数据转成图表（组织架构、表格类） |
| `get_drawio_reference` | 取回完整的 XML / Mermaid 写作参考 |
| `search_shapes` | 约一万个库图形，直接返回可用的 style 字符串 |
| `list_pages` / `get_page` / `set_page` | 按页读写本地 `.drawio` 文件 |
| `save_diagram` | 把图表写入 `.drawio` 文件；`create`（默认）拒绝覆盖已有文件，`replace` 先备份并返回 cell 级 diff；`png` / `verify` 顺带导出与渲染验证 |
| `export_diagram` | 用 draw.io 命令行导出 svg / png / pdf / html / xml / jpg / json；传目录时批量导出其下所有图（`recursive` 含子目录）到同一个输出目录；SVG 自带字体与图表 XML；支持 PDF 裁剪、宽高适配、JPEG 质量、SVG 压缩与 HTML 主题；已有输出默认保留，需显式 `overwrite` |
| `convert_diagram` | 把 draw.io 能打开的文件（`.vsdx`、`.mmd` / `.mermaid`、`.csv`、`.drawio`、`.xml`）转成 `.drawio`；可选 `layout` / `normalize`；覆盖已有目标时先备份 |
| `arrange_diagram` | 用 draw.io 自己的布局引擎整理已保存文档的某一页（预设或 Layout 对话框 JSON）；先备份并返回 cell 级 diff，已经是目标形状的页不动 |

**图表出现的三个位置。**

- 调用过程中与调用结束后，工具行里的**内联卡片**；
- 每轮对话末尾的**可折叠面板**——画过图或交付过图表的每一轮各有一份，这样工具行
  收起后，早先的图仍然可见；
- 右侧栏对已保存 `.drawio` 文件的**预览**：从右侧栏文件页打开时显示图形，而不是 XML。

每个**本地渲染**的预览（Desktop 渲染或随包 viewer）自带控件：缩放、适应 / 1:1
互切、拖拽平移、多页时显示页面列表，以及一个**下载 .drawio** 图标按钮：它把这份
图表的完整 `.drawio` 源文件保存到本地，不经过 Host、不需要命令行、也不依赖任何
安装。Mermaid 或 CSV 的 `#create=` 链接没有 `.drawio` 源文件，对应按钮下载 `.mmd`
或 `.csv` 源文件（**下载源文件**）。按钮的提示文字与无障碍名称写明下载内容，并带有悬停、按下与
键盘聚焦状态。无法使用 Desktop 时，工具栏里还会多出 **在线编辑**：点击后才加载官方
嵌入式编辑器，编辑结果通过 **下载编辑副本** 保存为新的 `.drawio`，不会自动改写原文件。

这条工具栏居在图的下方中间，**任何缩放比例下都不动**。缩放时不跟着跑：控件在用户
操作的瞬间移位，读起来像是界面在回答一个没人问的问题。

**默认不弹浏览器，也不自动加载在线编辑器。** `openBrowser` 默认关闭；卡片和侧栏的
**在网页版中打开** 指向 `https://app.diagrams.net/`，*在桌面版打开* 启动已安装的应用。
有 Desktop 时，预览、导出、转换和桌面版打开优先使用 Desktop。没有 Desktop 时，
**先用随包 viewer/Mermaid/CSV 立即显示本地只读预览**；需要编辑再点 **在线编辑**，
在大型弹窗中按需加载 `embed.diagrams.net` 的官方嵌入编辑器。离线、超时或编辑器
报错时会显示明确、可恢复的提示，本地预览和原文件始终不受影响。`app.diagrams.net/#R`
仅在用户主动点击时于新标签打开，是逃生入口而不是 iframe 或默认首屏。

## 安装

装进一个已经在跑 DSH 的 profile：

```bash
dsh plugin --profile web add dsh-drawio-mcp
```

然后重启 DSH：MCP 行在启动时组合。安装包里已经带有它要启动的
`@drawio/mcp@1.13.1`（并已打好补丁），所以安装过程不跑构建脚本、运行时不需要
联网、也不需要 pnpm 批准构建脚本。在仓库里开发时，用 `npm run prepare-runtime`
从 `runtime/` 重建这份副本。

如果要从本地 checkout 安装（开发场景）：

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
dsh plugin --profile web add link:./dsh-drawio-mcp
```

## 快速上手

用自然语言描述你要的图：

> 画一张服务架构图：最前面是 API 网关，后面接两个 Node 服务和一个 Postgres 主库，
> 消息队列再分发到两个服务。

agent 会调用 `mcp__drawio__open_drawio_xml`，结果同时出现在工具行的卡片和本轮末尾
的面板里。点本轮面板上的 **以窗口查看** 按钮可以整窗查看图表。卡片标题栏和本轮
面板的那一行都只有一个 **⋯**（“更多操作”）按钮，图标与对话顶部菜单的省略号一致；
三个动作都收在它打开的菜单里：**下载 .drawio** 把文档存成可以交给 draw.io Desktop 打开的文件，
**在桌面版打开** 直接在已安装的应用里打开这份文档，**在网页版中打开** 则交给
`app.diagrams.net`。想留在工作区里，让 agent 把 XML 写进文件，右侧栏预览会直接
渲染它。

如果 agent 改走文件工具（`save_diagram`、`convert_diagram`、`arrange_diagram`、
`set_page`），或用 `present` 交付 `.drawio` 文件，这一轮末尾同样会出现面板，不需要
调用过 `open_drawio_*`。面板通过该会话的 workspace-files remote 读取文档，展开后
使用相同的本地预览。

## 环境要求

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0 || >=0.3.0-rc.2 <0.4.0 || >=0.4.0-rc.1 <0.5.0`**
  —— 声明在 `engines.dsh` 里，超出范围的宿主会被 Plugin Manager 拒绝。客户端
  半边用到 `uiConversation`、`locale`、`documentPreviews` 和 `sidebar` 文档预览
  动作槽位。0.4.0-rc.1 起 `workspaceFiles.readBytes` 改收 `WorkspaceLocation`；
  插件同时保留 0.3 的字符串参数回退，见下文。
- **Node ≥ 22.19.0** —— 侧栏预览用 `CompressionStream('deflate-raw')` 压缩文档并
  自行拼出链接片段。
- **网页版和网络只在需要时使用** —— viewer、Mermaid、CSV 本地表格和许可文本随
  包装在 `runtime/assets/`；预览这些资源都来自本地，不需要先从 CDN 下载。
  `search_shapes` 的图形索引（首次约 4.8 MB）和图标服务仍需网络。没有 Desktop
  时，卡片、轮末面板、窗口预览和右侧栏都在页面内用这些随包资源渲染。在线编辑是
  显式操作：只有用户点击 **在线编辑** 才会把图表交给官方 `embed.diagrams.net`
  编辑器，且仅在 `baseUrl` 为默认 `https://app.diagrams.net/` 时提供；自建实例不会
  被悄悄发到公共编辑器，仍可用本地预览或新标签链接。`baseUrl` / `DRAWIO_BASE_URL`
  可把编辑链接指向自建实例。
- **draw.io Desktop（可选，推荐）** —— 装了它的命令行后，预览先由 Host 用
  Desktop 渲染，`save_diagram` 可导出与验证，`export_diagram` 覆盖全部格式，
  `convert_diagram` 处理 Visio / Mermaid / CSV 输入，`arrange_diagram` 使用编辑器
  自己的布局引擎，*在桌面版打开* 打开一份副本。Mermaid 和 CSV 会先在服务端转成
  XML。没有 Desktop 时，预览使用随包只读渲染器；依赖 CLI 的文件工具会报告未
  安装，并提示改用网页版。

## 配置

在 profile 的 `cordis.patch.yml` 中覆盖 Host 行即可；不要改 bundle 自带的 patch。

```yaml
- id: drawio-diagram-card
  name: dsh-drawio-mcp
  config:
    drawioCli: ''
    baseUrl: ''
    openBrowser: false
```

| 字段 | 默认 | 含义 |
|---|---|---|
| `drawioCli` | `''`（自动探测） | draw.io 可执行文件路径；空值时使用进程环境 `DRAWIO_CLI`，再依次查找常见安装位置和 `PATH`。同一个值同时交给 Host 路由和 MCP 子进程。便携版/非标准安装时设置它。 |
| `baseUrl` | `''`（`https://app.diagrams.net/`） | 编辑/打开链接使用的 Web 版地址；空值时使用进程环境 `DRAWIO_BASE_URL`。无 Desktop 时，官方嵌入式在线编辑器只在默认 `app.diagrams.net` 下按需提供；自建实例走随包本地预览，新标签链接仍指向配置的实例，避免把图发送到公共编辑器。 |
| `openBrowser` | 未设置 | `true` 时 `open_drawio_*` 直接打开系统浏览器；Web/Desktop 客户端保持关闭；headless / SDK / ACP 等没有 Web 客户端的 profile 建议设为 `true`。未设置时跟随进程环境 `DRAWIO_BROWSER`。 |

MCP 行的 `command`、`cwd`、`args`、`env` 由 bundle 根据 Host 服务生成；不要覆盖它的 `env`，否则会丢掉统一的 `DRAWIO_BROWSER` / `DRAWIO_BASE_URL` / `DRAWIO_CLI` 值。其余高级变量仍从 DSH 进程环境继承：`DRAWIO_ICON_SERVICE_URL`、`DRAWIO_ELK_URL`、`DRAWIO_SHAPE_INDEX_URL`、`DRAWIO_NORMALIZE`、`DRAWIO_CLI_TIMEOUT_MS`。

`toolLoading` 有意保持 `eager`。十二个工具的说明都很长（`open_drawio_xml` 带着整套
XML 规则），改成 `on-demand` 能省 token——但这个插件用得够频繁，每次多一趟
`load_tools` 往返比省下的 token 更贵。

## 故障排查

| 现象 | 原因与处理 |
|---|---|
| 十二个 `mcp__drawio__*` 工具不见了 | MCP 行在启动时组合。安装或升级后重启 DSH。 |
| DSH 日志里出现 `spawn C:\…\node.exe ENOENT` | 行的 `cwd` 指向了不存在的目录。当前版本由 bundle 自身推导；若仍有旧覆盖写死了路径，删掉那行覆盖。 |
| 卡片显示 *非绘图文件* / *Unexpected token inside opening tag* | 图表 XML 非法（最常见是 `style` 里出现未转义的引号）。让 agent 重新输出 XML，或修正该属性。 |
| 侧栏显示 XML 而不是图 | profile 没有侧栏文档预览包。否则预览会随包 viewer 在页面内渲染；装了 Desktop 时由 Host 通过 CLI 渲染。 |
| 无 Desktop 时预览转圈或空白 | 内置预览都在页面内使用随包 viewer/Mermaid/CSV 表格，不等待网络。先看本地预览是否已出现；本地渲染本身失败时会显示明确错误和重试/打开网页版入口，而不再静默嵌入外部 viewer。 |
| 点「在线编辑」后提示当前离线或未能及时就绪 | 在线编辑器需要网络，首次冷启动可能要十几秒。弹窗会先显示加载进度，约 8 秒后提示网络较慢，45 秒仍未完成 `init → load` 握手才判定本轮超时。可按提示重试、在网页版新标签打开，或返回本地预览；原文件不会被修改。 |
| 想保留在线编辑的修改 | 点弹窗底部的 **下载编辑副本**，浏览器会保存 `diagram-edited.drawio`。当前版本只下载副本，不写回 DSH 工作区或原文件；Mermaid/CSV 编辑后也保存为 `.drawio` XML。 |
| `export_diagram` / `convert_diagram` / `arrange_diagram` 说 draw.io 未安装 | 这些工具需要 Desktop CLI。CLI 依次在 `drawioCli`、`DRAWIO_CLI`、常见安装位置和 `PATH` 中查找；先用 `draw.io.exe -V` 确认，便携版请在 Host 行配置 `drawioCli`。也可以在网页版手动导出/转换/布局。 |
| 第一次 `search_shapes` 很慢 | 首次使用会下载约 4.8 MB 的图形索引；进程内保留内存缓存，按用户落盘的缓存之后每次启动用 ETag 重验证。 |
| 新发布的版本从镜像源装不上 | 镜像对新包有同步延迟；把 `npm_config_registry` 指向 `https://registry.npmjs.org`，或稍等。 |

## 实现细节

### 工作原理

每次 `open_drawio_*` 调用返回一个带 fragment 的 draw.io URL：MCP 服务器把工具的
`content` 参数压缩编码后放进 fragment，由浏览器解码。浏览器端有 Desktop 时用本机
CLI 渲染，否则在页面内用随包 viewer/Mermaid/CSV 表格直接渲染。新标签里的
`app.diagrams.net/#R` 只作备用；没有 Desktop 时的内嵌编辑统一走官方
`embed.diagrams.net`，不再尝试框住禁止嵌入的 `app.diagrams.net`。只有未知的
`#create` 负载既没有本地渲染器、也无法交给 embed 编辑器时，才保留旧的外部只读
`viewer.diagrams.net` 兼容路径；常规预览和本地渲染失败都不再等待该外部页面。
有 Desktop 时，客户端把图表 XML POST 给本插件自己的 Host 路由
（`/drawio/render`、`/drawio/open`），由本机 Desktop CLI 处理。返回之前，服务器会
修复并规范化 XML——泄漏的 tool-call 标签、未转义字符、边关系、缺失的边几何、过小的容器。

客户端半边（`client.js`）贡献两个扩展点：

- 三条按工具名 keyed 的 `tool.call.toolview` —— 内联卡片；
- 一个**按轮次作用域的 conversation definition**（`drawioTurn`），把该轮的
  `open_drawio_*` 结果折叠成 URL 图表，把 `save_diagram`、`convert_diagram`、
  `arrange_diagram`、`set_page` 和 `deliverables/presented` 事件折叠成已保存的
  `.drawio` 文件路径；它用 `buildLocationData` 发布 `{ diagrams, files }`，同时
  注册一条 `conversation.chat.turnTail` 读取 `turn.data.get('drawioTurn')`。

从会话日志而不是客户端内存推导面板，是它「按轮次」且不会跨会话串台的原因。可见
文本统一走 Client 的 locale 服务，命名空间为 `drawio`。

文件项通过 `remote.workspaceFiles.readBytes` 读取，和右侧栏预览使用同一个受会话
限制的 remote。DSH 0.4 的签名是 `(sessionId, { path, hostId? }, options, signal)`，
路径必须是绝对路径；DSH 0.3 是 `(sessionId, path, options, signal)`。适配器先按新
契约传 `WorkspaceLocation`，若新调用未返回数据再退回旧字符串路径，所以两个大版本
都能读取本地 Host 上的已保存文件。关联服务同时通过 `remote:workspaceFiles`（0.4
冒号键）与 `remote.workspaceFiles`（0.3 点号键）注入，读取器用集合去重并在释放时
通知订阅者，兼容层不会重复持有或提前清空 reader。若该轮用 `present` 交付了
`.drawio` 文件，最终交付的文件会替代文件工具产生的中间目标，不会把临时文件额外
显示成面板。

registration 走 `ctx.inject(['uiConversation'], …)` 而不是在 `apply` 里
`ctx.get()`：conversation 服务不保证在本模块 apply 时已存在，而一次静默失败的
注册会让每一轮都失去面板。

### 在线编辑（无 Desktop）

只有 Host 报告 `available: false`、链接来自默认官方编辑器基址、并且已有可交给
编辑器的完整负载时，本地工具条或 CSV 表头才显示 **在线编辑**。它不用于有 Desktop
的路径，也不在网络预热时自动加载。

- **官方入口。** 点击后打开大型模态弹窗，按需创建 iframe：
  `https://embed.diagrams.net/?embed=1&proto=json&spin=1&libraries=1&noSaveBtn=1&saveAndExit=0&noExitBtn=1&suppressNewWindows=1`。
  `app.diagrams.net` 的 `frame-ancestors` 拒绝被 DSH 嵌入，因此从不作为 iframe 源。
- **协议。** 只接受来自该 iframe 窗口且 `origin === "https://embed.diagrams.net"`
  的 JSON 字符串事件；所有 `postMessage` 的 `targetOrigin` 都精确指定，不使用 `*`。
  收到 `init` 后发送 `load`：文档传完整 XML（`autosave: 1`、`modified`、标题、
  深色标记）；Mermaid / CSV 传 `descriptor: { format, data }`。收到 `load` 才进入就绪态。
  `init → load → export` 的 XML 往返同时覆盖这三类负载。
- **加载与错误状态。** 加载期间弹窗显示带无障碍进度条的加载层并保留后台本地预览，
  约 8 秒后换成“网络可能较慢”的说明；45 秒仍未完成握手才显示超时错误。离线时
  根本不挂载 iframe，立即给出离线说明。编辑器返回错误或 `load` 带 `error` 会结束
  本次加载并显示明确错误。错误面板提供 **重试**、**在网页版新标签打开** 和
  **返回本地预览**；本地渲染失败本身也会显示错误与重试/在线编辑/新标签入口，不再
  静默换成外部只读 viewer。
- **保存副本，不写回。** 弹窗头部由 DSH 提供标题和关闭按钮，底部提供状态行与
  **下载编辑副本**。点击后向编辑器发送 `{action: "export", format: "xml"}`，收到
  `export.xml` 后由浏览器保存 `diagram-edited.drawio`，并显示“已下载编辑副本，原文件
  未被改写”。Mermaid / CSV 的编辑结果同样保存为 `.drawio` XML，界面会明确说明。
- **不丢修改。** `autosave` 事件标记脏状态并递增修订号；导出期间如果又有新修改，
  旧快照下载成功后仍保持未保存状态。关闭正在导出或有未下载修改的弹窗时先显示确认，
  默认焦点在 **继续编辑**，Esc 先取消确认，只有明确选择 **放弃并关闭** 才丢弃；
  有未下载修改时还注册 `beforeunload` 提醒。导出报错或 10 秒未响应会在编辑器仍保留、
  修改仍可重试的状态下显示错误。
- **隔离与主题。** iframe 使用
  `sandbox="allow-scripts allow-same-origin allow-modals"`、`allow="clipboard-write"`、
  `referrerPolicy="no-referrer"`；没有顶层导航、弹窗逃逸等权限，新窗口能力由 URL
  参数关闭。加载消息的 `dark` 读取 DSH 的主题背景 token，令牌不可用时退回
  `prefers-color-scheme`。弹窗本身复用宿主风格的模态层：页面滚动锁定、Esc/Tab
  焦点圈、关闭后归还焦点，并支持嵌套在内层预览窗口之上。

### 右侧栏的已保存文件

右侧栏打开的任何文件都由 `text` 文档标签页渲染，它会问 `documentPreviews` 哪个实现
认领该后缀。这里用到该包的两个公开扩展点：

- `documentPreviews.register`，`extensions: ['drawio', 'drawio.xml']`、
  `priority: 'extension'`、`loading: 'bytes-complete'` —— 认领后缀，文件以字节形式
  读一次交给正文；
- 在 keyed 的 `sidebar.right.tab.document` 上以同一 id 注册 `slots.register` ——
  负责绘制的正文。

有 Desktop 时，Host 用 Desktop CLI 把当前页渲染成 SVG；没有 Desktop 时，正文在
页面内加载随包的 viewer 脚本，在离屏舞台里画成 SVG，只保留结果，并保留自己的
控件——`−`、**适应 / 1:1**（适应是四角框，1:1 是数字）、`+`、拖拽平移、滚轮
缩放——表面尺寸恰好是「文档 × 倍率」。右侧栏预览也走这条本地路径，不再等待
公共网页查看器。那颗切换按钮在「整图适应」与「真实像素」之间互切：viewer 是在
自己的舞台上绘制 SVG 的，所以 1:1 取的是那个舞台倍率的倒数，而不是倍率 1。本地
模式不需要经 Host 往返。多页 `<mxfile>` 会保留每一页与页名，并在缩放控件旁显示
`‹ 1/3 ›`：点页数本身会展开页名列表，当前页高亮。存在 `<diagram>` 里以压缩形式
保存的页，也按分享链接片段的同一套方式解压。

Mermaid 生成的图走的是另一种链接——`#create={"type":"mermaid",…}`，里面是源码而
不是文档。有 Desktop 时，MCP 工具可能会先在服务端把它转成 XML；否则由随包的
Mermaid 11.17.2 在页面内渲染，无论在线还是离线，都与文档预览共用同一套表面与
缩放控件（一张图，没有页列表）。draw.io 自己的导入器从 viewer 脚本里拿不到（没有暴露解析器），
两边输出的差别只在样式。`create=` 的 **CSV** 链接在没有 Desktop 时只显示本地
简化表格，不能还原 draw.io 的自动布局与样式。

一条 keyed 的 `sidebar.right.tab.document.action` 在工具栏里显示“打开方式”控件。
Host 报了 draw.io Desktop 时，它是一枚 split button：主控是显示器图标（tooltip 与
无障碍名写着 **在桌面版打开**）——点击把文件自己的 `dsh-resource://` 地址交给
Host，在真实文件上启动桌面版，在那边保存后侧栏会因为文件变化自动刷新；右侧 caret
打开菜单，列出 **在桌面版打开** 与 **在网页版中打开**（同样的片段，指向
`app.diagrams.net`，与卡片上的链接同一个目的地）。没有 Desktop（或还没探到）时，
控件就是 **在网页版中打开** 链接；尚未探到状态时暂不显示。菜单由本插件自己的
`Menu` 组件实现：固定定位、方向键行走、Esc 与选择后的焦点归还，不加载其他 Harness
Client 包。地址来自 tab 自己的 content id——这个 keyed slot 只转发字节，不转发文件
地址。

控件遵循宿主 header 的顺序；不再注入全局样式或改写另一个包的 DOM，因此 Tab 顺序
与视觉顺序一致。

Host 半边注册四条仅限 owner 的 `/drawio` 路由：`status`、`render`、`open` 和
`open-file`，以及两条 `auth: 'required'` 的静态资源路由
`/drawio/assets/viewer-static.min.js` 与 `/drawio/assets/mermaid.min.js`。卡片提交
的是图表 XML，从不提交路径；`render` 与 `open` 只写插件缓存下的生成文件。
`open-file` 是唯一接触用户文件的路由：它按该 Session 的 workspace 根解析地址，拒绝
根外路径，并先解析符号链接。DSH 0.4 把作用域的 `workspaceRoot` 换成了
`roots: [{ host, rootDir }]`；路由只取经过验证的本机 `local` 绑定，兼容 0.3 的
旧字段，并对仅属于远程执行主机的路径或带 `?host=` 的地址明确拒绝，避免把远程目录
误当成本机桌面路径。

那个 action 是一枚 **24px 描边 split**，和同一行平台自己的「打开方式」按钮用同一套尺寸：
0.5px 边框、同一条 hairline 分隔、两段各自的悬停背景，所以每段都是真正可点的目标，而
整行不会出现两种器形。旁边的 viewer 选择器写的是**模式**（"图表" / "Diagram"），所以
"draw.io"不会在一行里出现两次；展开的菜单读作"图表"和"纯文本"，是两个模式，而不是一个
产品加一个格式。它保持平台的文字形态：模式名是那一行里唯一说明"在看什么"的文字。

无 Desktop 时，**在线编辑** 弹窗里的菜单、工具按钮、页面标签和图形库由官方编辑器
在 iframe 内绘制；外层标题、提供方标识、关闭按钮、状态行与 **下载编辑副本** 由
本插件绘制。官方自带的 Save / Save and exit / Exit 通过 URL 参数隐藏，宿主用
`export` 动作取得当前 XML，再由浏览器下载，因此不会出现两套保存按钮或让人误以为
已写回原文件。iframe 的 `allow` 只委派 `clipboard-write`，让编辑器内的复制操作
有可用的策略基础；具体系统剪贴板行为仍由浏览器和用户手势决定，本插件的下载不依赖
剪贴板。旧的外部 `viewer.diagrams.net` 只用于未知 `#create` 兼容路径，它仍使用自己
的只读工具栏。

认领的是后缀而不是文件类型：viewer 菜单里仍然列出纯文本实现，所以 XML 源码一键可
达，而一个只是名字叫 `*.drawio` 的无关文件会明确说明这一点——并给出同样的退路——
而不是画出一片空白。

### 下载 .drawio

预览工具栏里那个向下箭头的图标按钮，负责把这份图的源文件带出对话：**下载 .drawio**。
它把完整文档（包含全部页面）按原始 XML 下载为 `.drawio` —— 不经过 Host、不用命令
行、不依赖任何安装。Mermaid 的 `#create=` 链接没有 `.drawio` 源文档，那个按钮显示为
**下载源文件**，下载的是 `.mmd` 源文件。

原来这里的**导出 SVG** 按钮已由它取代。要 SVG / PNG / PDF 等导出成品，用
`export_diagram`：它经 draw.io Desktop 命令行运行真正的渲染器，支持全部导出格式，
字体与图表本体也能一起嵌进去。也可以在右侧栏里用「在桌面版打开」交给 draw.io，
再在那里另存。

### 只有加载到的轮次才有面板

面板只能描述 Client 已加载的轮次，而 UI 打开会话时用的是**分页**视图：
`HISTORY_PAGE_OPTIONS` 要求 `maxMessages: 500` 与
`turnWindow: { minMessages: 50, minTurns: 2 }`，宿主侧的 `paginate` 切在倒数第二个
`turn/start`。所以重新打开一个很长的会话，起点大约是最后两轮。

窗口之外的轮次没有可折叠的事件，也就没有面板；如果最后那几轮什么图都没画，重开的
对话看起来一个面板都没有，尽管更早的图都还在日志里。向上滚动会调用 `loadOlder()`
把更早的一页插到前面并折叠，进入视野的轮次就出现面板。图本身从不丢失：只要会话还在，
它就在 `tool/result` 里。

### 仓库结构

| 路径 | 作用 |
|---|---|
| `package.json` | Bundle 清单：`dsh.bundle.patch` + `dsh.client`、`engines.dsh`、`engines.node` |
| `cordis.patch.yml` | 两行：`dsh-mcp-client` 的 stdio 服务器，以及本包的 Host 半边 |
| `index.js` | Host 半边：发布 `drawioRuntimeDir` / `drawioRuntimeEnv`，注册 Desktop/预览路由与 `/drawio/assets/*` 静态资源路由 |
| `client.js` | 内联卡片、轮末面板、`drawioTurn` 定义、侧栏 `.drawio` 预览、词典 |
| `runtime/` | pinned 的 `@drawio/mcp@1.13.1`（git 忽略，`prepack` 重建）以及随包的 viewer/Mermaid 资源与许可文件 |
| `locale/{en,zh}.json` | Plugin Manager 的标题与描述 |
| `docs/` | 插件详情页文档与配图，每种语言一份 |
| `icon.svg` | 手绘图标 |
| `scripts/` | 开发工具，见下 |
| `LICENSE`、`THIRD-PARTY-NOTICES.md` | 本包的 MIT 许可证，以及 draw.io viewer、Mermaid 和 `@drawio/mcp` 的许可说明 |
| `CHANGELOG.md` | 每个版本的发布说明 |
| `README.md`、`i18n/README.zh-CN.md` | 本文档的英文版与简体中文版。仅 `README.md` 留在包根目录，确保 npm 页面始终选用英文规范 README。 |
| `.github/workflows/` | `ci.yml`（校验）与 `release.yml`（在 GitHub Release 时发布） |
| `diagrams/` | 保存图表的输出目录（不属于发布包） |

### 本仓库沉淀的绘图约定

这些约定都来自真实缺陷，它们决定一张图是好看还是连线穿框。

- **手工放置的 XML**：传 `routing: "libavoid"`。它在保持你顶点位置的同时把连接线
  绕开图形。
- **`postLayout: "elk"`** 只用于 Mermaid 流程图且满足其一：≥20 个节点、≥3 个判断、
  有回边、或 ≥3 个端点。**绝不**用于带 swimlane 或嵌套容器的 XML——它会重新摆放
  一切并破坏嵌套。它也与 `routing` 互斥。
- **手机/卡片外框**：把外框做成 `swimlane`，标题栏由图形自身绘制并被圆角裁掉。在
  圆角框上叠一个方形标题矩形，就是"角会突出来"的原因。
- **出边控件**放在连线的出发侧；把按钮放在内侧会让连接线穿过相邻图形。
- **交付前先渲染。** 只看 SVG/XML 发现不了交叉线或被裁的角；`scripts/render.mjs`
  能做到。

### 脚本

只有 `prepare-runtime.mjs`、`repatch.mjs`、`validate.mjs`、`test-runtime.mjs`、
`test-client.mjs` 和 `test-editor.mjs` 会随包发布，其余是仓库里的开发工具。

| 脚本 | 用途 |
|---|---|
| `render.mjs` | 通过无头 Edge 把 `.drawio` 文件**或** draw.io 链接渲染成 PNG |
| `theme.mjs` | 用调色板（`dark`、`mono`）重绘 `.drawio` 文件而不动几何 |
| `repatch.mjs` | `npm install` 之后重新施加仓库内的改动；幂等 |
| `prepare-runtime.mjs` | 在 `runtime/` 里 `npm ci` + `repatch.mjs`；`prepack` 入口 |
| `validate.mjs` | 校验清单、locale、patch YAML（含 `!!js`）、图标与随包资源哈希；缺少 `js-yaml` 时失败 |
| `test-runtime.mjs` | 校验 Host 配置 schema、路径约束、配置的 CLI 解析、保存/备份行为、导出路径解析和 413 路由响应 |
| `test-client.mjs` | 用事件夹具校验客户端 `drawioTurn` 投影（不需要浏览器） |
| `test-editor.mjs` | 用 Node 断言、React 19、jsdom 与官方 semver 校验编辑器协议/状态机、离线与超时/错误/放弃确认等真实组件交互、workspace-files 双契约及 `engines.dsh` 兼容范围；不访问网络 |
| `probe.mjs` | 不启动 DSH，直接握手 stdio 服务器并列出工具 |
| `inspect-url.mjs` | 解码分享出去的 draw.io 链接并打印其标签 |
| `session-timeline.cjs` | 打印某个已存会话的工具时间线（用于排查"为什么没发生"） |
| `read-session.cjs` | 把已存会话日志解压成文本 |

### 仓库内的补丁

`runtime/node_modules/@drawio/mcp/src/index.js` 里带了十二处
`DSHPATCH(drawio-mcp-dsh)` 改动：

1. 每个 `open_drawio_*` 结果结尾的文字。上游让模型把 URL 交给用户，而对话卡片
   本来就提供了这个链接；补丁改为不让它重复。
2. `DRAWIO_BROWSER=off` 时同一段说明。
3. 生成链接之前，Mermaid 或 CSV 源码会交给 draw.io 桌面版命令行转成 XML
   （`runtime/normalize-via-cli.mjs`，放在 `node_modules` 之外，安装不会覆盖），
   于是工具返回 `#R` 而不是 `#create={...}`。`#create=` 是"让 draw.io 在浏览器里
   现转的配方"而不是图：预览要显示它，就得自带一个 Mermaid 渲染器，版本还会和编辑器
   漂移。转换之后编辑器打开的是真正的文档，预览画的也是同一个东西。
4. 四个文件级工具——`save_diagram`、`export_diagram`、`convert_diagram`、
   `arrange_diagram`——的描述与处理分支（共八处），以及 `set_page` 改走
   `save_diagram` 的 replace 路径，让页面改写先备份并返回 cell 级 diff。

任何安装都会覆盖这些改动——`npm run prepare-runtime` 会重新施加，`scripts/repatch.mjs`
在施加失败时以非零退出，避免留下未打补丁的服务器。每处补丁靠自己的哨兵字符串识别，
所以文件里已有旧补丁时，新补丁仍会补上。改完重启 DSH 让子进程重载。

## 已知限制

- `open_drawio_*` 只返回链接，从不写文件。会写盘的是五个工具：`save_diagram`
  写 `.drawio`（`create` 默认拒绝覆盖，`replace` 先备份再改并返回 cell 级 diff，
  `png` / `verify` 经命令行渲染），`set_page` 改写已有文档的一页（先备份，再返回
  cell 级 diff），`export_diagram` 把已保存文件导成 svg / png /
  pdf / html / xml / jpg / json，`convert_diagram` 把 draw.io 能打开的文件转成
  `.drawio`，`arrange_diagram` 整理已保存文档的某一页。后三个需要 draw.io
  Desktop，`save_diagram` 的 `png` / `verify` 也需要；覆盖已有目标时都会先备份。
- 打开的图永远是新的未命名图，无法修改保存在云端的文件。
- 页面工具只接受以 `.drawio` 或 `.xml` 结尾的本地路径。
- 预览工具栏的下载按钮保存的是 `.drawio` 源文件（Mermaid 为 `.mmd`、CSV 为 `.csv` 源文件），
  不再导出 SVG。要 SVG 或 PDF / PNG 等成品，用 `export_diagram`（draw.io
  命令行），或 `scripts/render.mjs`（无头 Edge，不需要命令行）。
- **预览是只读的，在线编辑是用户点击后的独立模态操作。** 预览始终按
  **Desktop → 随包渲染器** 选择。有 Desktop 时 Host 用 CLI 渲染；无 Desktop 时在
  页面内使用随包 viewer（`mermaid.min.js` 与 `viewer-static.min.js` 随包），右侧栏
  文件与轮末面板同样如此。没有侧栏文档预览包的 profile 只是不认领后缀，文件按文本
  显示。没有 Desktop 时可点 **在线编辑** 进入官方嵌入编辑器，但它依赖网络；第三方
  在线编辑器不可用（离线、受限、超时或协议错误）时保留本地预览并明确报错。
  `viewer.diagrams.net` 只保留给未知 `#create` 负载的旧兼容路径，不再是本地渲染
  失败的兜底。
- **在线编辑只下载副本，不写回。** 弹窗导出的文件由浏览器下载为
  `diagram-edited.drawio`；它不会修改原始 `.drawio`、右侧栏打开的字节或对话中的原
  预览，也不会自动保存到工作区。需要持久化时由用户保存下载文件，或显式让 agent 用
  `save_diagram` / `set_page` 写入工作区。
- Mermaid 在没有 Desktop 时始终由随包 Mermaid 在页面内渲染（第二套渲染器，排版与
  主题和编辑器不完全一致）。CSV 在没有 Desktop 时只有本地简化表格，不还原
  draw.io 的自动布局。要求与编辑器严格一致时，可安装 draw.io Desktop 或设置
  `drawioCli`，也可按需点 **在线编辑** 使用官网编辑器后下载 `.drawio` 副本。

## 参与贡献

欢迎在 [github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp)
提 issue 和 PR。

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm install               # 安装根目录开发依赖：js-yaml、React、jsdom、semver
npm run prepare-runtime   # 把 vendored 服务器装进 runtime/
npm test                  # 语法 + 清单、locale、patch、图标、资源校验
```

CI 在 Node 22.19.0 与 22.x 上跑同样的测试脚本（包括 React/jsdom 的编辑器行为与
协议检查），并额外做语法检查、绝对路径 grep、构建脚本和 tarball 内容检查。
`npm test` 也会检查 `runtime/normalize-via-cli.mjs` 的语法，但不跑这些 CI 专属检查。
改 `cordis.patch.yml` 时必须保证 MCP 行里没有绝对路径——CI 会 grep；改 `client.js`
应该在活的 DSH 里试，因为客户端半边只存在于 Web UI 之中。在线编辑的真实外部协议
还需在能访问 `embed.diagrams.net` 的浏览器中验收；不访问外网的自动化测试不替代该步。

开发环境搭建、CI 强制的规则和 PR 约定见 [`CONTRIBUTING.md`](../CONTRIBUTING.md)。

### 发版

发布由 GitHub Release 驱动，所以 tag、变更日志和 npm 上的 tarball 不会各说各话：

1. 改 `package.json` 里的 `version`，把变更日志 `## Unreleased` 的内容并入对应的
   `## <version>` 小节；
2. `git commit`，打**恰好** `v<version>` 的 tag，一并推送；
3. 在该 tag 上建 GitHub Release 并发布。

随后 `.github/workflows/release.yml` 会校验 release tag 与清单版本一致，对公共
registry 执行 `npm publish`，并附加 npm provenance 证明。勾了 **pre-release** 的
release 会发布到 `next` dist-tag，而不是 `latest`。

workflow 使用仓库 secret `NPM_TOKEN` 鉴权；包的 `publishConfig` 把 registry 钉在
`registry.npmjs.org`，所以本机默认用镜像源的贡献者也不会发错地方。不要在还有未提交
改动时执行 `npm publish`——`prepack` 会把运行时打进 tarball，但证明指向的是已推送的
commit。

`prepack` 会在 `runtime/` 里跑 `npm ci`，因此 `npm pack` 和 `npm publish` 需要一次
网络；发布出去的 tarball 不需要。

## 安全说明

- **图表去向取决于路径。** MCP 服务器把压缩后的图表放进返回链接的 URL fragment；
  fragment 不随 HTTP 请求上传，由对话卡片与侧栏在浏览器里解码。有 Desktop 时，
  客户端把图表 XML POST 给本插件自己的 Host 路由（`/drawio/render`、`/drawio/open`），
  由本机 Desktop CLI 处理。无 Desktop 时，内置预览由随包 viewer/Mermaid/CSV 表格
  在本机处理，不访问外部图表服务。**按需在线编辑是远程第三方路径：** 只有用户点
  **在线编辑** 后，客户端才加载 `https://embed.diagrams.net/` 的脚本，并把图表内容
  通过 `postMessage` 交给 iframe。官方说明编辑器数据在客户端传递，桌面与本地预览
  不会加载该远程脚本；但远程编辑器代码客观上有能力接触图表内容，并会发起自身的
  静态资源与运营请求（包括图表/CSV 在线导入时的字体等）。主动点开 **在网页版中
  打开** 会把 `#R` / `#create` 片段交给 `app.diagrams.net`。未识别的旧 `#create`
  兼容路径才可能使用 `viewer.diagrams.net`。敏感图只用 Desktop 或随包本地预览；
  不要把敏感图送到公共在线编辑器，自建 `baseUrl` 时插件不会自动启用公共 embed。
  `search_shapes` 的图形索引、ELK 包和图标服务仍可能访问外部源。
- **文件工具会读写 agent 指定的文件。** `list_pages`、`get_page`、`set_page`、
  `save_diagram`、`export_diagram`、`convert_diagram` 和 `arrange_diagram` 接受
  `.drawio` / `.xml` 路径（`convert_diagram` 还会读 `.vsdx`、`.mmd`、`.csv`）；
  `runtime/…/pages.js` 校验页面文件后缀。**这些工具不是 DSH 原生文件工具，不经过
  DSH 的文件沙箱或 `read-only` 策略**；它们在 DSH Host 进程的权限下写盘，能改写
  该进程可触及的匹配文件。`runtime/normalize-via-cli.mjs` 和这些写路径直接使用
  `node:fs`。把图表路径当作 agent 提出的其他本机写操作一样对待；需要严格限制时
  不要向不受信任的 agent 暴露这些工具，或使用隔离的 DSH profile/账号。
- **CLI 在本机运行。** 需要 CLI 的操作（`export_diagram`、`convert_diagram`、
  `arrange_diagram`，以及带 `png` / `verify` 的 `save_diagram`）会用私有的
  Electron profile 启动已安装的 draw.io Desktop 命令行，处理 agent 指定的路径和
  临时副本。文档引用的远程图片或素材库可能被下载，和在 draw.io 里打开一样；本地
  CLI 不上传文档。*在桌面版打开* 改用用户自己的 profile 启动应用，这样已打开的
  窗口会收到文件。
- **桌面动作限定在 Host 侧。** `/drawio/status`、`/drawio/render`、`/drawio/open`
  和 `/drawio/open-file` 都是仅限 owner 的 Host 路由。卡片只提交图表 XML，从不提交
  路径；渲染只写入插件自己缓存目录下的生成文件。侧栏提交 `dsh-resource://file/
  session/…` 地址，Host 按该 Session 的 workspace 根解析，拒绝根外路径，并先解析
  符号链接。两条 `/drawio/assets/*` 静态资源路由只要求认证，不发用户数据。
- **写入是原子且结构化的。** `set_page` 拒绝包含 `<diagram>` 的内容，并通过临时文件
  加 rename 写入，所以失败的编辑不会截断原文件。
  `save_diagram`、`set_page`、`convert_diagram` 和 `arrange_diagram` 覆盖已有目标时先备份。
- **默认不弹浏览器。** `openBrowser` 未设置时跟随 `DRAWIO_BROWSER`，出厂为 off；
  只有卡片和侧栏自己的按钮会打开网页版或桌面应用。headless / SDK / ACP profile
  可显式设 `openBrowser: true`，让 `open_drawio_*` 直接打开系统浏览器。
- **嵌入式在线编辑器受约束。** 代码只在用户点击后挂载官方 `embed.diagrams.net`；
  iframe 设 `sandbox="allow-scripts allow-same-origin allow-modals"`，不放行顶层导航
  或弹窗逃逸；`postMessage` 的发送目标固定为精确 origin，接收同时校验 `origin`
  与 `source`。弹窗与内置编辑器工具栏均由 DSH 的 React 组件绘制，不使用 `eval`、
  动态远程脚本注入或 `dangerouslySetInnerHTML` 注入 XML；导出由 DSH 自己接收
  `export.xml` 并作为浏览器下载保存，不自动写盘。需要在网络层完全禁止第三方编辑器
  的环境，可采用出口策略阻断 `embed.diagrams.net`，失败会显示明确错误并保留本地预览。

漏洞请私下报告——见 [`SECURITY.md`](../SECURITY.md)，不要为它开公开 issue。

## 许可证

MIT —— 见 [`LICENSE`](../LICENSE)。draw.io MCP 服务器和随包 viewer 是 Apache-2.0，
Mermaid 是 MIT；见 [`THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md)。
