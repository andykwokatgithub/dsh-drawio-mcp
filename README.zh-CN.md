# DeepSeek Harness 的 draw.io 图表

[English](README.md) · **简体中文**

[![npm 版本](https://img.shields.io/npm/v/dsh-drawio-mcp.svg)](https://www.npmjs.com/package/dsh-drawio-mcp)
[![CI](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/andykwokatgithub/dsh-drawio-mcp/actions/workflows/ci.yml)
[![许可证](https://img.shields.io/npm/l/dsh-drawio-mcp.svg)](LICENSE)
[![Node](https://img.shields.io/node/v/dsh-drawio-mcp.svg)](package.json)
[![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5-blue)](https://github.com/deepseek-ai/deepseek-harness)

把官方 [draw.io MCP 服务器](https://github.com/jgraph/drawio-mcp)（`@drawio/mcp`）
以 stdio MCP 的形式接进 DeepSeek Harness，并把它的产出渲染在对话里：工具行里的
内联卡片、每轮末尾的可折叠面板，以及右侧栏对已保存 `.drawio` 文件的预览。agent
通过 `mcp__drawio__*` 下的十二个工具画图；你不用离开对话就能看图，除非主动点按钮，
不会弹出浏览器标签页。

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
- 每轮对话末尾的**可折叠面板**——画过图的每一轮各有一份，这样工具行收起后，
  早先的图仍然可见；
- 右侧栏对已保存 `.drawio` 文件的**预览**：从右侧栏文件页打开时显示图形，而不是 XML。

每个预览自带控件：缩放、适应 / 1:1 互切、拖拽平移、多页时显示页面列表，以及
一个把图带出对话的**导出 SVG** 图标按钮：它把面板上已经画好的那张图按自然尺寸
序列化下载，不过 Host、不用命令行、不依赖任何安装。按钮的提示文字与无障碍名称写明
导出格式，并带有悬停、按下与键盘聚焦状态。

这条工具栏居在图的下方中间，**任何缩放比例下都不动**。缩放时不跟着跑：控件在用户
操作的瞬间移位，读起来像是界面在回答一个没人问的问题。

**默认不弹浏览器。** `DRAWIO_BROWSER=off` 让服务器不去开标签页；只有卡片上的
*在浏览器中编辑* 和侧栏的 *在浏览器中打开* 会开标签页。*在桌面版打开* 启动的是
已安装的 draw.io 应用。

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
的面板里。点卡片上的 ⤢ 可以整窗查看，点 **在浏览器中编辑** 会交给
`app.diagrams.net`。卡片标题栏还提供 **下载 .drawio**，把卡片上的文档存成可以交给
draw.io Desktop 打开的文件，以及 **在桌面版打开**，直接在已安装的应用里打开这份
文档。想留在工作区里，让 agent 把 XML 写进文件，右侧栏预览会直接渲染它。
本轮末尾面板的那一行也带同样的下载与桌面版动作。

## 环境要求

- **DSH `>=0.2.2-rc.5 <0.3.0 || >=0.2.3-alpha.3 <0.3.0`** —— 声明在
  `engines.dsh` 里，超出范围的宿主会被 Plugin Manager 拒绝。范围同时覆盖已发布
  通道（`latest`）和 0.2.3 的 alpha；之所以写成两段，是因为 SemVer 只允许预发布
  版本匹配「同 major.minor.patch 上带预发布标记」的比较器。客户端半边用到
  `uiConversation`、`locale` 和 `documentPreviews`。
- **Node ≥ 22.19.0** —— 侧栏预览用 `CompressionStream('deflate-raw')` 压缩文档并
  自行拼出链接片段。
- **首次使用时需要网络** —— 内嵌的 viewer、ELK 包、图形索引（一次性约 4.8 MB）
  和图标服务都是按需下载，不打进包。离线时图仍可用自身片段渲染；装了 draw.io
  Desktop 时，viewer 脚本不可达还可以让 Host 用命令行渲染。两者都没有时，自适应、
  `search_shapes` 和图标会降级。
- **draw.io Desktop（可选，建议装）** —— 装了它的命令行后，Mermaid 和 CSV 会在
  服务端先转成 XML，工具返回 `#R` 链接，预览画的就是 draw.io 自己的转换与渲染结果；
  `save_diagram` 可以导出与验证，`export_diagram` 覆盖全部格式，
  `convert_diagram` 处理 Visio / Mermaid / CSV 输入，`arrange_diagram` 使用
  编辑器自己的布局引擎，卡片的 *在桌面版打开* 打开一份副本，viewer 脚本不可达时
  预览改由 Host 渲染。没装时这两个工具仍返回原来的 `#create=` 链接，预览回退为
  在本页渲染 Mermaid，桌面版动作隐藏，文件类工具则报告找不到命令行。

## 配置

改 `cordis.patch.yml` 再重新组合，就是全部配置。

| 设置 | 默认值 | 含义 |
|---|---|---|
| `command` | `!!js process.execPath` | 承载 DSH 的那个 Node。不要写死绝对路径：nvm 一切换就失效。 |
| `cwd` | `!!js ctx.get('drawioRuntimeDir')` | pinned 服务器所在目录，由本插件的 Host 半边用自身 `import.meta.url` 算出。绝不按包名或 profile 布局推导——profile 是按安装名挂载 bundle 的（本地 link、registry 名、scoped 发布各不相同），改名后两者就对不上。子进程的脚本参数相对它解析。 |
| `env.DRAWIO_BROWSER` | on | `off` 时只返回链接，不打开标签页 |
| `env.DRAWIO_BASE_URL` | `https://app.diagrams.net/` | 指向自建实例 |
| `env.DRAWIO_ICON_SERVICE_URL` | `https://icons.diagrams.net/api/icons` | `search_shapes` 用的品牌/概念图标；`off` 关闭 |
| `env.DRAWIO_ELK_URL` | draw.io CDN | 覆盖 ELK 包（http 地址或本地文件路径） |
| `env.DRAWIO_SHAPE_INDEX_URL` | jsdelivr | 覆盖图形索引（首次 `search_shapes` 约 4.8 MB） |
| `env.DRAWIO_CLI` | 自动探测 | Mermaid / CSV 转换以及 `save_diagram` / `export_diagram` 使用的 draw.io 可执行文件路径。默认在常见安装位置和 `PATH` 里找（Windows `draw.io.exe`、macOS `/Applications/draw.io.app/…`、Linux `drawio`）；便携版或非标准安装时显式指定。缺失的 CLI 会在下次调用时重新探测，所以会话中途安装 Desktop 也能用上。 |
| `env.DRAWIO_NORMALIZE` | on | `off` 时 Mermaid 和 CSV 保持原来的 `#create=` 链接 |
| `env.DRAWIO_CLI_TIMEOUT_MS` | `90000` | 转换或导出超时；转换超时后改用原来的 `#create=` 链接，导出则报告超时 |

`toolLoading` 有意保持 `eager`。十二个工具的说明都很长（`open_drawio_xml` 带着整套
XML 规则），改成 `on-demand` 能省 token——但这个插件用得够频繁，每次多一趟
`load_tools` 往返比省下的 token 更贵。

## 故障排查

| 现象 | 原因与处理 |
|---|---|
| 十二个 `mcp__drawio__*` 工具不见了 | MCP 行在启动时组合。安装或升级后重启 DSH。 |
| DSH 日志里出现 `spawn C:\…\node.exe ENOENT` | 行的 `cwd` 指向了不存在的目录。当前版本由 bundle 自身推导；若仍有旧覆盖写死了路径，删掉那行覆盖。 |
| 卡片显示 *非绘图文件* / *Unexpected token inside opening tag* | 图表 XML 非法（最常见是 `style` 里出现未转义的引号）。让 agent 重新输出 XML，或修正该属性。 |
| 侧栏显示 XML 而不是图 | profile 没有侧栏文档预览包。只是 viewer 脚本不可达不会丢预览：装了 Desktop 时 Host 会本地渲染。 |
| `export_diagram` 说 draw.io 未安装 | CLI 依次在 `DRAWIO_CLI`、常见安装位置和 `PATH` 中查找。先用 `draw.io.exe -V` 确认；便携版请设置 `DRAWIO_CLI`。缺失的 CLI 会在下次调用重探，但升级插件本身仍需重启 DSH。 |
| 第一次 `search_shapes` 很慢 | 它要下载约 4.8 MB 的图形索引，之后在进程内缓存。 |
| 新发布的版本从镜像源装不上 | 镜像对新包有同步延迟；把 `npm_config_registry` 指向 `https://registry.npmjs.org`，或稍等。 |

## 实现细节

### 工作原理

每次 `open_drawio_*` 调用都会把图表 deflate 压缩、base64 编码进 URL fragment，然后
把该 URL 返回。图表不会离开本机：fragment 由浏览器端的 draw.io 解码。在此之前，
服务器会修复并规范化 XML——泄漏的 tool-call 标签、未转义字符、边关系、缺失的边
几何、过小的容器。

客户端半边（`client.js`）贡献两个扩展点：

- 三条按工具名 keyed 的 `tool.call.toolview` —— 内联卡片；
- 一个**按轮次作用域的 conversation definition**（`drawioTurn`），把该轮的
  `tool/call` 和 `tool/result` 事件折叠成 `{ diagrams }` 并用 `buildLocationData`
  发布，同时注册一条 `conversation.chat.turnTail` 读取 `turn.data.get('drawioTurn')`。

从会话日志而不是客户端内存推导面板，是它「按轮次」且不会跨会话串台的原因。可见
文本统一走 Client 的 locale 服务，命名空间为 `drawio`。

registration 走 `ctx.inject(['uiConversation'], …)` 而不是在 `apply` 里
`ctx.get()`：conversation 服务不保证在本模块 apply 时已存在，而一次静默失败的
注册会让每一轮都失去面板。

### 右侧栏的已保存文件

右侧栏打开的任何文件都由 `text` 文档标签页渲染，它会问 `documentPreviews` 哪个实现
认领该后缀。这里用到该包的两个公开扩展点：

- `documentPreviews.register`，`extensions: ['drawio', 'drawio.xml']`、
  `priority: 'extension'`、`loading: 'bytes-complete'` —— 认领后缀，文件以字节形式
  读一次交给正文；
- 在 keyed 的 `sidebar.right.tab.document` 上以同一 id 注册 `slots.register` ——
  负责绘制的正文。

正文不内嵌 iframe，而是在本页里渲染：viewer 脚本只加载一次，文档先在离屏舞台里
画成 SVG，只保留结果，放在组件自己定尺的表面上。缩放与平移因此由我们控制——`−`、
**适应 / 1:1**（适应是四角框，1:1 是数字）、`+`、拖拽平移、滚轮缩放——表面尺寸恰好是「文档 × 倍率」，图形的
每个角都对应一个滚动位置。那颗按钮在「整图适应」与「真实像素」之间互切：viewer 是
在自己的舞台上绘制 SVG 的，所以 1:1 取的是那个舞台倍率的倒数，而不是倍率 1。文件
不需要经 Host 往返。多页 `<mxfile>` 会保留每一页与页名，并在缩放控件旁显示
`‹ 1/3 ›`：点页数本身会展开页名列表，当前页高亮。存在 `<diagram>` 里以压缩形式
保存的页，也按分享链接片段的同一套方式解压。viewer 脚本加载不到时，改由 Host 用
已安装的 Desktop 命令行渲染，预览保住自己的表面与控件；连 Host 也不可用时，才回退
为用压缩片段内嵌 `viewer.diagrams.net`。

Mermaid 生成的图走的是另一种链接——`#create={"type":"mermaid",…}`，里面是源码而
不是文档，所以交给 Mermaid 自己渲染（`mermaid@11`，来自 jsDelivr，第一次出现时
加载一次），并与文档预览共用同一套表面、缩放控件与页列表。draw.io 自己的导入器
从 viewer 脚本里拿不到（没有暴露解析器），两边输出的差别只在样式。`create=` 的
**CSV** 链接仍然内嵌 viewer：表格导入是 draw.io 独有的能力，预览不会停在一个永远
等不到的文档上。

一条 keyed 的 `sidebar.right.tab.document.action` 在工具栏刷新按钮之前放两个控件：
**在浏览器中打开**——同样的片段，指向 `app.diagrams.net`，与卡片上 *在浏览器中编辑*
同一个目的地；以及 **在桌面版打开**——把文件自己的 `dsh-resource://` 地址交给 Host，
在真实文件上启动 draw.io Desktop。在桌面版里保存后，侧栏会因为文件变化自动刷新。

Host 半边注册了四条仅限 owner 的 `/drawio` 路由：`status`、`render`、`open` 和
`open-file`。卡片提交的是图表 XML，从不提交路径；`render` 与 `open` 只写插件缓存
下的生成文件。`open-file` 是唯一接触用户文件的路由：它按该 Session 的 workspace
根解析地址，拒绝根外路径，并先解析符号链接。

那个 action 是控件而不是标签：与同一行图标按钮相同的 28px 高度、圆角与悬停背景，
所以它是真正可点的目标，而强调色让它在整行中性按钮中成为唯一的主操作。旁边的
viewer 选择器写的是**模式**（"图表" / "Diagram"），所以"draw.io"不会在一行里出现
两次；展开的菜单读作"图表"和"纯文本"，是两个模式，而不是一个产品加一个格式。

viewer 自带的浮动工具栏（缩放、自适应、打印）在面板里可用。它的快照按钮写剪贴板
在这里无法工作：frame 带 `allow="clipboard-write"`，这消除了 *permissions policy*
的拒绝，但浏览器对跨源文档仍然回答 *Write permission denied*——嵌入方可以委派策略，
却永远无法授予权限本身。导出请走 viewer 的打印对话框（另存为 PDF），或走
**在浏览器中打开** / **在桌面版打开**，那里由编辑器官而不是 frame 完成导出。

认领的是后缀而不是文件类型：viewer 菜单里仍然列出纯文本实现，所以 XML 源码一键可
达，而一个只是名字叫 `*.drawio` 的无关文件会明确说明这一点——并给出同样的退路——
而不是画出一片空白。

### 把屏幕上的图导出去

预览角落那个图标按钮，负责把图带出对话：**导出 SVG**。它把面板上已经画好的那份 SVG
克隆下来、还原成自然尺寸后下载 —— 不过 Host、不用命令行、不依赖任何安装。

只留这一个格式是有意的。浏览器写不了 PDF，只能打印 PDF；所以一个写着「导出 PDF」的
按钮，要么弹出打印对话框，要么在背后绕一趟 Host 去调 draw.io 命令行 —— 两样都不配
挂在一个叫「导出」的控件上。真要 PDF，用 `export_diagram`：它跑真正的渲染器，把字体
和图表本体一起嵌进去。

导出的 SVG 字体是**引用**的，适合自己看，不适合发给别人；要能直接发出去的成品，仍走
`export_diagram`。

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
| `index.js` | Host 半边：为 MCP 行的 `cwd` 发布 `drawioRuntimeDir` |
| `client.js` | 内联卡片、轮末面板、`drawioTurn` 定义、侧栏 `.drawio` 预览、词典 |
| `runtime/` | pinned 的 `@drawio/mcp@1.13.1`；该行以 `node` 启动它的 stdio 入口。打进 npm 包，在仓库里被 git 忽略。 |
| `locale/{en,zh}.json` | Plugin Manager 的标题与描述 |
| `docs/` | 插件详情页文档与配图，每种语言一份 |
| `icon.svg` | 手绘图标 |
| `scripts/` | 开发工具，见下 |
| `LICENSE`、`THIRD-PARTY-NOTICES.md` | 本包的 MIT 许可证，以及 draw.io 的 Apache-2.0 全文 |
| `CHANGELOG.md` | 每个版本的发布说明 |
| `README.md`、`README.zh-CN.md` | 本文档的英文版与简体中文版 |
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

只有 `prepare-runtime.mjs`、`repatch.mjs` 和 `validate.mjs` 会随包发布，其余是仓库里
的开发工具。

| 脚本 | 用途 |
|---|---|
| `render.mjs` | 通过无头 Edge 把 `.drawio` 文件**或** draw.io 链接渲染成 PNG |
| `theme.mjs` | 用调色板（`dark`、`mono`）重绘 `.drawio` 文件而不动几何 |
| `repatch.mjs` | `npm install` 之后重新施加仓库内的改动；幂等 |
| `prepare-runtime.mjs` | 在 `runtime/` 里 `npm ci` + `repatch.mjs`；`prepack` 入口 |
| `validate.mjs` | 校验清单、locale、patch YAML（含 `!!js`）与图标 |
| `probe.mjs` | 不启动 DSH，直接握手 stdio 服务器并列出工具 |
| `inspect-url.mjs` | 解码分享出去的 draw.io 链接并打印其标签 |
| `session-timeline.cjs` | 打印某个已存会话的工具时间线（用于排查"为什么没发生"） |
| `read-session.cjs` | 把已存会话日志解压成文本 |

### 仓库内的补丁

`runtime/node_modules/@drawio/mcp/src/index.js` 里带了三处
`DSHPATCH(drawio-mcp-dsh)` 改动：

1. 每个 `open_drawio_*` 结果结尾的文字。上游让模型把 URL 交给用户，而对话卡片
   本来就提供了这个链接；补丁改为不让它重复。
2. `DRAWIO_BROWSER=off` 时同一段说明。
3. 生成链接之前，Mermaid 或 CSV 源码会交给 draw.io 桌面版命令行转成 XML
   （`runtime/normalize-via-cli.mjs`，放在 `node_modules` 之外，安装不会覆盖），
   于是工具返回 `#R` 而不是 `#create={...}`。`#create=` 是"让 draw.io 在浏览器里
   现转的配方"而不是图：预览要显示它，就得自带一个 Mermaid 渲染器，版本还会和编辑器
   漂移。转换之后编辑器打开的是真正的文档，预览画的也是同一个东西。

任何安装都会覆盖这三处——`npm run prepare-runtime` 会重新施加，`scripts/repatch.mjs`
在施加失败时以非零退出，避免留下未打补丁的服务器。每处补丁靠自己的哨兵字符串识别，
所以文件里已有旧补丁时，新补丁仍会补上。改完重启 DSH 让子进程重载。

## 已知限制

- `open_drawio_*` 只返回链接，从不写文件。会写盘的是四个工具：`save_diagram`
  写 `.drawio`（`create` 默认拒绝覆盖，`replace` 先备份再改并返回 cell 级 diff，
  `png` / `verify` 经命令行渲染），`export_diagram` 把已保存文件导成 svg / png /
  pdf / html / xml / jpg / json，`convert_diagram` 把 draw.io 能打开的文件转成
  `.drawio`，`arrange_diagram` 整理已保存文档的某一页。后三个需要 draw.io
  Desktop；覆盖已有目标时都会先备份。
- 打开的图永远是新的未命名图，无法修改保存在云端的文件。
- 页面工具只接受以 `.drawio` 或 `.xml` 结尾的本地路径。
- 预览自带的按钮只导出 SVG：浏览器写不了 PDF；在那种位置放 PDF，要么变成打印
  对话框，要么在「导出」背后藏一趟 Host 往返。要 PDF 或 PNG 成品，用
  `export_diagram`（draw.io 命令行），或 `scripts/render.mjs`（无头 Edge，
  不需要命令行）。
- 预览是只读的。渲染通常由 draw.io 的 viewer 脚本在本页内完成
  （`viewer.diagrams.net/js/viewer-static.min.js`）。脚本加载不到且装了 draw.io
  Desktop 时，Host 改用命令行渲染；两者都没有时，回退为内嵌 viewer（同样依赖那个
  站点）或显示失败行。没有侧栏文档预览包的 profile 只是不认领后缀，文件按文本显示。
- 预览只认 XML。Mermaid 和 CSV 要么由 draw.io 桌面版命令行转成 XML（优先），要么
  在没有命令行时退回"在本页用 Mermaid 渲染 `#create=` 内容"——那是第二套渲染器，
  排版和主题与编辑器并不完全一致。要求 Mermaid 预览和编辑器严格一致时，请安装
   draw.io Desktop 或设置 `DRAWIO_CLI`。

## 参与贡献

欢迎在 [github.com/andykwokatgithub/dsh-drawio-mcp](https://github.com/andykwokatgithub/dsh-drawio-mcp)
提 issue 和 PR。

```bash
git clone https://github.com/andykwokatgithub/dsh-drawio-mcp
cd dsh-drawio-mcp
npm run prepare-runtime   # 把 vendored 服务器装进 runtime/
npm test                  # 语法 + 清单、locale、patch、图标校验
```

`npm test` 就是 CI 跑的那套检查。改 `cordis.patch.yml` 时必须保证 MCP 行里没有绝对
路径——CI 会 grep；改 `client.js` 应该在活的 DSH 里试，因为客户端半边只存在于 Web
UI 之中。

开发环境搭建、CI 强制的规则和 PR 约定见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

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

- **图表内容从不离开本机。** 文档走在 URL fragment（`#R…`）里，由浏览器本地解码；
  服务器不会把它发往任何地方。只有 viewer/编辑器站点和 CDN 资源会被访问。
- **文件工具会读写 agent 指定的文件。** `list_pages`、`get_page`、`set_page`、
  `save_diagram`、`export_diagram`、`convert_diagram` 和 `arrange_diagram` 接受
  `.drawio` / `.xml` 路径（`convert_diagram` 还会读 `.vsdx`、`.mmd`、`.csv`）；
  `runtime/…/pages.js` 校验页面文件后缀。它们继承 DSH 的文件策略：`read-only` 下
  不能写，宽松预设下能改写进程可触及的任何匹配文件。把图表路径当作 agent 提出的
  其他写操作一样对待。
- **CLI 在本机运行。** 四个写文件工具会用私有的 Electron profile 启动已安装的
  draw.io Desktop 命令行，处理 agent 指定的路径和临时副本。文档引用的远程图片或
  素材库可能被下载，和在 draw.io 里打开一样；文档本身不会上传。*在桌面版打开*
  改用用户自己的 profile 启动应用，这样已打开的窗口会收到文件。
- **桌面动作限定在 Host 侧。** `/drawio/status`、`/drawio/render`、`/drawio/open`
  和 `/drawio/open-file` 都是仅限 owner 的 Host 路由。卡片只提交图表 XML，从不提交
  路径；渲染只写入插件自己缓存目录下的生成文件。侧栏提交 `dsh-resource://file/
  session/…` 地址，Host 按该 Session 的 workspace 根解析，拒绝根外路径，并先解析
  符号链接。
- **写入是原子且结构化的。** `set_page` 拒绝完整 `<mxfile>`，拒绝包含 `<diagram>`
  的内容，并通过临时文件加 rename 写入，所以失败的编辑不会截断原文件。
  `save_diagram`、`convert_diagram` 和 `arrange_diagram` 覆盖已有目标时先备份。
- **不会隐式打开浏览器。** 出厂默认 `DRAWIO_BROWSER=off`；只有卡片和侧栏自己的
  按钮会打开编辑器或桌面应用。

漏洞请私下报告——见 [`SECURITY.md`](SECURITY.md)，不要为它开公开 issue。

## 许可证

MIT —— 见 [`LICENSE`](LICENSE)。它启动的 draw.io MCP 服务器是 Apache-2.0；见
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。
