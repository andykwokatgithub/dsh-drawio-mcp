# 实现细节

[English](INTERNALS.md) · **简体中文**

[返回 README](../i18n/README.zh-CN.md)

本指南说明插件如何把 MCP 结果变成本地预览、按需在线编辑与已保存文件预览如何
工作，以及轮末面板为什么会有当前的行为。面向用户的行为见[使用指南](USAGE.zh.md)；
仓库结构、脚本与仓库内补丁见 [`CONTRIBUTING.md`](../CONTRIBUTING.md)（英文）。

**目录** · [工作原理](#工作原理) · [在线编辑（无 Desktop）](#在线编辑无-desktop) ·
[右侧栏的已保存文件](#右侧栏的已保存文件) · [下载 .drawio](#下载-drawio) ·
[只有加载到的轮次才有面板](#只有加载到的轮次才有面板)

## 工作原理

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

## 在线编辑（无 Desktop）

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

## 右侧栏的已保存文件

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

## 下载 .drawio

预览工具栏里那个向下箭头的图标按钮，负责把这份图的源文件带出对话：**下载 .drawio**。
它把完整文档（包含全部页面）按原始 XML 下载为 `.drawio` —— 不经过 Host、不用命令
行、不依赖任何安装。Mermaid 或 CSV 的 `#create=` 链接没有 `.drawio` 源文档，那个按钮
显示为 **下载源文件**，保存的是 `.mmd` 或 `.csv` 源文件。

原来这里的**导出 SVG** 按钮已由它取代。要 SVG / PNG / PDF 等导出成品，用
`export_diagram`：它经 draw.io Desktop 命令行运行真正的渲染器，支持全部导出格式，
字体与图表本体也能一起嵌进去。也可以在右侧栏里用「在桌面版打开」交给 draw.io，
再在那里另存。

## 只有加载到的轮次才有面板

面板只能描述 Client 已加载的轮次，而 UI 打开会话时用的是**分页**视图：
`HISTORY_PAGE_OPTIONS` 要求 `maxMessages: 500` 与
`turnWindow: { minMessages: 50, minTurns: 2 }`，宿主侧的 `paginate` 切在倒数第二个
`turn/start`。所以重新打开一个很长的会话，起点大约是最后两轮。

窗口之外的轮次没有可折叠的事件，也就没有面板；如果最后那几轮什么图都没画，重开的
对话看起来一个面板都没有，尽管更早的图都还在日志里。向上滚动会调用 `loadOlder()`
把更早的一页插到前面并折叠，进入视野的轮次就出现面板。图本身从不丢失：只要会话还在，
它就在 `tool/result` 里。

## 另见

- [使用指南](USAGE.zh.md) —— 工具、环境要求、配置与故障排查
- [安全模型](SECURITY-MODEL.zh.md) —— 数据路径、文件访问与编辑器隔离
- [参与贡献](../CONTRIBUTING.md) —— 仓库结构、脚本、仓库内补丁与发版（英文）
