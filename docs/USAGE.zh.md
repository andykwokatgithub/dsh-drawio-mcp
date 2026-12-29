# 使用指南

[English](USAGE.md) · **简体中文**

[返回 README](../i18n/README.zh-CN.md)

本指南介绍工具、预览出现的位置、环境要求、配置、故障排查、已知限制，以及本仓库
沉淀的绘图约定。

**目录** · [工具](#工具) · [图表出现的位置](#图表出现的位置) ·
[快速上手](#快速上手) · [环境要求](#环境要求) · [配置](#配置) ·
[故障排查](#故障排查) · [已知限制](#已知限制) · [绘图约定](#绘图约定)

## 工具

十二个 MCP 工具位于 `mcp__drawio__*` 下。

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

## 图表出现的位置

一张图会出现在三个位置：

- 调用过程中与调用结束后，工具行里的**内联卡片**；
- 每轮对话末尾的**可折叠面板**——画过图或交付过图表的每一轮各有一份，这样工具行
  收起后，早先的图仍然可见；
- 右侧栏对已保存 `.drawio` 文件的**预览**：从右侧栏文件页打开时显示图形，而不是 XML。

### 预览控件

每个**本地渲染**的预览（Desktop 渲染或随包 viewer）自带控件：缩放、适应 / 1:1
互切、拖拽平移、多页时显示页面列表，以及一个**下载 .drawio** 图标按钮：它把这份
图表的完整 `.drawio` 源文件保存到本地，不经过 Host、不需要命令行、也不依赖任何
安装。Mermaid 或 CSV 的 `#create=` 链接没有 `.drawio` 源文件，对应按钮下载 `.mmd`
或 `.csv` 源文件（**下载源文件**）。按钮的提示文字与无障碍名称写明下载内容，并带有悬停、按下与
键盘聚焦状态。无法使用 Desktop 时，工具栏里还会多出 **在线编辑**：点击后才加载官方
嵌入式编辑器，编辑结果通过 **下载编辑副本** 保存为新的 `.drawio`，不会自动改写原文件。

这条工具栏居在图的下方中间，**任何缩放比例下都不动**。缩放时不跟着跑：控件在用户
操作的瞬间移位，读起来像是界面在回答一个没人问的问题。

### 浏览器与在线编辑器

**默认不弹浏览器，也不自动加载在线编辑器。** `openBrowser` 默认关闭；卡片和侧栏的
**在网页版中打开** 指向 `https://app.diagrams.net/`，*在桌面版打开* 启动已安装的应用。
有 Desktop 时，预览、导出、转换和桌面版打开优先使用 Desktop。没有 Desktop 时，
**先用随包 viewer/Mermaid/CSV 立即显示本地只读预览**；需要编辑再点 **在线编辑**，
在大型弹窗中按需加载 `embed.diagrams.net` 的官方嵌入编辑器。离线、超时或编辑器
报错时会显示明确、可恢复的提示，本地预览和原文件始终不受影响。`app.diagrams.net/#R`
仅在用户主动点击时于新标签打开，是逃生入口而不是 iframe 或默认首屏。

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
  插件同时保留 0.3 的字符串参数回退，见[实现细节](INTERNALS.zh.md#工作原理)。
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

## 绘图约定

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

## 另见

- [实现细节](INTERNALS.zh.md) —— 预览、在线编辑和轮末面板如何实现
- [安全模型](SECURITY-MODEL.zh.md) —— 图表去向与文件工具能访问什么
- [参与贡献](../CONTRIBUTING.md) —— 开发环境、测试、仓库结构与发版（英文）
