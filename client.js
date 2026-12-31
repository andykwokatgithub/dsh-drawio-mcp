window.__ModuleLoader__.load({
  id: 'dsh-drawio-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // The draw.io tools answer with "Draw.io Editor URL:\n<url>" plus a note.
    // Reading the labelled line keeps a configured self-hosted base URL
    // working without trying to enumerate every draw.io hostname in a regex.
    const EDITOR_URL = /Draw\.io Editor URL:\s*(https?:\/\/[^\s<>"'`]+)/
    const TOOL_KEYS = [
      'mcp__drawio__open_drawio_xml',
      'mcp__drawio__open_drawio_mermaid',
      'mcp__drawio__open_drawio_csv',
    ]
    const DRAWIO_TOOLS = new Set(TOOL_KEYS)
    // Tools that write a `.drawio` document instead of returning an editor URL.
    // Their results still name the file they wrote, so the turn projection can
    // publish it for the turn-tail panel even when the agent never called
    // `open_drawio_*`.
    const DRAWIO_FILE_TOOLS = new Set([
      'mcp__drawio__save_diagram',
      'mcp__drawio__convert_diagram',
      'mcp__drawio__arrange_diagram',
      'mcp__drawio__set_page',
    ])
    const DRAWIO_TURN = 'drawioTurn'
    const LOCALE_NS = 'drawio'
    // The right Sidebar's document viewer picks an implementation by suffix;
    // this id is both its metadata name and the key of its body component, so
    // it is kept in step with the package name. A sidebar tab that was open
    // under the old id is simply reopened once after the rename.
    const DRAWIO_PREVIEW = 'dsh-drawio-mcp/diagram'
    const VIEWER_ORIGIN = 'https://viewer.diagrams.net/'
    const EDITOR_ORIGIN = 'https://app.diagrams.net/'
    // The official editor that is explicitly designed to be framed by a host
    // application. app.diagrams.net refuses framing, so it is never used here.
    const EMBED_ORIGIN = 'https://embed.diagrams.net'
    const EMBED_URL = EMBED_ORIGIN + '/?embed=1&proto=json&spin=1&libraries=1&noSaveBtn=1&saveAndExit=0&noExitBtn=1&suppressNewWindows=1'
    // A cold embed load fetches the whole online editor. Measured on one
    // network it took ~17s, while a warm load took ~1.8s: keep the preview
    // visible, explain the wait, and only fail after a generous handshake budget.
    const EMBED_SLOW_AFTER_MS = 8000
    const EMBED_READY_TIMEOUT_MS = 45000
    const EMBED_EXPORT_TIMEOUT_MS = 10000
    const HOST_STATUS = '/drawio/status'
    const HOST_RENDER = '/drawio/render'
    const HOST_OPEN = '/drawio/open'
    const HOST_OPEN_FILE = '/drawio/open-file'

    // Set once the Client's workspace-files remote exists; see `apply`.
    // Components that read a saved diagram subscribe, so a panel mounted just
    // before the remote arrives retries instead of settling on "failed".
    const workspaceFileReaders = new Set()
    const workspaceReaderListeners = new Set()

    function setWorkspaceFileReader(reader) {
      workspaceFileReaders.add(reader)
      for (const listener of workspaceReaderListeners) {
        try {
          listener()
        } catch {
          // One listener's failure must not starve the others.
        }
      }
      return () => {
        if (!workspaceFileReaders.delete(reader)) return
        for (const listener of workspaceReaderListeners) {
          try {
            listener()
          } catch {
            // One listener's failure must not starve the others.
          }
        }
      }
    }

    function subscribeWorkspaceReader(listener) {
      workspaceReaderListeners.add(listener)
      return () => workspaceReaderListeners.delete(listener)
    }

    function workspaceReaderReady() {
      return workspaceFileReaders.size > 0
    }

    function readWorkspaceDiagram(sessionId, location, signal) {
      const reader = workspaceFileReaders.values().next().value
      if (reader === undefined) return Promise.resolve(null)
      // DSH 0.4 takes a WorkspaceLocation object; a bare path string from an
      // older caller is normalized once here, at the shared boundary.
      const target = typeof location === 'string' ? { path: location } : location
      return reader(sessionId, target, signal)
    }

    /**
     * Read a file through workspace-files on either side of the DSH 0.4 API
     * change. 0.3 takes `(sessionId, path, options, signal)`; 0.4 takes
     * `(sessionId, { path, hostId? }, options, signal)` and insists on an
     * absolute path. Try the newer shape first and retry the legacy shape only
     * when the newer one did not return data, so both installed hosts work.
     */
    async function readWorkspaceBytesCompat(files, sessionId, location, options, signal) {
      const legacyPath = typeof location === 'string'
        ? location
        : location !== null && typeof location === 'object' && typeof location.path === 'string'
          ? location.path
          : null
      // DSH 0.4 requires a WorkspaceLocation object even when the caller only
      // holds a path string (a saved diagram's path, for example).
      const currentLocation = typeof location === 'string' ? { path: location } : location
      let first
      let firstError
      try {
        first = await files.readBytes(sessionId, currentLocation, options, signal)
        if (first !== null && first !== undefined && first.ok === true) return first
      } catch (error) {
        firstError = error
      }
      if (legacyPath !== null) {
        try {
          const legacy = await files.readBytes(sessionId, legacyPath, options, signal)
          if (legacy !== null && legacy !== undefined && legacy.ok === true) return legacy
        } catch {
          // Preserve the first (current-contract) failure below.
        }
      }
      if (firstError !== undefined) throw firstError
      return first
    }

    // Visible text goes through the Client locale service; these strings are the
    // registered dictionaries and, for a profile without that service, the
    // fallback the components read directly.
    const DICTIONARY = {
      zh: {
        card: {
          title: 'draw.io 图表',
          subtitle: '对话内生成 · 点开展开预览',
          more: '更多操作',
          edit: '在网页版中打开',
          download: '下载 .drawio',
          downloadSource: '下载源文件',
          openDesktop: '在桌面版打开',
          opening: '正在打开…',
          opened: '已打开',
          openFailed: '打开失败',
          expand: '展开预览',
          collapse: '收起预览',
          modal: '以窗口查看',
          close: '关闭',
          pending: '正在生成图表…',
          readingFile: '正在读取图表文件…',
          fileFailed: '无法读取这个图表文件',
          failed: '这张图没有生成成功',
          fallback: '本地预览不可用，正在尝试网页查看器。',
          webPreview: '网页版预览',
          localPreview: '本地预览',
          csvPreview: '本地 CSV 预览（简化）',
          noUrl: '结果里没有图表链接。',
          multiple: '{index}/{total}',
          zoomIn: '放大',
          zoomOut: '缩小',
          fit: '适应',
          prevPage: '上一页',
          nextPage: '下一页',
          pages: '页面',
          pageOf: '第 {index} 页，共 {total} 页',
          canvas: '图表画布',
          rendering: '正在加载图表预览…',
          renderFailed: '无法显示这张图表。',
          retry: '重试',
        },
        preview: {
          // The selector beside it lists modes, so this names the mode and the
          // action beside it names the destination; "draw.io" appears once.
          title: '图表',
          frame: 'draw.io 图表预览',
          loading: '正在解析图表…',
          failed: '这个文件里没有可显示的 draw.io 图表。',
          fallback: '本地预览不可用，正在尝试网页查看器。',
          webPreview: '网页版预览',
          localPreview: '本地预览',
          csvPreview: '本地 CSV 预览（简化）',
          hint: '右上角的「打开方式」可以切换成纯文本。',
          edit: '在网页版中打开',
          openDesktop: '在桌面版打开',
          download: '下载 .drawio',
          downloadSource: '下载源文件',
          // The menu's heading: it names the question the rows answer, so the
          // two destinations read as one choice instead of two unrelated actions.
          openTo: '打开方式',
          opening: '正在打开…',
          opened: '已打开',
          openFailed: '打开失败',
          zoomIn: '放大',
          zoomOut: '缩小',
          fit: '适应',
          prevPage: '上一页',
          nextPage: '下一页',
          pages: '页面',
          pageOf: '第 {index} 页，共 {total} 页',
          canvas: '图表画布',
          retry: '重试',
        },
        editor: {
          onlineEdit: '在线编辑',
          onlineEditHint: '用官方在线编辑器编辑，完成后下载副本',
          heading: '在线编辑 · {title}',
          provider: '由 embed.diagrams.net 提供',
          frame: 'draw.io 在线编辑器',
          loading: '正在加载在线编辑器…首次加载可能需要十几秒。',
          loadingHint: '本地预览仍保留在后台；加载完成前不会丢失。',
          slow: '在线编辑器仍在加载，网络可能较慢。你可以继续等待，或关闭窗口使用本地预览。',
          ready: '已就绪。修改后请下载编辑副本，不会自动改写原文件。',
          dirty: '有尚未下载的修改；关闭前请先下载副本。',
          exporting: '正在准备编辑后的 .drawio 副本…',
          exported: '已下载编辑副本；原文件没有被改写。',
          exportFailed: '未能取得编辑后的内容，请重试。编辑仍保留在编辑器中。',
          descriptorNote: 'Mermaid / CSV 编辑结果将保存为 .drawio（XML）。',
          download: '下载编辑副本',
          downloadAgain: '再次下载副本',
          openTab: '在网页版新标签打开',
          continueLocal: '返回本地预览',
          retry: '重试',
          offlineTitle: '当前离线，无法加载在线编辑器',
          offlineBody: '恢复网络后可以重试。本地预览和原文件均不受影响。',
          timeoutTitle: '在线编辑器未能及时就绪',
          timeoutBody: '可能是网络不可用、访问受限或首次加载超时。本地预览和原文件均未受影响。',
          editorFailedTitle: '在线编辑器无法打开这张图',
          editorFailedBody: '编辑器的响应异常，已停止本次加载。本地预览和原文件均未受影响。',
          discardTitle: '放弃未下载的修改？',
          discardBody: '关闭在线编辑器会丢失尚未下载的修改。原文件没有被修改。',
          keepEditing: '继续编辑',
          discard: '放弃并关闭',
          serviceNote: '在线编辑由 diagrams.net 提供，需要网络。',
        },
      },
      en: {
        card: {
          title: 'draw.io diagram',
          subtitle: 'Drawn in this conversation · expand to preview',
          more: 'More actions',
          edit: 'Open in web app',
          download: 'Download .drawio',
          downloadSource: 'Download source',
          openDesktop: 'Open in desktop',
          opening: 'Opening…',
          opened: 'Opened',
          openFailed: 'Could not open',
          expand: 'Expand preview',
          collapse: 'Collapse preview',
          modal: 'View in window',
          close: 'Close',
          pending: 'Drawing the diagram…',
          readingFile: 'Reading the diagram file…',
          fileFailed: 'Could not read this diagram file',
          failed: 'The diagram was not created',
          fallback: 'Local preview unavailable; trying the web viewer.',
          webPreview: 'Web preview',
          localPreview: 'Preview locally',
          csvPreview: 'Local CSV preview (simplified)',
          noUrl: 'No diagram link in the result.',
          multiple: '{index}/{total}',
          zoomIn: 'Zoom in',
          zoomOut: 'Zoom out',
          fit: 'Fit',
          prevPage: 'Previous page',
          nextPage: 'Next page',
          pages: 'Pages',
          pageOf: 'Page {index} of {total}',
          canvas: 'Diagram canvas',
          rendering: 'Loading the diagram preview…',
          renderFailed: 'This diagram could not be displayed.',
          retry: 'Retry',
        },
        preview: {
          title: 'Diagram',
          frame: 'draw.io diagram preview',
          loading: 'Reading the diagram…',
          failed: 'This file holds no draw.io diagram to show.',
          fallback: 'Local preview unavailable; trying the web viewer.',
          webPreview: 'Web preview',
          localPreview: 'Preview locally',
          csvPreview: 'Local CSV preview (simplified)',
          hint: 'Use “Open with” in the toolbar to read it as text.',
          edit: 'Open in web app',
          openDesktop: 'Open in desktop',
          download: 'Download .drawio',
          downloadSource: 'Download source',
          openTo: 'Open with',
          opening: 'Opening…',
          opened: 'Opened',
          openFailed: 'Could not open',
          zoomIn: 'Zoom in',
          zoomOut: 'Zoom out',
          fit: 'Fit',
          prevPage: 'Previous page',
          nextPage: 'Next page',
          pages: 'Pages',
          pageOf: 'Page {index} of {total}',
          canvas: 'Diagram canvas',
          retry: 'Retry',
        },
        editor: {
          onlineEdit: 'Edit online',
          onlineEditHint: 'Edit with the official online editor, then download a copy',
          heading: 'Edit online · {title}',
          provider: 'Powered by embed.diagrams.net',
          frame: 'draw.io online editor',
          loading: 'Loading the online editor… the first load can take several seconds.',
          loadingHint: 'Your local preview stays available in the background until the editor is ready.',
          slow: 'The online editor is still loading; the network may be slow. Keep waiting, or close this window to use the local preview.',
          ready: 'Ready. Download an edited copy when finished; existing files are never overwritten here.',
          dirty: 'You have changes that have not been downloaded yet. Download a copy before closing.',
          exporting: 'Preparing the edited .drawio copy…',
          exported: 'Edited copy downloaded. The original file was not modified.',
          exportFailed: 'Could not retrieve the edited content. Please retry; your edits remain in the editor.',
          descriptorNote: 'Edited Mermaid / CSV content is saved as .drawio (XML).',
          download: 'Download edited copy',
          downloadAgain: 'Download again',
          openTab: 'Open web app in new tab',
          continueLocal: 'Back to local preview',
          retry: 'Retry',
          offlineTitle: 'You are offline — the online editor cannot load',
          offlineBody: 'Retry when the network returns. Your local preview and original file are unaffected.',
          timeoutTitle: 'The online editor did not become ready in time',
          timeoutBody: 'The network may be unavailable or restricted, or this first load may have timed out. Your local preview and original file are untouched.',
          editorFailedTitle: 'The online editor could not open this diagram',
          editorFailedBody: 'The editor returned an invalid response, so this load was stopped. Your local preview and original file are untouched.',
          discardTitle: 'Discard edits that were not downloaded?',
          discardBody: 'Closing the online editor will lose changes that have not been downloaded. The original file was not modified.',
          keepEditing: 'Keep editing',
          discard: 'Discard and close',
          serviceNote: 'Online editing is provided by diagrams.net and requires a network connection.',
        },
      },
    }
    // When the Client has no locale service (a profile without the locale
    // package), the browser's own preference is the only signal left. English is
    // the neutral default; a Chinese browser gets Chinese.
    const prefersChinese =
      typeof navigator !== 'undefined' &&
      (Array.isArray(navigator.languages) ? navigator.languages : [navigator.language]).some(
        language => typeof language === 'string' && language.toLowerCase().startsWith('zh'),
      )
    const FALLBACK_LANGUAGE = prefersChinese ? DICTIONARY.zh : DICTIONARY.en
    const FALLBACK = FALLBACK_LANGUAGE.card
    const FALLBACK_PREVIEW = FALLBACK_LANGUAGE.preview
    const FALLBACK_EDITOR = FALLBACK_LANGUAGE.editor

    /** One localized string, or the dictionary's own text when nothing answers. */
    function stringOf(t, key, fallback) {
      if (typeof t === 'function') {
        try {
          const value = t(key)
          if (typeof value === 'string' && value.length > 0 && value !== key) return value
        } catch {
          // A missing namespace or an unready locale service is a fallback, not a failure.
        }
      }
      return fallback
    }

    /** Strings for the on-demand official embed editor, shared by card and document surfaces. */
    function editorLabels(t) {
      const fill = (key, params) => {
        let text = stringOf(t, 'editor.' + key, FALLBACK_EDITOR[key])
        if (params !== undefined) {
          for (const name of Object.keys(params)) text = text.split('{' + name + '}').join(String(params[name]))
        }
        return text
      }
      return {
        onlineEdit: () => fill('onlineEdit'),
        onlineEditHint: () => fill('onlineEditHint'),
        editorHeading: title => fill('heading', { title }),
        editorProvider: () => fill('provider'),
        editorFrame: () => fill('frame'),
        editorLoading: () => fill('loading'),
        editorLoadingHint: () => fill('loadingHint'),
        editorSlow: () => fill('slow'),
        editorReady: () => fill('ready'),
        editorDirty: () => fill('dirty'),
        editorExporting: () => fill('exporting'),
        editorExported: () => fill('exported'),
        editorExportFailed: () => fill('exportFailed'),
        editorDescriptorNote: () => fill('descriptorNote'),
        editorDownload: () => fill('download'),
        editorDownloadAgain: () => fill('downloadAgain'),
        editorOpenTab: () => fill('openTab'),
        editorContinueLocal: () => fill('continueLocal'),
        editorOfflineTitle: () => fill('offlineTitle'),
        editorOfflineBody: () => fill('offlineBody'),
        editorTimeoutTitle: () => fill('timeoutTitle'),
        editorTimeoutBody: () => fill('timeoutBody'),
        editorFailedTitle: () => fill('editorFailedTitle'),
        editorFailedBody: () => fill('editorFailedBody'),
        editorDiscardTitle: () => fill('discardTitle'),
        editorDiscardBody: () => fill('discardBody'),
        editorKeepEditing: () => fill('keepEditing'),
        editorDiscard: () => fill('discard'),
        editorServiceNote: () => fill('serviceNote'),
      }
    }

    /** Resolve the card's strings, falling back when no locale service is present. */
    function labelsFor(t) {
      const fill = (key, params) => {
        let text = stringOf(t, 'card.' + key, FALLBACK[key])
        if (params !== undefined) {
          for (const name of Object.keys(params)) text = text.split('{' + name + '}').join(String(params[name]))
        }
        return text
      }
      return {
        ...editorLabels(t),
        title: () => fill('title'),
        subtitle: () => fill('subtitle'),
        more: () => fill('more'),
        edit: () => fill('edit'),
        download: () => fill('download'),
        downloadSource: () => fill('downloadSource'),
        openDesktop: () => fill('openDesktop'),
        opening: () => fill('opening'),
        opened: () => fill('opened'),
        openFailed: () => fill('openFailed'),
        expand: () => fill('expand'),
        collapse: () => fill('collapse'),
        modal: () => fill('modal'),
        close: () => fill('close'),
        pending: () => fill('pending'),
        readingFile: () => fill('readingFile'),
        fileFailed: () => fill('fileFailed'),
        failed: () => fill('failed'),
        fallback: () => fill('fallback'),
        webPreview: () => fill('webPreview'),
        localPreview: () => fill('localPreview'),
        csvPreview: () => fill('csvPreview'),
        noUrl: () => fill('noUrl'),
        index: (index, total) => fill('multiple', { index: index + 1, total }),
        // Language-neutral: the size of the drawing on screen, one pixel per
        // document pixel, which every draw.io user reads as 1:1.
        actualSize: () => '1:1',
        zoomIn: () => fill('zoomIn'),
        zoomOut: () => fill('zoomOut'),
        fit: () => fill('fit'),
        prevPage: () => fill('prevPage'),
        nextPage: () => fill('nextPage'),
        pages: () => fill('pages'),
        pageOf: (index, total) => fill('pageOf', { index, total }),
        canvas: () => fill('canvas'),
        rendering: () => fill('rendering'),
        renderFailed: () => fill('renderFailed'),
        retry: () => fill('retry'),
      }
    }

    /** Resolve the document preview's strings, falling back the same way. */
    function previewLabels(t) {
      const fill = key => stringOf(t, 'preview.' + key, FALLBACK_PREVIEW[key])
      return {
        ...editorLabels(t),
        frame: () => fill('frame'),
        loading: () => fill('loading'),
        failed: () => fill('failed'),
        fallback: () => fill('fallback'),
        webPreview: () => fill('webPreview'),
        localPreview: () => fill('localPreview'),
        csvPreview: () => fill('csvPreview'),
        hint: () => fill('hint'),
        edit: () => fill('edit'),
        openDesktop: () => fill('openDesktop'),
        download: () => fill('download'),
        downloadSource: () => fill('downloadSource'),
        openTo: () => fill('openTo'),
        opening: () => fill('opening'),
        opened: () => fill('opened'),
        openFailed: () => fill('openFailed'),
        actualSize: () => '1:1',
        zoomIn: () => fill('zoomIn'),
        zoomOut: () => fill('zoomOut'),
        fit: () => fill('fit'),
        prevPage: () => fill('prevPage'),
        nextPage: () => fill('nextPage'),
        pages: () => fill('pages'),
        pageOf: (index, total) => fill('pageOf', { index, total }),
        canvas: () => fill('canvas'),
        retry: () => fill('retry'),
      }
    }

    /** Bind this plugin's dictionary once, when the Client has that service. */
    function bindDictionary(locale) {
      if (locale === undefined || locale === null || typeof locale.bind !== 'function') return undefined
      try {
        const t = locale.bind(LOCALE_NS)
        return typeof t === 'function' ? t : undefined
      } catch {
        return undefined
      }
    }

    function textOf(block) {
      const content = block && block.content
      if (!Array.isArray(content)) return ''
      let out = ''
      for (const item of content) {
        if (item && item.type === 'text' && typeof item.text === 'string') out += item.text + '\n'
      }
      return out
    }

    // Turn data reaches a slot owner as a Map on current Harness versions and
    // could arrive as a plain object elsewhere; read both without throwing.
    function turnDataOf(turn, key) {
      const data = turn && turn.data
      if (data === undefined || data === null) return undefined
      if (typeof data.get === 'function') return data.get(key)
      return data[key]
    }

    function editorUrlOf(text) {
      const match = EDITOR_URL.exec(text)
      return match ? match[1].replace(/[),.;:]+$/, '') : null
    }

    function normalizedEditorBase(baseUrl) {
      const text = typeof baseUrl === 'string' ? baseUrl.trim() : ''
      const base = text === '' ? EDITOR_ORIGIN : text
      return base.endsWith('/') ? base : base + '/'
    }

    /**
     * Whether the on-demand third-party editor may be offered: only without a
     * usable Desktop CLI, only with the official default editor base, and only
     * for links that actually point at app.diagrams.net. A self-hosted base is
     * never silently handed to the public embed.diagrams.net site.
     */
    function canOfferOnlineEditor(desktop, editorUrl) {
      return desktop !== null && desktop !== undefined &&
        desktop.available === false &&
        normalizedEditorBase(desktop.baseUrl) === EDITOR_ORIGIN &&
        typeof editorUrl === 'string' && /^https?:\/\/app\.diagrams\.net\//i.test(editorUrl)
    }

    // app.diagrams.net refuses framing (`frame-ancestors` limits it to Teams and
    // SharePoint), but viewer.diagrams.net serves the same document without that
    // restriction and is the read-only viewer the lightbox is meant for.
    function viewerUrlOf(editorUrl) {
      try {
        const source = new URL(editorUrl)
        const viewer = new URL(VIEWER_ORIGIN)
        viewer.hash = source.hash
        viewer.searchParams.set('lightbox', '1')
        viewer.searchParams.set('nav', '1')
        // The viewer fits to the container's offsetWidth, while its vertical
        // scrollbar and its own -10px left shift consume about 20px of the
        // visible width. With no fit padding the page ends up wider than the
        // pane, and its right edge hides under the scrollbar. 16 leaves the
        // fitted page, and the scrollbar, a little air on each side.
        viewer.searchParams.set('border', '16')
        return viewer.toString()
      } catch {
        return null
      }
    }

    // ------------------------------------------------- official embed editor --
    // embed.diagrams.net is the official host-integration surface. Its parent
    // protocol is deliberately small: wait for `init`, send `load`, then ask
    // for the current XML with `export`. Everything below is kept free of DOM
    // dependencies so the protocol and its state machine can be tested in Node.
    function embedLoadAction(payload, title, dark) {
      const common = {
        action: 'load',
        title: typeof title === 'string' ? title : '',
        dark: dark === true,
        autosave: 1,
        modified: 'unsavedChanges',
      }
      if (payload !== null && typeof payload === 'object' && payload.kind === 'document' && typeof payload.xml === 'string') {
        return { ...common, xml: payload.xml }
      }
      if (payload !== null && typeof payload === 'object' && payload.kind === 'descriptor' && typeof payload.data === 'string' &&
        (payload.format === 'mermaid' || payload.format === 'csv')) {
        return { ...common, descriptor: { format: payload.format, data: payload.data } }
      }
      throw new Error('drawio: unsupported online editor payload')
    }

    /** A JSON-protocol event from our own frame and nowhere else, or null. */
    function embedEventOf(event, sourceWindow) {
      if (event === null || event === undefined || sourceWindow === null || sourceWindow === undefined) return null
      if (event.origin !== EMBED_ORIGIN || event.source !== sourceWindow) return null
      if (typeof event.data !== 'string' || event.data.length === 0) return null
      try {
        const message = JSON.parse(event.data)
        if (message === null || typeof message !== 'object' || Array.isArray(message) || typeof message.event !== 'string') return null
        return message
      } catch {
        return null
      }
    }

    /** Relative luminance (0..1) of a CSS hex/rgb colour token, or null when unknown. */
    function colorLuminance(value) {
      if (typeof value !== 'string') return null
      const text = value.trim()
      const hex = /^#([0-9a-f]{3,8})$/i.exec(text)
      if (hex !== null) {
        const digits = hex[1]
        if (digits.length === 3 || digits.length === 4) {
          const r = parseInt(digits[0] + digits[0], 16)
          const g = parseInt(digits[1] + digits[1], 16)
          const b = parseInt(digits[2] + digits[2], 16)
          return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        }
        if (digits.length === 6 || digits.length === 8) {
          const r = parseInt(digits.slice(0, 2), 16)
          const g = parseInt(digits.slice(2, 4), 16)
          const b = parseInt(digits.slice(4, 6), 16)
          return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        }
        return null
      }
      const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)(?:\s*,\s*|\s+)(\d+(?:\.\d+)?)(?:\s*,\s*|\s+)(\d+(?:\.\d+)?)\s*(?:[,/][^)]*)?\)$/i.exec(text)
      if (rgb === null) return null
      const r = Number(rgb[1]), g = Number(rgb[2]), b = Number(rgb[3])
      if (![r, g, b].every(channel => Number.isFinite(channel) && channel >= 0 && channel <= 255)) return null
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    }

    /** Match the embedded editor to DSH's theme, falling back to the OS preference. */
    function editorDarkAppearance() {
      try {
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && typeof document !== 'undefined') {
          const style = window.getComputedStyle(document.body)
          const token = style !== null && typeof style.getPropertyValue === 'function'
            ? style.getPropertyValue('--dsw-alias-bg-layer-1')
            : ''
          const luminance = colorLuminance(token)
          if (luminance !== null) return luminance < 0.5
        }
      } catch {
        // A plain or test DOM without layout falls through to matchMedia.
      }
      try {
        return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches === true
      } catch {
        return false
      }
    }

    function embedInitialState(online) {
      return online === false
        ? { phase: 'failed', failure: 'offline', slow: false, dirty: false, status: 'idle', confirmClose: false, revision: 0, exportRevision: 0 }
        : { phase: 'loading', failure: null, slow: false, dirty: false, status: 'idle', confirmClose: false, revision: 0, exportRevision: 0 }
    }

    /**
     * Editor phases: loading -> ready -> exporting -> exported / exportError,
     * with failed and dirty tracking. A load that fails never discards work:
     * autosave snapshots increment `revision`, and an export only clears dirty
     * when no newer autosave arrived while it was being produced.
     */
    function embedEditorReducer(state, action) {
      switch (action.type) {
        case 'retry':
          return embedInitialState(action.online)
        case 'slow':
          return state.phase === 'loading' && !state.slow ? { ...state, slow: true } : state
        case 'ready':
          return state.phase === 'loading' ? { ...state, phase: 'ready', failure: null, slow: false } : state
        case 'failed':
          if (state.phase === 'ready' || state.phase === 'failed') return state
          return { ...state, phase: 'failed', failure: action.reason, slow: false, status: 'idle' }
        case 'dirty':
          if (state.phase !== 'ready') return state
          return {
            ...state,
            dirty: true,
            revision: state.revision + 1,
            status: state.status === 'exporting' ? 'exporting' : 'idle',
          }
        case 'exportStart':
          if (state.phase !== 'ready' || state.status === 'exporting') return state
          return { ...state, status: 'exporting', exportRevision: state.revision }
        case 'exported': {
          if (state.phase !== 'ready') return state
          const stillDirty = state.revision !== state.exportRevision
          return { ...state, dirty: stillDirty, status: stillDirty ? 'idle' : 'exported' }
        }
        case 'exportFailed':
          return state.phase === 'ready' && state.status === 'exporting'
            ? { ...state, status: 'exportError', dirty: true }
            : state
        case 'savedSnapshot':
          return state.phase === 'ready'
            ? { ...state, dirty: false, status: 'exported', exportRevision: state.revision }
            : state
        case 'requestClose':
          return (state.dirty || state.status === 'exporting') && !state.confirmClose
            ? { ...state, confirmClose: true }
            : state
        case 'cancelClose':
          return state.confirmClose ? { ...state, confirmClose: false } : state
        default:
          return state
      }
    }

    // --------------------------------------------------- diagram document --
    // A saved `.drawio` file is either an `<mxfile>` (one `<diagram>` per page)
    // or a bare `<mxGraphModel>`. Only the document root is compressed, so the
    // pages, their names and any page-level compression stay untouched.
    const DRAWIO_DOCUMENT = /<mxfile[\s\S]*<\/mxfile>|<mxGraphModel[\s\S]*<\/mxGraphModel>/

    /** The file's draw.io document, or null when the bytes hold none. */
    function diagramXmlOf(text) {
      const match = DRAWIO_DOCUMENT.exec(text)
      return match ? match[0] : null
    }

    /**
     * Decode document bytes from either side of the DSH 0.4.1 binary contract:
     * browsers now receive a Blob from document previews and unary Remote
     * reads, while older clients supplied a Uint8Array (or a string). Returns
     * null when the value carries no decodable document bytes.
     */
    async function decodeDocumentData(data) {
      try {
        if (typeof data === 'string') return data
        if (data === null || data === undefined) return null
        if (typeof data.arrayBuffer === 'function' && typeof data.size === 'number') {
          return new TextDecoder().decode(new Uint8Array(await data.arrayBuffer()))
        }
        if (ArrayBuffer.isView(data)) return new TextDecoder().decode(data)
        if (data instanceof ArrayBuffer || Object.prototype.toString.call(data) === '[object ArrayBuffer]') {
          return new TextDecoder().decode(new Uint8Array(data))
        }
        return null
      } catch {
        return null
      }
    }

    /**
     * Draw.io XML behind a document preview's content. A Blob read is async, so
     * keep its result tied to the exact `content.data` it came from: the owner
     * may replace the content or unmount the panel while the read is pending.
     */
    function useDocumentContentXml(content) {
      const data = content !== undefined && content !== null && content.kind === 'bytes'
        ? content.data
        : null
      const [decoded, setDecoded] = React.useState({ data: null, xml: undefined })
      React.useEffect(() => {
        if (data === null || data === undefined) return undefined
        let active = true
        setDecoded({ data, xml: undefined })
        void decodeDocumentData(data).then(text => {
          if (!active) return
          setDecoded({ data, xml: text === null ? null : diagramXmlOf(text) })
        }, () => {
          if (active) setDecoded({ data, xml: null })
        })
        return () => { active = false }
      }, [data])
      if (data === null || data === undefined) return undefined
      return decoded.data === data ? decoded.xml : undefined
    }

    /**
     * The file name a resource address ends with, decoded the way it was built;
     * the body otherwise knows the document only by its bytes.
     */
    function fileNameOf(address) {
      if (typeof address !== 'string' || address.length === 0) return null
      const name = address.slice(address.lastIndexOf('/') + 1)
      if (name === '') return null
      try {
        return decodeURIComponent(name)
      } catch {
        // A malformed percent sequence is still a name; showing it raw beats refusing it.
        return name
      }
    }

    // draw.io's compressed fragment, byte-for-byte what the editor writes:
    // base64(deflateRaw(encodeURIComponent(xml))) behind a leading `R`.
    async function fragmentOfXml(xml) {
      if (typeof CompressionStream !== 'function') return null
      const encoded = new TextEncoder().encode(encodeURIComponent(xml))
      const deflated = new Uint8Array(await new Response(
        new Blob([encoded]).stream().pipeThrough(new CompressionStream('deflate-raw')),
      ).arrayBuffer())
      let binary = ''
      for (let index = 0; index < deflated.length; index += 0x8000) {
        binary += String.fromCharCode.apply(null, deflated.subarray(index, index + 0x8000))
      }
      return 'R' + btoa(binary)
    }

    /**
     * The two destinations one document has: the framed read-only viewer, and
     * the editor a dense diagram is read in at full window width.
     */
    async function drawioUrlsOfXml(xml, editorBase) {
      const fragment = await fragmentOfXml(xml)
      if (fragment === null) return null
      const viewer = new URL(VIEWER_ORIGIN)
      viewer.searchParams.set('lightbox', '1')
      viewer.searchParams.set('nav', '1')
      viewer.searchParams.set('border', '16')
      viewer.hash = fragment
      return { viewer: viewer.toString(), editor: normalizedEditorBase(editorBase) + '#' + fragment }
    }

    // ------------------------------------------------------- turn projection --
    // Which diagram belongs to which Turn is derived from the session log, not
    // kept in client memory: a Turn-scoped Definition folds the Turn's tool
    // events, and `buildLocationData` publishes the result on that Turn. Every
    // Turn therefore renders its own panel, survives a reload, and cannot leak
    // into another Session.
    // The tool rows are not the only route to a diagram: an agent may draw with
    // `open_drawio_*` (which returns a URL) or with the file tools (which write
    // a `.drawio` path). Both are folded here; the panel decides how to load
    // each one.
    function isPresentedDiagramPath(value) {
      return typeof value === 'string' && /\.drawio(?:\.xml)?$/i.test(value)
    }

    /** The draw.io document named by a successful file-tool result, or null. */
    function savedDiagramPathOf(name, text) {
      const line = String(text).split(/\r?\n/, 1)[0]
      let match
      switch (name) {
        case 'mcp__drawio__save_diagram':
          match = /^(?:Saved|Unchanged:)\s+(.+?\.(?:drawio\.xml|drawio|xml))(?:\s+\(|\s+already)/i.exec(line)
          break
        case 'mcp__drawio__convert_diagram':
          match = /^Converted .+ -> (.+?\.(?:drawio\.xml|drawio|xml)) \(\d+ bytes, \d+ pages?\)/i.exec(line)
          break
        case 'mcp__drawio__arrange_diagram':
          // A page name may itself contain parentheses ("Plan (v2)"), so let
          // the name group run to the last ") in " that leaves a path behind.
          match = /^(?:Arranged page \d+|Unchanged: page \d+)(?: \((.*)\))? in (.+?\.(?:drawio\.xml|drawio|xml))(?:\s+with|\s+already)/i.exec(line)
          return match ? match[2] : null
        case 'mcp__drawio__set_page':
          match = /^(?:Updated page \d+|Page \d+) in (.+?\.(?:drawio\.xml|drawio|xml))(?=\.|\s+already)/i.exec(line)
          break
        default:
          return null
      }
      return match ? match[1] : null
    }

    const drawioTurnDefinition = {
      kind: DRAWIO_TURN,
      match(event) {
        if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' }
        if (event.type === 'tool/call' || event.type === 'tool/result') {
          return { id: String(event.data.turn), role: 'update' }
        }
        if (event.type === 'deliverables/presented') {
          return { id: String(event.data.turn), role: 'update' }
        }
        return null
      },
      start(_context, match) {
        if (match.event.type !== 'turn/start') {
          throw new Error('drawioTurn start match must be turn/start')
        }
        return {
          turn: match.event.data.turn,
          pending: [],
          diagrams: [],
          fileCalls: {},
          files: [],
          presented: [],
        }
      },
      update(context, match) {
        const state = context.state
        const event = match.event
        if (state === undefined) return state
        if (event.type === 'deliverables/presented') {
          const presentedFiles = Array.isArray(event.data.files) ? event.data.files : []
          let presented = state.presented
          for (const file of presentedFiles) {
            const path = file !== null && typeof file === 'object' ? file.path : null
            if (!isPresentedDiagramPath(path) || presented.includes(path)) continue
            presented = [...presented, path]
          }
          return presented.length === state.presented.length ? state : { ...state, presented }
        }
        if (event.type === 'tool/call') {
          if (DRAWIO_TOOLS.has(event.data.name)) {
            return { ...state, pending: [...state.pending, event.data.callId] }
          }
          if (DRAWIO_FILE_TOOLS.has(event.data.name)) {
            return { ...state, fileCalls: { ...state.fileCalls, [event.data.callId]: event.data.name } }
          }
          return state
        }
        if (event.type === 'tool/result') {
          const callId = event.data.message?.toolCallId
          if (callId === undefined) return state
          if (state.pending.includes(callId)) {
            const pending = state.pending.filter(id => id !== callId)
            if (event.data.message.isError === true) return { ...state, pending }
            const editorUrl = editorUrlOf(textOf(event.data.message))
            const viewerUrl = editorUrl === null ? null : viewerUrlOf(editorUrl)
            if (viewerUrl === null) return { ...state, pending }
            return { ...state, pending, diagrams: [...state.diagrams, { callId, editorUrl, viewerUrl }] }
          }
          const fileName = state.fileCalls[callId]
          if (fileName === undefined) return state
          const fileCalls = { ...state.fileCalls }
          delete fileCalls[callId]
          if (event.data.message.isError === true) return { ...state, fileCalls }
          const path = savedDiagramPathOf(fileName, textOf(event.data.message))
          if (path === null || state.files.includes(path)) return { ...state, fileCalls }
          return { ...state, fileCalls, files: [...state.files, path] }
        }
        return state
      },
      buildLocationData(context, scope) {
        if (scope !== 'turn' || context.state === undefined) return null
        return {
          kind: 'turn',
          turn: context.state.turn,
          key: DRAWIO_TURN,
          value: {
            diagrams: context.state.diagrams,
            // A presented document is the final deliverable; the file tools'
            // intermediate targets (a scratch `.swimlane-v2.drawio`, say) must
            // not sit beside it as extra panels.
            files: context.state.presented.length > 0 ? context.state.presented : context.state.files,
          },
        }
      },
    }

    // ----------------------------------------------------------------- style --
    const styles = {
      card: {
        margin: '4px 0',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 10,
        background: 'var(--dsw-alias-bg-layer-1)',
        overflow: 'hidden',
      },
      head: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '7px 12px',
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
      },
      link: {
        color: 'var(--dsw-alias-brand-primary)',
        textDecoration: 'none',
        whiteSpace: 'nowrap',
      },
      // The document toolbar is a 38px row of 28px controls; a bare link would
      // be the only element in it sitting on the text baseline, below a
      // comfortable target, and answering no hover. This keeps the row's
      // height, radius and hover surface; the accent still marks the action.
      toolbarAction: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        height: 28,
        padding: '0 6px',
        borderRadius: 'var(--dsw-radius-sm)',
        color: 'var(--dsw-alias-brand-primary)',
        fontSize: 12,
        lineHeight: 1,
        whiteSpace: 'nowrap',
        textDecoration: 'none',
        flex: 'none',
        cursor: 'pointer',
      },
      // The icon-only form of a toolbar action: the row's own icon buttons are
      // 28px squares, so the compact control matches one instead of taking the
      // text action's padded box.
      toolbarIcon: {
        width: 28,
        padding: 0,
        justifyContent: 'center',
      },
      // The header's platform split buttons — open-with, and its own two states —
      // are 24px outlined pills with a hairline divider. This control copies
      // those metrics instead of inventing a second shape: the two sit side by
      // side in one row, and a row of unlike controls reads as an accident.
      splitControl: {
        display: 'inline-flex',
        alignItems: 'stretch',
        boxSizing: 'border-box',
        height: 24,
        flex: 'none',
        overflow: 'hidden',
        border: '0.5px solid var(--dsw-alias-border-l4)',
        borderRadius: 'var(--dsw-radius-sm)',
      },
      splitPrimary: {
        appearance: 'none',
        border: 0,
        margin: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        minWidth: 24,
        height: '100%',
        padding: '3px 5px',
        background: 'none',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: 11,
        lineHeight: '16px',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      },
      splitCaret: {
        appearance: 'none',
        border: 0,
        margin: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 24,
        height: '100%',
        padding: '3px 4px 3px 3px',
        borderLeft: '0.5px solid var(--dsw-alias-border-l4)',
        background: 'none',
        color: 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer',
      },
      // Announced, never painted: a launch result changes a button's name, which
      // a screen reader only reads on focus without a live region.
      visuallyHidden: {
        position: 'absolute',
        width: 1,
        height: 1,
        margin: -1,
        padding: 0,
        overflow: 'hidden',
        clip: 'rect(0 0 0 0)',
        whiteSpace: 'nowrap',
        border: 0,
      },
      // The action follows the host's own header order; it does not reorder a
      // file name or the viewer selector that belong to another package.
      headerSlot: {
        display: 'inline-flex',
        alignItems: 'center',
        flex: 'none',
      },
      actionMenu: {
        display: 'inline-flex',
        alignItems: 'center',
        flex: 'none',
      },
      // The launch result the old inline label used to carry. It stays for the
      // same brief moment beside the icon-only trigger; failure also colours
      // the words, because "did not open" must not live only in a tooltip.
      actionStatus: {
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 11,
        lineHeight: '16px',
        whiteSpace: 'nowrap',
      },
      // Only while there is a word to show: the live region stays mounted (so
      // a screen reader sees it change) but an empty one takes no gap.
      actionStatusShown: {
        marginRight: 6,
      },
      actionStatusError: {
        color: 'var(--dsw-alias-state-error-primary)',
      },
      note: {
        padding: '0 12px 10px',
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      },
      error: {
        padding: '0 12px 10px',
        fontSize: 12,
        color: 'var(--dsw-alias-state-error-primary)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      },
      previewLine: {
        // The host centres its own loading and empty states inside this pane;
        // a top-left line would make the body jump between the two.
        margin: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        minHeight: 240,
        padding: '0 24px',
        textAlign: 'center',
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      },
      // Loading / failure state container. It has to be a flex child so it
      // fills exactly the slot the mounted preview would occupy, instead of
      // pushing past the dialog's header with `height: 100%`.
      previewState: {
        margin: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        width: '100%',
        boxSizing: 'border-box',
        flex: '1 1 auto',
        minHeight: 120,
        padding: '24px',
        textAlign: 'center',
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      },
      fallbackLine: {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        padding: '6px 12px',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        fontSize: 11,
        lineHeight: 1.5,
        color: 'var(--dsw-alias-label-secondary)',
      },
      inlineButton: {
        appearance: 'none',
        border: 0,
        margin: 0,
        padding: 0,
        background: 'transparent',
        color: 'var(--dsw-alias-brand-primary)',
        font: 'inherit',
        cursor: 'pointer',
        textDecoration: 'underline',
      },
    }

    // The viewer loads the whole diagram itself, so the frame never needs the
    // referring page, and it must not load until the user asks for it.
    const FRAME_PROPS = {
      loading: 'lazy',
      referrerPolicy: 'no-referrer',
      // The viewer's own toolbar can copy a snapshot of the page. `clipboard-write`
      // defaults to the embedding document only, so a cross-origin viewer frame
      // needs the delegation spelled out or its camera button fails with
      // "The Clipboard API has been blocked because of a permissions policy".
      allow: 'clipboard-write',
    }

    // ------------------------------------------------- same-page rendering --
    // The viewer's own iframe owns a scroll canvas it sizes for itself: its
    // content container sits at -10px inside the frame, and the canvas is grown
    // without regard to the frame's viewport, so a zoomed page could not be
    // scrolled back to its top-left corner and the missing strip was never
    // reachable. Rendering the same viewer in this document — off-screen, once,
    // keeping only its SVG — hands the canvas to this component: the surface is
    // exactly document × scale, so every corner of the drawing is a scroll
    // position and the frame is the only clipper.
    // Served by the Host half from runtime/assets, so previews no longer need
    // to download a script from viewer.diagrams.net into the DSH page.
    const VIEWER_SCRIPT = '/drawio/assets/viewer-static.min.js'
    // The stage is the fixed box the viewer fits the document into. A large one
    // keeps the retained SVG detailed when a pane scales it down.
    const STAGE_WIDTH = 1600
    const STAGE_HEIGHT = 2000
    // The floating toolbar is painted above the canvas. Fit must leave room
    // for it below the drawing, or the bottom band of the diagram is hidden
    // with no scroll range to reveal it.
    const TOOLBAR_CLEARANCE = 44

    let viewerLoading
    /** The draw.io viewer script, loaded once per Client. */
    function ensureViewer() {
      if (viewerLoading !== undefined) return viewerLoading
      viewerLoading = new Promise((resolve, reject) => {
        if (typeof window.GraphViewer === 'function') {
          resolve(window.GraphViewer)
          return
        }
        const script = document.createElement('script')
        script.src = VIEWER_SCRIPT
        script.async = true
        script.onload = () => {
          if (typeof window.GraphViewer === 'function') resolve(window.GraphViewer)
          else reject(new Error('drawio: the viewer script did not define GraphViewer'))
        }
        script.onerror = () => reject(new Error('drawio: the viewer script could not be loaded'))
        document.head.appendChild(script)
      })
      // A failed load is retried by the next frame that needs one, instead of
      // pinning every later preview to the fallback for the Client's lifetime.
      void viewerLoading.catch(() => { viewerLoading = undefined })
      return viewerLoading
    }

    /** The `<mxfile>` the viewer expects, from either shape a document holds. */
    function viewerDocumentOf(xml) {
      const text = xml.trim()
      if (text.startsWith('<mxfile')) return text
      return '<mxfile><diagram id="dsh-page" name="Page-1">' + text + '</diagram></mxfile>'
    }

    /**
     * draw.io's compressed payload — base64 of
     * `deflateRaw(encodeURIComponent(xml))` — inflated back to XML.
     */
    async function inflateDrawio(payload) {
      if (typeof DecompressionStream !== 'function') return null
      try {
        const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
        const bytes = new Uint8Array(binary.length)
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        return decodeURIComponent(await new Response(stream).text())
      } catch {
        return null
      }
    }

    /** The XML inside a draw.io share link's `#fragment`. */
    async function xmlOfFragment(fragment) {
      if (typeof fragment !== 'string' || !fragment.startsWith('R')) return null
      // The link builder URI-encodes the base64 (`+` -> `%2B`, `/` -> `%2F`,
      // `=` -> `%3D`), and `atob` rejects all three, so the payload has to be
      // decoded before it is inflated. A fragment that is already plain base64
      // carries no `%` and passes through unchanged.
      try {
        return await inflateDrawio(decodeURIComponent(fragment.slice(1)))
      } catch {
        return null
      }
    }

    /** The document behind an editor link, or null when it holds no fragment. */
    async function xmlOfEditorUrl(editorUrl) {
      if (typeof editorUrl !== 'string') return null
      const index = editorUrl.indexOf('#')
      if (index < 0) return null
      return xmlOfFragment(editorUrl.slice(index + 1))
    }

    // One answer per Client: whether the Host half can render and open files
    // with draw.io Desktop. A 404 (an older host without the routes) is a
    // plain "no", not an error the preview should show. The answer also carries
    // the configured editor base URL, which is useful even without Desktop.
    let desktopStatusPromise
    // The last answer, kept beside the promise: switching the renderer remounts
    // the toolbar action, and a hook that starts from "unknown" would paint one
    // frame of the wrong shape (or of nothing) on every switch.
    let desktopStatusValue
    let desktopStatusAt = 0
    function normalizedDesktopStatus(value) {
      const status = value !== null && typeof value === 'object' ? value : {}
      const result = {
        available: status.available === true,
        baseUrl: normalizedEditorBase(status.baseUrl),
      }
      if (typeof status.version === 'string') result.version = status.version
      return result
    }
    function desktopAvailable() {
      if (desktopStatusPromise === undefined) {
        desktopStatusAt = Date.now()
        desktopStatusPromise = fetch(HOST_STATUS, { headers: { accept: 'application/json' } })
          .then(response => (response.ok ? response.json() : { available: false }))
          .then(value => {
            const status = normalizedDesktopStatus(value)
            desktopStatusValue = status
            return status
          })
          .catch(() => {
            desktopStatusValue = normalizedDesktopStatus({ available: false })
            return desktopStatusValue
          })
      }
      return desktopStatusPromise
    }

    function refreshDesktopStatus() {
      // Several slot entries listen to the same focus event. Coalesce that
      // burst instead of starting one draw.io version probe per entry.
      if (desktopStatusPromise !== undefined && Date.now() - desktopStatusAt < 2000) {
        return desktopStatusPromise
      }
      desktopStatusPromise = undefined
      return desktopAvailable()
    }

    /**
     * A page rendered by the Host's installed Desktop instead of the viewer
     * script. This is the offline fallback: the same draw.io renderer that
     * writes an exported SVG, so labels and fonts match what `export_diagram`
     * produces. Only reached after the viewer script fails, so an online
     * profile never pays for it.
     */
    async function hostDiagramSvgOf(xml) {
      const status = await desktopAvailable()
      if (status.available !== true) throw new Error('drawio: no desktop renderer')
      const response = await fetch(HOST_RENDER, {
        method: 'POST',
        headers: { 'content-type': 'application/xml;charset=utf-8' },
        body: xml,
      })
      if (!response.ok) throw new Error('drawio: the desktop render failed (' + response.status + ')')
      const markup = await response.text()
      const host = document.createElement('div')
      host.innerHTML = markup
      const root = host.querySelector('svg')
      if (root === null) throw new Error('drawio: the desktop render produced no SVG')
      const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
      let width = Number(root.getAttribute('width'))
      let height = Number(root.getAttribute('height'))
      if (!(width > 0) || !(height > 0)) {
        if (box.length === 4 && box[2] > 0 && box[3] > 0) {
          width = box[2]
          height = box[3]
        } else {
          throw new Error('drawio: the desktop SVG has no size')
        }
      }
      const svg = document.importNode(root, true)
      svg.setAttribute('width', String(width))
      svg.setAttribute('height', String(height))
      // Keep the export's own inline style (color-scheme and fonts).
      svg.style.display = 'block'
      svg.style.transformOrigin = '0 0'
      svg.style.userSelect = 'none'
      return { svg, width, height, oneToOne: 1, host: true }
    }

    /**
     * Every page a document holds, each as a one-page document of its own.
     *
     * A page's model is either nested in the file or stored compressed — the
     * editor writes `base64(deflateRaw(encodeURIComponent(xml)))` as the
     * `<diagram>` element's text — so both shapes are unpacked here. A bare
     * `<mxGraphModel>` file is a single unnamed page.
     */
    async function pagesOfXml(xml) {
      const parsed = new DOMParser().parseFromString(xml, 'text/xml')
      const root = parsed.querySelector('mxfile')
      if (root === null) return [{ id: 'page-1', name: '', xml }]
      const pages = []
      for (const diagram of root.children) {
        if (diagram.tagName !== 'diagram') continue
        const id = diagram.getAttribute('id') ?? 'page-' + (pages.length + 1)
        const name = diagram.getAttribute('name') ?? ''
        const model = [...diagram.children].find(child => child.tagName === 'mxGraphModel')
        let inner = null
        if (model !== undefined) inner = new XMLSerializer().serializeToString(model)
        else {
          const payload = (diagram.textContent ?? '').trim()
          if (payload !== '') inner = await inflateDrawio(payload)
        }
        if (inner === null) continue
        const attributed = name.replace(/[&<>"]/g, character => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
        }[character]))
        pages.push({
          id,
          name,
          xml: '<mxfile><diagram id="' + id + '" name="' + attributed + '">' + inner + '</diagram></mxfile>',
        })
      }
      return pages.length === 0 ? [{ id: 'page-1', name: '', xml }] : pages
    }

    /** The first SVG the viewer put in `stage`, once it has a real box. */
    function waitForSvg(stage) {
      return new Promise(resolve => {
        let tries = 0
        const tick = () => {
          const svg = stage.querySelector('svg')
          tries += 1
          // Some realms lay the stage out off-screen and report a zero box; the
          // model's own extent answers for those, so the SVG is accepted as soon
          // as it exists once a short layout window has passed.
          if (svg !== null && (svg.getBoundingClientRect().width > 8 || tries > 40)) {
            resolve(svg)
            return
          }
          if (tries > 160) {
            resolve(null)
            return
          }
          setTimeout(tick, 25)
        }
        tick()
      })
    }

    /**
     * One document rendered to a detached SVG at a known pixel size.
     *
     * The viewer insists on a document body and injects its stylesheet into it,
     * so it is created in an off-screen stage and only its SVG survives. The
     * clone carries no listeners, so a click meant to pan cannot open the
     * viewer's own lightbox; the stylesheet stays in the document, so labels
     * keep their look.
     */
    async function diagramSvgOf(xml) {
      const GraphViewer = await ensureViewer()
      const parsed = new DOMParser().parseFromString(viewerDocumentOf(xml), 'text/xml')
      const root = parsed.querySelector('mxfile')
      if (root === null) throw new Error('drawio: the document has no mxfile root')
      const stage = document.createElement('div')
      stage.setAttribute('aria-hidden', 'true')
      stage.style.cssText =
        'position:fixed;left:-100000px;top:0;width:' + STAGE_WIDTH + 'px;height:' + STAGE_HEIGHT +
        'px;overflow:hidden;background:#ffffff;pointer-events:none'
      document.body.appendChild(stage)
      try {
        const host = document.createElement('div')
        stage.appendChild(host)
        const viewer = new GraphViewer(host, root, { 'auto-fit': true, border: 0, center: false, resize: false, nav: false })
        const drawn = await waitForSvg(stage)
        if (drawn === null) throw new Error('drawio: the viewer rendered no diagram')
        const box = drawn.getBoundingClientRect()
        let width = Math.round(box.width)
        let height = Math.round(box.height)
        if (width < 8 || height < 8) {
          // No layout for the stage (a realm that never paints it): the graph's
          // own extent at its current scale is the size the surface must reserve.
          const bounds = viewer.graph && viewer.graph.getGraphBounds ? viewer.graph.getGraphBounds() : null
          const scale = viewer.graph && viewer.graph.view ? viewer.graph.view.scale : 1
          if (bounds !== null && bounds.width > 0 && bounds.height > 0) {
            width = Math.ceil(bounds.width * scale) + 8
            height = Math.ceil(bounds.height * scale) + 8
          } else {
            width = STAGE_WIDTH
            height = STAGE_HEIGHT
          }
        }
        const svg = drawn.cloneNode(true)
        svg.removeAttribute('width')
        svg.removeAttribute('height')
        svg.style.cssText =
          'display:block;width:' + width + 'px;height:' + height + 'px;transform-origin:0 0;user-select:none'
        // The retained SVG is already drawn at the viewer's stage scale, so the
        // surface scale that shows one model pixel per screen pixel is that
        // scale inverted — the "1:1" view, not scale 1.
        const stageScale = viewer.graph && viewer.graph.view ? viewer.graph.view.scale : 1
        const oneToOne = Number.isFinite(stageScale) && stageScale > 0 ? 1 / stageScale : 1
        return { svg, width, height, oneToOne }
      } finally {
        stage.remove()
      }
    }

    /**
     * Mermaid support for `#create=` links.
     *
     * A Mermaid diagram reaches the plugin as source text, not a document.
     * draw.io's own importer cannot be reached from here — it lives inside its
     * application bundle, and neither the viewer script nor the extension bundle
     * exposes a working parser — so the source is rendered by Mermaid itself.
     * That keeps these previews on the same surface as a document instead of
     * framing the viewer, which brought its own toolbar and its own scrolling.
     */
    const MERMAID_SCRIPT = '/drawio/assets/mermaid.min.js'
    let mermaidLoading

    /** Mermaid, initialised once for read-only rendering. */
    function ensureMermaid() {
      if (mermaidLoading !== undefined) return mermaidLoading
      mermaidLoading = (async () => {
        if (window.mermaid === null || typeof window.mermaid !== 'object') {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script')
            script.src = MERMAID_SCRIPT
            script.async = true
            script.onload = () => resolve(undefined)
            script.onerror = () => reject(new Error('drawio: the Mermaid script could not be loaded'))
            document.head.appendChild(script)
          })
        }
        const mermaid = window.mermaid
        if (mermaid === null || typeof mermaid !== 'object' || typeof mermaid.render !== 'function') {
          throw new Error('drawio: the Mermaid script did not define mermaid.render')
        }
        // Strict: the source is rendered with no scripts and no remote fetches.
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' })
        return mermaid
      })()
      void mermaidLoading.catch(() => { mermaidLoading = undefined })
      return mermaidLoading
    }

    /** What a draw.io link carries: a document, or source for a `create=` shape. */
    function payloadOf(editorUrl) {
      if (typeof editorUrl !== 'string') return null
      const index = editorUrl.indexOf('#')
      if (index < 0) return null
      const fragment = editorUrl.slice(index + 1)
      if (fragment.startsWith('R')) return { kind: 'document' }
      if (!fragment.startsWith('create=')) return null
      try {
        const spec = JSON.parse(decodeURIComponent(fragment.slice('create='.length)))
        return spec !== null && typeof spec === 'object' ? { kind: 'create', spec } : null
      } catch {
        return null
      }
    }

    /** The Mermaid source inside a `create=` spec, or null. */
    async function mermaidSourceOf(spec) {
      const data = typeof spec.data === 'string' ? spec.data : ''
      if (data === '') return null
      if (spec.compressed === true) return await inflateDrawio(data)
      // An uncompressed payload is still URI-encoded by the link builder.
      try {
        return decodeURIComponent(data)
      } catch {
        return data
      }
    }

    /** The source file inside a `create=` spec, with its natural extension. */
    async function createSourceOf(spec) {
      const text = await mermaidSourceOf(spec)
      if (typeof text !== 'string' || text === '') return null
      if (spec.type === 'mermaid') return { text, extension: 'mmd', type: spec.type }
      if (spec.type === 'csv') return { text, extension: 'csv', type: spec.type }
      return null
    }

    /** One Mermaid source rendered to a detached SVG at its natural size. */
    async function mermaidSvgOf(source) {
      const mermaid = await ensureMermaid()
      const name = 'dsh-mermaid-' + Math.random().toString(36).slice(2)
      const drawn = await mermaid.render(name, source)
      if (drawn === null || drawn === undefined || typeof drawn.svg !== 'string' || drawn.svg === '') {
        throw new Error('drawio: the Mermaid renderer produced no SVG')
      }
      const markup = drawn.svg
      // Parsed as HTML, not XML: mermaid writes labels that XML rejects — an
      // entity or a bare `<br>` in a node title turns an XML parse into a
      // parsererror document, while the HTML parser takes the same markup.
      const host = document.createElement('div')
      host.innerHTML = markup
      const root = host.querySelector('svg')
      if (root === null) throw new Error('drawio: the Mermaid renderer produced no SVG')
      const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
      const width = box.length === 4 && box[2] > 0 ? box[2] : Number(root.getAttribute('width'))
      const height = box.length === 4 && box[3] > 0 ? box[3] : Number(root.getAttribute('height'))
      if (!Number.isFinite(width) || !Number.isFinite(height) || width < 4 || height < 4) {
        throw new Error('drawio: the Mermaid diagram has no size')
      }
      const svg = document.importNode(root, true)
      // Mermaid's own `style="max-width…"` would cap the surface; the component
      // sizes it instead, so the element keeps its natural box and nothing else.
      svg.removeAttribute('style')
      svg.setAttribute('width', String(width))
      svg.setAttribute('height', String(height))
      svg.style.cssText = 'display:block;transform-origin:0 0;user-select:none'
      return { svg, width, height, oneToOne: 1 }
    }

    /** One `create=` Mermaid payload rendered, or its loading/failure state. */
    function useMermaidSvg(spec) {
      const [rendered, setRendered] = React.useState({ kind: 'idle' })
      React.useEffect(() => {
        if (spec === null) {
          setRendered({ kind: 'idle' })
          return undefined
        }
        let active = true
        setRendered({ kind: 'loading' })
        void (async () => {
          const source = await mermaidSourceOf(spec)
          if (source === null || source.trim() === '') throw new Error('drawio: no Mermaid source in this link')
          return await mermaidSvgOf(source)
        })().then(
          result => { if (active) setRendered({ kind: 'ready', ...result }) },
          () => { if (active) setRendered({ kind: 'failed' }) },
        )
        return () => { active = false }
      }, [spec])
      return rendered
    }

    // Rendered SVGs kept between mounts (the dialog unmounts its body when it
    // closes). Keyed by renderer + XML, small LRU: reopening the window for a
    // diagram that was just drawn is instantaneous instead of re-fetching the
    // same SVG or re-running the bundled viewer.
    const svgRenderCache = new Map()
    const svgRenderJobs = new Map()
    const SVG_RENDER_CACHE_LIMIT = 6

    function rememberRenderedSvg(key, result) {
      svgRenderCache.delete(key)
      svgRenderCache.set(key, result)
      while (svgRenderCache.size > SVG_RENDER_CACHE_LIMIT) {
        svgRenderCache.delete(svgRenderCache.keys().next().value)
      }
    }

    async function renderDiagramSvg(source) {
      // Desktop first: the installed draw.io engine is the primary renderer
      // whenever it exists. The bundled viewer is the guaranteed fallback
      // for a profile without Desktop (and for offline use).
      const status = await desktopAvailable()
      if (status.available) {
        try {
          return await hostDiagramSvgOf(source)
        } catch {
          // A broken Desktop install falls through to the bundled viewer.
        }
      }
      return await diagramSvgOf(source)
    }

    /** One one-page document rendered to an SVG, or its loading/failure state. */
    function useDiagramSvg(xml, desktopReady) {
      const source = typeof xml === 'string' ? xml : null
      const cacheKey = source === null
        ? null
        : (desktopReady === true ? 'desktop' : desktopReady === false ? 'bundled' : 'pending') + '\0' + source
      const [rendered, setRendered] = React.useState(() => {
        const hit = cacheKey === null ? undefined : svgRenderCache.get(cacheKey)
        return hit === undefined ? { kind: 'loading' } : { kind: 'ready', ...hit }
      })
      React.useEffect(() => {
        let active = true
        if (cacheKey === null) {
          setRendered({ kind: 'loading' })
          return undefined
        }
        const hit = svgRenderCache.get(cacheKey)
        if (hit !== undefined) {
          // Re-insert to mark it most-recently used.
          svgRenderCache.delete(cacheKey)
          svgRenderCache.set(cacheKey, hit)
          setRendered({ kind: 'ready', ...hit })
          return undefined
        }
        setRendered({ kind: 'loading' })
        // One in-flight render per key: an inline preview and the dialog can
        // ask for the same page at the same time without starting two renders.
        let job = svgRenderJobs.get(cacheKey)
        if (job === undefined) {
          job = renderDiagramSvg(source)
          svgRenderJobs.set(cacheKey, job)
          const forget = () => {
            if (svgRenderJobs.get(cacheKey) === job) svgRenderJobs.delete(cacheKey)
          }
          job.then(forget, forget)
        }
        void job.then(
          result => {
            rememberRenderedSvg(cacheKey, result)
            if (active) setRendered({ kind: 'ready', ...result })
          },
          error => {
            console.error('[drawio] the diagram preview could not be rendered:', error)
            if (active) setRendered({ kind: 'failed' })
          },
        )
        return () => { active = false }
      }, [cacheKey, source])
      return rendered
    }

    /**
     * The pages of one preview document, or its loading/failure state. A ready
     * state keeps the complete source beside the split pages, so the toolbar's
     * download saves the whole `.drawio` document rather than just one page.
     */
    function useDiagramPages(xml, editorUrl) {
      const [pages, setPages] = React.useState({ kind: 'loading' })
      const source = typeof xml === 'string' ? xml : null
      const address = editorUrl ?? ''
      React.useEffect(() => {
        let active = true
        setPages({ kind: 'loading' })
        void (async () => {
          const documentXml = source ?? (await xmlOfEditorUrl(address))
          if (documentXml === null) throw new Error('drawio: no document in this link')
          return { pages: await pagesOfXml(documentXml), source: documentXml }
        })().then(
          result => { if (active) setPages({ kind: 'ready', pages: result.pages, source: result.source }) },
          () => { if (active) setPages({ kind: 'failed' }) },
        )
        return () => { active = false }
      }, [source, address])
      return pages
    }

    // Outlined glyphs are drawn rather than taken from a font: a caret or a
    // diagonal arrow thins out and drifts off-baseline as soon as the browser
    // substitutes another face. One 14px box, one 1.4px stroke, and
    // `currentColor`, so a glyph follows whatever state its button is in.
    function SvgIcon({ children, size = 14, viewBox = '0 0 14 14' }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
          style: { display: 'block' },
        },
        children,
      )
    }

    // A down arrow into a tray: the drawing goes down into a file. The format
    // belongs in the title and accessible name, not in a 16px mark; the same
    // glyph serves the toolbar button and the ⋯ menu's download row.
    const DownloadIcon = () =>
      h(
        SvgIcon,
        { size: 16 },
        h('path', { d: 'M7 2.45 V8.45' }),
        h('path', { d: 'M4.1 5.95 L7 8.45 L9.9 5.95' }),
        h('path', { d: 'M3 10.15 V11.55 H11 V10.15' }),
      )

    // The steppers are drawn like everything else in this bar: a font glyph for
    // "−" or "‹" changes size and weight with the interface font, and next to
    // the drawn icons it looked borrowed.
    const ChevronLeft = () => h(SvgIcon, { size: 16 }, h('path', { d: 'M8.7 2.7 L4.4 7 L8.7 11.3' }))
    const ChevronRight = () => h(SvgIcon, { size: 16 }, h('path', { d: 'M5.3 2.7 L9.6 7 L5.3 11.3' }))
    const MinusIcon = () => h(SvgIcon, { size: 16 }, h('path', { d: 'M2.6 7 H11.4' }))
    const PlusIcon = () =>
      h(SvgIcon, { size: 16 }, h('path', { d: 'M7 2.6 V11.4' }), h('path', { d: 'M2.6 7 H11.4' }))
    const EditIcon = () =>
      h(
        SvgIcon,
        { size: 14 },
        h('path', { d: 'M8.9 2.7 L11.3 5.1 L4.8 11.6 L2.2 12 L2.6 9.4 Z' }),
        h('path', { d: 'M7.8 3.8 L10.2 6.2' }),
      )

    // The Fit / 1:1 toggle draws the action it performs, not the state it is in.
    // A frame with its corners pulled in is what every viewer uses for "fit";
    // "1:1" has no such mark, so it is drawn — three glyphs are the one thing a
    // reader of this button already knows it means, and the tooltip spells it.
    const FitIcon = () =>
      h(
        SvgIcon,
        { size: 16 },
        h('path', { d: 'M2.5 5.1 V2.5 H5.1' }),
        h('path', { d: 'M8.9 2.5 H11.5 V5.1' }),
        h('path', { d: 'M2.5 8.9 V11.5 H5.1' }),
        h('path', { d: 'M8.9 11.5 H11.5 V8.9' }),
      )

    const ActualSizeIcon = () =>
      h(
        SvgIcon,
        { size: 16 },
        // "1:1" set in the interface font, not drawn by hand: at 16px the
        // letterforms a real font produces are the only ones that stay legible,
        // and a hand-drawn one reads as an arrow or a pause. `textLength` pins
        // the width, so a different system font cannot widen the mark.
        h(
          'text',
          {
            x: 7,
            // Baseline where the ink centres on 7, and weight 800 to meet the
            // 1.6px stroke of the marks beside it: at 700 the digits read
            // lighter than the ± they sit between, which is what made them look
            // small. The size moves with it a little; the ink stays inside the
            // bar's 8.6–9.6 band.
            y: 10.5,
            fontSize: 8.2,
            fontWeight: 800,
            textLength: 8.8,
            lengthAdjust: 'spacingAndGlyphs',
            textAnchor: 'middle',
            fontFamily: 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
            fill: 'currentColor',
            stroke: 'none',
          },
          '1:1',
        ),
      )

    const zoomStyles = {
      frame: {
        position: 'absolute',
        inset: 0,
        overflow: 'auto',
        cursor: 'grab',
        background: 'var(--dsw-alias-bg-layer-2)',
        // Touch gets native panning and pinch-zoom; the drag handler below is
        // for mouse/pen only. Previously `none` made the frame feel frozen.
        touchAction: 'pan-x pan-y pinch-zoom',
      },
      surface: { position: 'relative', margin: '12px auto' },
      // Centred under the drawing. It stays there at every zoom: the bar's
      // position is part of the surface, and a control that moves when the
      // user zooms reads as the surface answering something they did not ask.
      tools: {
        position: 'absolute',
        bottom: 8,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 6,
        zIndex: 2,
      },
      group: {
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: 2,
        borderRadius: 'calc(var(--dsw-radius-sm) + 2px)',
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l2)',
      },
      list: {
        position: 'absolute',
        bottom: 'calc(100% + 6px)',
        left: 0,
        minWidth: 128,
        maxWidth: 220,
        maxHeight: 240,
        overflowY: 'auto',
        padding: 4,
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm)',
        boxShadow: 'var(--dsw-elevation-prominent)',
        zIndex: 3,
      },
      listItem: {
        display: 'block',
        width: '100%',
        boxSizing: 'border-box',
        padding: '4px 8px',
        border: 'none',
        borderRadius: 4,
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
        lineHeight: 1.4,
        textAlign: 'left',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        cursor: 'pointer',
      },
      button: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        // 28px is the Host's own compact control size, and it is what lets a
        // 16px glyph sit in a square without crowding its border.
        minWidth: 28,
        height: 28,
        boxSizing: 'border-box',
        padding: '0 6px',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 12,
        lineHeight: 1,
        cursor: 'pointer',
      },
      // Borderless square icon button used in a card / panel row and for the
      // dialog close control: same 28px box and state surfaces as the host's
      // own icon buttons.
      plainButton: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 28,
        height: 28,
        boxSizing: 'border-box',
        padding: 0,
        border: 0,
        borderRadius: 'var(--dsw-radius-sm)',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        font: 'inherit',
        fontSize: 12,
        lineHeight: 1,
        cursor: 'pointer',
        flex: 'none',
      },
    }

    /**
     * One control in a zoom or export group.
     *
     * Hover, press and focus live in React state because these components carry
     * inline styles, and a stylesheet injected by a plugin would need a
     * namespace and a teardown of its own. The ring is conditional on
     * `:focus-visible`, read at the moment focus lands: a pointer click then
     * gets hover feedback only, while Tab still paints a ring.
     */
    function ToolButton({ label, title, onClick, children, style, buttonRef, anchorRef, plain = false, ref, ...rest }) {
      const [hovered, setHovered] = React.useState(false)
      const [pressed, setPressed] = React.useState(false)
      const [ring, setRing] = React.useState(false)
      const disabled = rest.disabled === true
      // Menu anchors through `anchorRef` (a plain prop); explicit buttonRef and
      // a React 19 ref prop are forwarded to the real button element as well.
      const assignRef = node => {
        for (const target of [buttonRef, anchorRef, ref]) {
          if (typeof target === 'function') target(node)
          else if (target !== null && typeof target === 'object') target.current = node
        }
      }
      const state = disabled ? null : pressed
        ? { background: 'var(--dsw-alias-interactive-bg-active)', color: 'var(--dsw-alias-label-primary)' }
        : hovered
          ? { background: 'var(--dsw-alias-interactive-bg-hover)', color: 'var(--dsw-alias-label-primary)' }
          : null
      return h(
        'button',
        {
          ...rest,
          ref: assignRef,
          type: 'button',
          title: title === undefined ? label : title,
          'aria-label': label,
          onClick,
          onPointerEnter: () => { if (!disabled) setHovered(true) },
          onPointerLeave: () => {
            setHovered(false)
            setPressed(false)
          },
          onPointerDown: event => { if (!disabled && event.button === 0) setPressed(true) },
          onPointerUp: () => setPressed(false),
          onPointerCancel: () => setPressed(false),
          onFocus: event => {
            // A browser without `:focus-visible` throws on the selector; the
            // ring is painted anyway so the control stays reachable by keyboard.
            try {
              setRing(event.currentTarget.matches(':focus-visible'))
            } catch {
              setRing(true)
            }
          },
          onBlur: () => setRing(false),
          style: {
            ...(plain ? zoomStyles.plainButton : zoomStyles.button),
            // The browser's own ring is a fuzzy halo on a 26px control; the
            // token ring below replaces it, and only while it is warranted.
            outline: 'none',
            ...state,
            ...(disabled ? { opacity: 0.45, cursor: 'default' } : null),
            ...(ring
              ? {
                  outline: '2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary))',
                  outlineOffset: -2,
                }
              : null),
            ...style,
          },
        },
        children,
      )
    }

    /**
     * Arrow / Page / Home / End panning for a scrollable canvas. Returns true
     * when the key was handled (and its default prevented).
     */
    function panCanvasForKey(canvas, event) {
      if (canvas === null || canvas === undefined || event.altKey || event.ctrlKey || event.metaKey) return false
      const step = event.shiftKey ? 180 : 48
      const page = Math.max(48, Math.round(canvas.clientHeight * 0.9))
      const moves = {
        ArrowLeft: [-step, 0], ArrowRight: [step, 0],
        ArrowUp: [0, -step], ArrowDown: [0, step],
        PageUp: [0, -page], PageDown: [0, page],
        Home: [-1e9, -1e9], End: [1e9, 1e9],
      }
      const move = moves[event.key]
      if (move === undefined) return false
      event.preventDefault()
      canvas.scrollLeft += move[0]
      canvas.scrollTop += move[1]
      return true
    }

    /**
     * The rendered document in a scrollable surface the user zooms and pans.
     *
     * The surface is sized document × scale, so the scroll range covers every
     * pixel of the drawing: the frame is the only clipper, and its scrollbars
     * reach both ends. A zoom keeps the point under the pointer steady, and the
     * Fit / 1:1 button alternates between the whole drawing and its real pixel
     * size — 1:1 is the stage scale inverted, since the surface scales an SVG
     * the viewer already drew for its stage.
     */
    function ZoomSurface({ rendered, style, labels, pagerInfo, download, onEdit }) {
      const frameRef = React.useRef(null)
      const surfaceRef = React.useRef(null)
      const viewRef = React.useRef({
        scale: 1,
        width: rendered.width,
        height: rendered.height,
        // 'fit' and 'actual' are the two presets the button alternates between;
        // a wheel or the ∓ buttons leave it 'free', where the button offers Fit.
        mode: 'fit',
        fitScale: 1,
        actualScale: rendered.oneToOne ?? 1,
      })
      const [mode, setMode] = React.useState('fit')

      const apply = React.useCallback((next, anchor) => {
        const frame = frameRef.current
        const surface = surfaceRef.current
        if (frame === null || surface === null) return
        const view = viewRef.current
        const box = frame.getBoundingClientRect()
        const point = anchor === undefined ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : anchor
        const held = {
          x: (point.x - box.left + frame.scrollLeft) / view.scale,
          y: (point.y - box.top + frame.scrollTop) / view.scale,
        }
        const scale = Math.min(8, Math.max(0.05, next))
        view.scale = scale
        surface.style.width = view.width * scale + 'px'
        surface.style.height = view.height * scale + 'px'
        const svg = surface.firstElementChild
        if (svg !== null) svg.style.transform = 'scale(' + scale + ')'
        frame.scrollLeft = held.x * scale - (point.x - box.left)
        frame.scrollTop = held.y * scale - (point.y - box.top)
      }, [])

      const fit = React.useCallback(() => {
        const frame = frameRef.current
        if (frame === null) return
        const view = viewRef.current
        view.mode = 'fit'
        setMode('fit')
        // The 24px is the surface's own gutter; TOOLBAR_CLEARANCE is the
        // floating toolbar's band at the bottom (it would otherwise cover the
        // last rows of a height-limited drawing).
        const width = Math.max(32, frame.clientWidth - 24)
        const height = Math.max(32, frame.clientHeight - 24 - TOOLBAR_CLEARANCE)
        view.fitScale = Math.min(width / view.width, height / view.height)
        apply(view.fitScale)
        frame.scrollLeft = 0
        frame.scrollTop = 0
      }, [apply])

      const actual = React.useCallback(() => {
        const frame = frameRef.current
        if (frame === null) return
        const view = viewRef.current
        view.mode = 'actual'
        setMode('actual')
        apply(view.actualScale)
        // The real-size view starts at the drawing's top-left corner, which is
        // the corner a reader checks first.
        frame.scrollLeft = 0
        frame.scrollTop = 0
      }, [apply])

      const zoomBy = React.useCallback(factor => {
        viewRef.current.mode = 'free'
        setMode('free')
        apply(viewRef.current.scale * factor)
      }, [apply])

      React.useEffect(() => {
        const surface = surfaceRef.current
        if (surface === null) return undefined
        const view = viewRef.current
        view.width = rendered.width
        view.height = rendered.height
        view.scale = 1
        view.actualScale = rendered.oneToOne ?? 1
        surface.innerHTML = ''
        surface.appendChild(rendered.svg.cloneNode(true))
        fit()
        if (typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(() => { if (viewRef.current.mode === 'fit') fit() })
        observer.observe(surface.parentElement)
        return () => observer.disconnect()
      }, [rendered, fit])

      // A wheel over the diagram zooms it rather than scrolling the page: the
      // surface is the canvas, and panning stays on drag and the scrollbars.
      // The delta is applied proportionally, so a trackpad's small steps stay
      // smooth while a mouse notch moves about a fifth. The listener must be
      // non-passive — React installs its own as passive. Two gestures are handed
      // back to the surrounding scroller instead of being trapped: a wheel at a
      // zoom limit, and scrolling down once the whole drawing is in view, which
      // is the card's usual state and would otherwise hold the conversation
      // still under the pointer.
      React.useEffect(() => {
        const frame = frameRef.current
        if (frame === null) return undefined
        const onWheel = event => {
          const delta = event.deltaMode === 1
            ? event.deltaY * 16
            : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY
          if (delta === 0) return
          const view = viewRef.current
          const current = view.scale
          const next = Math.min(8, Math.max(0.05, current * Math.exp(-delta * 0.0018)))
          if (next === current) return
          if (delta > 0 && current <= (view.fitScale ?? 0) + 0.001) return
          event.preventDefault()
          view.mode = 'free'
          setMode('free')
          apply(next, { x: event.clientX, y: event.clientY })
        }
        frame.addEventListener('wheel', onWheel, { passive: false })
        return () => frame.removeEventListener('wheel', onWheel)
      }, [apply])

      const drag = React.useRef(null)
      const pagerRef = React.useRef(null)
      const pagerButtonRef = React.useRef(null)
      const [listOpen, setListOpen] = React.useState(false)
      const pageIndex = pagerInfo === null || pagerInfo === undefined ? -1 : pagerInfo.index

      // The list closes on a click anywhere else and on Escape, and it collapses
      // when the page moves under it, so it never describes a page already gone.
      React.useEffect(() => {
        if (!listOpen) return undefined
        const onPointerDown = event => {
          const node = pagerRef.current
          if (node !== null && !node.contains(event.target)) setListOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
        }
      }, [listOpen])
      React.useEffect(() => {
        if (!listOpen) return
        const node = pagerRef.current
        if (node === null) return
        const selected = node.querySelector('button[role="option"][aria-selected="true"]')
          ?? node.querySelector('button[role="option"]')
        if (selected !== null) selected.focus()
      }, [listOpen])
      React.useEffect(() => { setListOpen(false) }, [pageIndex])

      const onPointerDown = event => {
        const frame = frameRef.current
        if (frame === null || event.button !== 0 || event.pointerType === 'touch') return
        drag.current = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop }
        if (typeof frame.setPointerCapture === 'function') frame.setPointerCapture(event.pointerId)
        frame.style.cursor = 'grabbing'
      }
      const onPointerMove = event => {
        const frame = frameRef.current
        const held = drag.current
        if (frame === null || held === null) return
        frame.scrollLeft = held.left - (event.clientX - held.x)
        frame.scrollTop = held.top - (event.clientY - held.y)
      }
      const endDrag = event => {
        const frame = frameRef.current
        drag.current = null
        if (frame === null) return
        if (typeof frame.hasPointerCapture === 'function' && frame.hasPointerCapture(event.pointerId)) {
          frame.releasePointerCapture(event.pointerId)
        }
        frame.style.cursor = 'grab'
      }

      // Keyboard reading: at 1:1 or zoomed, the canvas frame is focusable and
      // arrows / Page keys / Home / End pan it, so zoomed content is reachable
      // without a pointer.
      const onFrameKeyDown = event => {
        const frame = frameRef.current
        if (frame !== null) panCanvasForKey(frame, event)
      }

      // A caret inside the page control, drawn here rather than taken from the
      // player's own icons: at 8px a font glyph thins out or drifts off-centre.
      const caret = h(
        'svg',
        { width: 8, height: 8, viewBox: '0 0 8 8', 'aria-hidden': true, focusable: 'false', style: { display: 'block' } },
        h('path', {
          d: 'M1.5 3 L4 5.5 L6.5 3',
          fill: 'none',
          stroke: 'currentColor',
          // The icons share one 1.6px stroke because they share one 16px box.
          // This caret is not one of them: it sits inside a 12px text control
          // and is sized to that text's stroke, not to the bar's.
          strokeWidth: 1.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )

      // The middle control is one button for the two preset views: at Fit it
      // offers the drawing's real pixel size, anywhere else it offers Fit back.
      const toggleLabel = mode === 'fit' ? labels.actualSize() : labels.fit()
      const toggle = () => {
        if (viewRef.current.mode === 'fit') actual()
        else fit()
      }
      const onPagerKeyDown = event => {
        if (!listOpen) return
        const trigger = pagerButtonRef.current
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setListOpen(false)
          if (trigger !== null) trigger.focus()
          return
        }
        if (event.key === 'Tab') {
          // Close the list, put focus on the trigger synchronously and let the
          // browser's default Tab advance from there (no swallowed key press).
          setListOpen(false)
          if (trigger !== null) trigger.focus()
          return
        }
        const node = pagerRef.current
        if (node === null) return
        const options = Array.from(node.querySelectorAll('button[role="option"]'))
        if (options.length === 0) return
        const current = options.indexOf(document.activeElement)
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          let next = current
          if (event.key === 'Home') next = 0
          else if (event.key === 'End') next = options.length - 1
          else if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % options.length
          else next = current < 0 ? options.length - 1 : (current - 1 + options.length) % options.length
          options[next].focus()
        }
      }

      // A one-page document has nothing to page: the control appears only when
      // the file holds more than one page, so a single-page preview stays bare.
      // The count itself is the third control — a narrow pane cannot afford a
      // second entry point next to two steppers that already do the same thing.
      const pager = pagerInfo === null || pagerInfo === undefined
        ? null
        : h('div', { ref: pagerRef, style: { ...zoomStyles.group, position: 'relative' }, onKeyDown: onPagerKeyDown },
            h(ToolButton, {
              label: labels.prevPage(),
              onClick: pagerInfo.prev,
              disabled: typeof pagerInfo.prev !== 'function',
              style: { padding: 0 },
            }, h(ChevronLeft, {})),
            h(
              ToolButton,
              {
                label: labels.pageOf ? labels.pageOf(pagerInfo.index + 1, pagerInfo.total) : labels.pages(),
                'aria-haspopup': 'listbox',
                'aria-expanded': listOpen,
                buttonRef: pagerButtonRef,
                onClick: () => setListOpen(value => !value),
                style: { gap: 3, padding: '0 5px' },
              },
              h('span', null, (pagerInfo.index + 1) + '/' + pagerInfo.total),
              caret,
            ),
            h(ToolButton, {
              label: labels.nextPage(),
              onClick: pagerInfo.next,
              disabled: typeof pagerInfo.next !== 'function',
              style: { padding: 0 },
            }, h(ChevronRight, {})),
            listOpen
              ? h(
                  'div',
                  { style: zoomStyles.list, role: 'listbox', 'aria-label': labels.pages() },
                  pagerInfo.items.map((name, position) =>
                    h(
                      'button',
                      {
                        key: position,
                        type: 'button',
                        role: 'option',
                        'aria-selected': position === pagerInfo.index,
                        onClick: () => {
                          setListOpen(false)
                          pagerInfo.go(position)
                          const trigger = pagerButtonRef.current
                          if (trigger !== null) trigger.focus()
                        },
                        style: {
                          ...zoomStyles.listItem,
                          background: position === pagerInfo.index
                            ? 'var(--dsw-alias-interactive-bg-hover)'
                            : 'transparent',
                        },
                      },
                      (position + 1) + '. ' + (name === '' ? labels.pages() + ' ' + (position + 1) : name),
                    ),
                  ),
                )
              : null,
          )

      // The toolbar's download is the same action as the ⋯ menu's: the whole
      // original .drawio document for a document preview, or the Mermaid
      // source when a #create= link has no document of its own.
      const downloadReady = download !== undefined && download !== null && download.state === 'ready'
      const downloadLabel = download !== undefined && download !== null && download.create
        ? labels.downloadSource()
        : labels.download()
      const downloadTools = h('div', { style: zoomStyles.group },
        h(
          ToolButton,
          {
            label: downloadLabel,
            onClick: () => { if (downloadReady) download.run() },
            disabled: !downloadReady,
            style: { padding: 0, ...(downloadReady ? null : { opacity: 0.45, cursor: 'default' }) },
          },
          h(DownloadIcon, {}),
        ),
      )
      const editTools = typeof onEdit !== 'function'
        ? null
        : h(
            'div',
            { style: zoomStyles.group },
            h(
              ToolButton,
              {
                label: labels.onlineEdit(),
                title: labels.onlineEditHint(),
                onClick: onEdit,
                style: {
                  gap: 5,
                  padding: '0 8px',
                  fontWeight: 600,
                  background: 'var(--dsw-alias-brand-primary)',
                  borderColor: 'var(--dsw-alias-brand-primary)',
                  color: '#FFFFFF',
                },
              },
              h(EditIcon, {}),
              h('span', null, labels.onlineEdit()),
            ),
          )
      const pageVoice = pagerInfo === null || pagerInfo === undefined
        ? ''
        : (labels.pageOf ? labels.pageOf(pagerInfo.index + 1, pagerInfo.total) : '') +
          (pagerInfo.items[pagerInfo.index] ? ' — ' + pagerInfo.items[pagerInfo.index] : '')

      return h(
        'div',
        { style: { position: 'relative', ...style } },
        h(
          'div',
          {
            ref: frameRef,
            style: zoomStyles.frame,
            tabIndex: 0,
            role: 'group',
            'aria-label': labels.canvas ? labels.canvas() : undefined,
            onKeyDown: onFrameKeyDown,
            onPointerDown,
            onPointerMove,
            onPointerUp: endDrag,
            onPointerCancel: endDrag,
            onPointerLeave: event => { if (drag.current !== null) endDrag(event) },
          },
          h('div', { ref: surfaceRef, style: zoomStyles.surface }),
        ),
        h('div', { style: zoomStyles.tools },
          editTools,
          pager,
          downloadTools,
          h('div', { style: zoomStyles.group },
            h(ToolButton, { label: labels.zoomOut(), onClick: () => zoomBy(1 / 1.25), style: { padding: 0 } }, h(MinusIcon, {})),
            h(
              ToolButton,
              { label: toggleLabel, onClick: toggle, style: { padding: 0 } },
              mode === 'fit' ? h(ActualSizeIcon, {}) : h(FitIcon, {}),
            ),
            h(ToolButton, { label: labels.zoomIn(), onClick: () => zoomBy(1.25), style: { padding: 0 } }, h(PlusIcon, {})),
          ),
        ),
        h('span', { role: 'status', 'aria-live': 'polite', style: styles.visuallyHidden }, pageVoice),
      )
    }

    // Indeterminate progress for waits with no measurable percentage. The
    // animation is the one thing that needs a stylesheet; it lives on a
    // <style> element inside the state component, so it disappears with it.
    const PROGRESS_STYLE =
      '.dsh-drawio-progress{animation:dsh-drawio-indeterminate 1.3s ease-in-out infinite}' +
      '@keyframes dsh-drawio-indeterminate{0%{transform:translateX(-100%)}50%{transform:translateX(120%)}100%{transform:translateX(300%)}}' +
      '@media (prefers-reduced-motion: reduce){.dsh-drawio-progress{animation:none;width:100%;opacity:.55}}'

    /** A live-announced loading state with a host-styled indeterminate bar. */
    function LoadingState({ text, style }) {
      return h(
        'div',
        { role: 'status', 'aria-live': 'polite', 'aria-busy': 'true', style: { ...styles.previewState, ...style } },
        h('style', null, PROGRESS_STYLE),
        h(
          'span',
          {
            'aria-hidden': true,
            style: {
              display: 'block',
              width: 'min(180px, 60%)',
              height: 3,
              borderRadius: 999,
              overflow: 'hidden',
              background: 'var(--dsw-alias-border-l1)',
            },
          },
          h('span', {
            className: 'dsh-drawio-progress',
            style: {
              display: 'block',
              width: '40%',
              height: '100%',
              borderRadius: 999,
              background: 'var(--dsw-alias-brand-primary)',
            },
          }),
        ),
        h('span', null, text),
      )
    }

    /**
     * One diagram preview: the same-page surface when the viewer script runs,
     * and the framed viewer when it does not (offline, or a policy that blocks
     * the script). The fallback keeps the previous behaviour rather than
     * leaving a hole where a diagram should be.
     */
    function DiagramView({ xml, editorUrl, title, labels, status, style, onRetry }) {
      // Three payloads reach this component: a document (a `.drawio` file, or a
      // `#R…` link), Mermaid source (`#create={"type":"mermaid"}`), and anything
      // else — CSV, above all — which only the viewer application can import.
      const desktop = useDesktopStatus()
      const online = useOnlineStatus()
      const [preferLocal, setPreferLocal] = React.useState(false)
      const [editing, setEditing] = React.useState(false)
      const payload = React.useMemo(() => payloadOf(editorUrl), [editorUrl])
      const mermaid = payload !== null && payload.kind === 'create' && payload.spec.type === 'mermaid'
        ? payload.spec
        : null
      const viewerUrl = typeof editorUrl === 'string' ? viewerUrlOf(editorUrl) : null
      const publicEditor = canOfferOnlineEditor(desktop, editorUrl)
      const selfRendered = typeof xml === 'string' || (payload !== null && payload.kind === 'document')
      const csv = payload !== null && payload.kind === 'create' && payload.spec.type === 'csv'
      // With Desktop, the installed engine renders. Without Desktop, every
      // payload this plugin produces has an in-process renderer: saved and
      // `#R` documents use the bundled viewer, Mermaid uses the bundled
      // Mermaid runtime, and CSV uses the local table. Keep all of them on
      // that path. Framing the public web viewer made its cold start (the
      // whole online editor, tens of seconds on a fresh cache) look like a
      // blank card, turn panel or Sidebar preview with no loading feedback.
      // Only an unknown `#create` payload still falls back to the online
      // viewer when there is no Desktop and no local renderer for it.
      const remoteMode = desktop !== null && desktop.available === false && online &&
        !preferLocal && publicEditor && viewerUrl !== null &&
        !selfRendered && mermaid === null && !csv
      const localMode = desktop !== null && !remoteMode
      const localXml = localMode && selfRendered ? xml : null
      const mermaidRendered = useMermaidSvg(localMode ? mermaid : null)
      const pages = useDiagramPages(localXml, localMode && selfRendered ? editorUrl : '')
      // The toolbar downloads the document the preview was built from: the
      // supplied file XML when there is one, otherwise the complete source the
      // pages were split out of. A Mermaid link has no document, so its hook
      // reads the original source instead.
      const downloadXml = typeof xml === 'string' ? xml : pages.kind === 'ready' ? pages.source : undefined
      const download = useDiagramDownload(localMode ? editorUrl : null, downloadXml)
      // The official online editor is an on-demand editing surface for the
      // no-Desktop online path only. A custom/self-hosted base URL is never
      // silently sent to the public embed origin.
      const createSource = useCreateSource(editorUrl)
      let editPayload = null
      if (desktop !== null && desktop.available === false && publicEditor) {
        if (mermaid !== null && createSource !== null && createSource !== undefined && createSource.type === 'mermaid') {
          editPayload = { kind: 'descriptor', format: 'mermaid', data: createSource.text }
        } else if (csv && createSource !== null && createSource !== undefined && createSource.type === 'csv') {
          editPayload = { kind: 'descriptor', format: 'csv', data: createSource.text }
        } else if (typeof downloadXml === 'string' && downloadXml.trim() !== '') {
          editPayload = { kind: 'document', xml: downloadXml }
        }
      }
      const editorLayer = editing && editPayload !== null
        ? h(OnlineEditorDialog, {
            payload: editPayload,
            title,
            editorUrl,
            labels,
            onClose: () => setEditing(false),
          })
        : null
      const [index, setIndex] = React.useState(0)
      const total = pages.kind === 'ready' ? pages.pages.length : 0
      const settled = total > 0 ? Math.min(index, total - 1) : 0
      const page = total > 0 ? pages.pages[settled] : null
      const rendered = useDiagramSvg(page === null ? null : page.xml, desktop === null ? null : desktop.available)
      // A new document starts at its first page rather than at the old index.
      React.useEffect(() => { setIndex(0) }, [pages])
      if (desktop === null) {
        return h(LoadingState, { text: status.loading, style })
      }
      if (remoteMode) {
        return h(WebPreview, {
          viewerUrl,
          editorUrl,
          title,
          labels,
          style,
          onLocalPreview: () => setPreferLocal(true),
        })
      }
      if (localMode && payload !== null && payload.kind === 'create' && payload.spec.type === 'csv') {
        return h(
          React.Fragment,
          null,
          h(CsvFallback, {
            editorUrl,
            labels,
            style,
            source: createSource,
            onEdit: editPayload === null ? undefined : () => setEditing(true),
          }),
          editorLayer,
        )
      }
      const active = mermaid === null ? rendered : mermaidRendered
      if (active.kind === 'ready') {
        return h(
          React.Fragment,
          null,
          h(ZoomSurface, {
            rendered: active,
            style,
            labels,
            download,
            onEdit: editPayload === null ? undefined : () => setEditing(true),
            // A Mermaid diagram is one drawing: it has no pages to page through.
            pagerInfo: mermaid === null && total > 1
                ? {
                    index: settled,
                    total,
                    items: pages.pages.map(entry => entry.name ?? ''),
                    prev: settled > 0 ? () => setIndex(settled - 1) : null,
                    next: settled < total - 1 ? () => setIndex(settled + 1) : null,
                    go: position => setIndex(position),
                  }
              : null,
          }),
          editorLayer,
        )
      }
      // A document that produced no page, or one that failed to render, is a
      // failure rather than a slow load: without this the preview would sit on
      // the loading line forever, because no page ever reaches the renderer.
      const failed = mermaid === null
        ? !selfRendered || pages.kind === 'failed' || rendered.kind === 'failed'
        : mermaidRendered.kind === 'failed'
      if (failed) {
        // The final failure state is always explicit. In particular, never
        // replace a failed local preview with a silent external viewer frame:
        // that made an offline/error state look like a blank white page.
        const actions = []
        if (typeof onRetry === 'function') {
          actions.push(h('button', { key: 'retry', type: 'button', onClick: onRetry, style: styles.inlineButton }, labels.retry ? labels.retry() : 'Retry'))
        }
        if (editPayload !== null) {
          actions.push(h('button', { key: 'edit', type: 'button', onClick: () => setEditing(true), style: styles.inlineButton }, labels.onlineEdit()))
        }
        if (typeof editorUrl === 'string' && editorUrl !== '' && online) {
          actions.push(h('a', { key: 'web', href: editorUrl, target: '_blank', rel: 'noopener noreferrer', style: styles.inlineButton }, labels.edit()))
        }
        return h(
          React.Fragment,
          null,
          h(
            'div',
            { role: 'alert', style: { ...styles.previewState, ...style } },
            h('span', null, status.failed),
            actions.length > 0
              ? h('span', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14 } }, actions)
              : null,
          ),
          editorLayer,
        )
      }
      return h(LoadingState, { text: status.loading, style })
    }

    /**
     * A framed draw.io viewer that survives a resized slot.
     *
     * The viewer fits the page exactly once, when its frame first gets a
     * measurable box, and never re-fits: `lightboxFit()` runs on the container's
     * first 0 -> non-zero layout, and the viewer's own resize path returns early
     * for viewer graphs. A frame mounted at a box that later changes width or
     * height therefore keeps the old scale; the oversized canvas is centred and
     * the page's left edge falls outside the frame. The dialog already avoided
     * this by holding the frame back until its slot had a size and reloading it
     * when the slot changed; the card, the turn panel and the Sidebar preview
     * need the same treatment, so they share this component.
     *
     * `style` sizes the measured slot (the frame fills it). The iframe mounts
     * only when that slot is at least 2px in both directions, and a later size
     * change replaces it after a short settle, so the viewer runs its one-shot
     * fit against the box it will actually have. The 12px left inset cancels
     * the 10px shift draw.io's own diagram container adds, so a zoomed view can
     * still be scrolled far enough to show the page's left edge.
     */
    function FittedFrame({ src, title, style, loading, ...frameProps }) {
      const slot = React.useRef(null)
      const [measured, setMeasured] = React.useState(false)
      const [generation, setGeneration] = React.useState(0)

      React.useEffect(() => {
        const node = slot.current
        if (node === null) return undefined
        let size = null
        let timer
        const settle = next => {
          if (size === null) {
            size = next
            setMeasured(true)
            return
          }
          if (Math.abs(next.width - size.width) < 2 && Math.abs(next.height - size.height) < 2) return
          size = next
          clearTimeout(timer)
          // A splitter drag changes the box on every frame; rebuild the frame
          // once it comes to rest instead of restarting the viewer throughout.
          timer = setTimeout(() => setGeneration(value => value + 1), 250)
        }
        if (typeof ResizeObserver === 'function') {
          // The observer reports the current box once on observe(), so a slot
          // that is already laid out mounts the frame on the next callback.
          const observer = new ResizeObserver(() => {
            const rect = node.getBoundingClientRect()
            if (rect.width < 2 || rect.height < 2) return
            settle(rect)
          })
          observer.observe(node)
          return () => {
            clearTimeout(timer)
            observer.disconnect()
          }
        }
        // No ResizeObserver: mount as soon as the box has a size, but a later
        // resize cannot rebuild the frame.
        const measure = () => {
          const next = node.getBoundingClientRect()
          if (next.width < 2 || next.height < 2) return false
          settle(next)
          return true
        }
        if (measure()) return undefined
        const schedule = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : callback => setTimeout(callback, 16)
        let handle = schedule(function poll() { if (!measure()) handle = schedule(poll) })
        return () => clearTimeout(handle)
      }, [])

      return h(
        'div',
        {
          ref: slot,
          style: {
            position: 'relative',
            width: '100%',
            boxSizing: 'border-box',
            paddingLeft: 12,
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-layer-2)',
            ...style,
          },
        },
        measured
          ? h('iframe', {
              key: generation,
              src,
              title,
              loading,
              ...frameProps,
              style: { display: 'block', width: '100%', height: '100%', border: 'none' },
            })
          : null,
      )
    }

    /**
     * Legacy path for an unknown #create payload the plugin cannot load into
     * the official embed editor or render locally. Known payloads never use a
     * remote read-only viewer: they render locally and offer the on-demand
     * embed editor instead. The local button lets a user leave this legacy
     * surface for the bundled renderer as well.
     */
    function WebPreview({ viewerUrl, editorUrl, title, labels, style, onLocalPreview }) {
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', minHeight: 240, ...style } },
        h(
          'div',
          { style: { flex: 1, minHeight: 0, position: 'relative' } },
          h(FittedFrame, { src: viewerUrl, title, ...FRAME_PROPS, style: { flex: 1, minHeight: 0 } }),
        ),
        h(
          'div',
          { style: styles.fallbackLine },
          h('span', null, labels.webPreview()),
          h('a', { href: editorUrl, target: '_blank', rel: 'noreferrer', style: styles.link }, labels.edit()),
          h('button', { type: 'button', style: styles.inlineButton, onClick: onLocalPreview }, labels.localPreview()),
        ),
      )
    }

    function parseCsvRows(text) {
      const rows = []
      let row = []
      let field = ''
      let quoted = false
      const source = String(text)
      for (let index = 0; index < source.length; index += 1) {
        const character = source[index]
        if (quoted) {
          if (character === '"') {
            if (source[index + 1] === '"') {
              field += '"'
              index += 1
            } else {
              quoted = false
            }
          } else {
            field += character
          }
        } else if (character === '"') {
          quoted = true
        } else if (character === ',') {
          row.push(field)
          field = ''
        } else if (character === '\n' || character === '\r') {
          if (character === '\r' && source[index + 1] === '\n') index += 1
          row.push(field)
          field = ''
          if (row.some(cell => cell !== '')) rows.push(row)
          row = []
        } else {
          field += character
        }
      }
      row.push(field)
      if (row.some(cell => cell !== '')) rows.push(row)
      return rows
    }

    /** The offline last resort for a CSV create link: a simple local table. */
    function CsvFallback({ editorUrl, labels, style, source, onEdit }) {
      if (source === undefined) {
        return h('p', { style: { ...styles.previewLine, minHeight: 120 } }, labels.loading())
      }
      if (source === null || source.extension !== 'csv') {
        return h('p', { style: styles.previewLine }, labels.failed())
      }
      const rows = parseCsvRows(source.text)
        .filter(row => row.length > 0 && !/^#/.test(row[0] ?? ''))
        .slice(0, 80)
        .map(row => row.slice(0, 12))
      if (rows.length === 0) return h('p', { style: styles.previewLine }, labels.failed())
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', minHeight: 240, ...style } },
        h(
          'div',
          { style: { ...styles.fallbackLine, justifyContent: 'space-between' } },
          h('span', null, labels.csvPreview()),
          typeof onEdit === 'function'
            ? h(
                ToolButton,
                {
                  label: labels.onlineEdit(),
                  title: labels.onlineEditHint(),
                  onClick: onEdit,
                  style: { ...editorStyles.primaryButton, height: 28, minHeight: 28, padding: '0 10px', fontSize: 12 },
                },
                h(EditIcon, {}),
                h('span', null, labels.onlineEdit()),
              )
            : null,
        ),
        h(
          'div',
          { style: { flex: 1, minHeight: 0, overflow: 'auto', padding: 12 } },
          h(
            'table',
            { style: { borderCollapse: 'collapse', fontSize: 12, color: 'var(--dsw-alias-label-primary)' } },
            h(
              'tbody',
              null,
              rows.map((row, rowIndex) =>
                h(
                  'tr',
                  { key: rowIndex },
                  row.map((cell, cellIndex) =>
                    h(
                      'td',
                      {
                        key: cellIndex,
                        style: {
                          border: '1px solid var(--dsw-alias-border-l1)',
                          padding: '4px 6px',
                          background: rowIndex === 0 ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                          fontWeight: rowIndex === 0 ? 600 : 400,
                          whiteSpace: 'pre-wrap',
                          verticalAlign: 'top',
                          maxWidth: 260,
                        },
                      },
                      cell,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      )
    }

    function downloadText(name, text, type) {
      const blob = new Blob([text], { type })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.rel = 'noopener'
      link.click()
      link.remove()
      // The click starts the download; the blob can go shortly after.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    /** The document behind a card, as a .drawio file the user can open. */
    function downloadXmlFile(name, xml) {
      downloadText(name, xml, 'application/xml;charset=utf-8')
    }

    /** One inflate per card, shared by its download and desktop actions. */
    function useDocumentXml(editorUrl) {
      const [xml, setXml] = React.useState(undefined)
      React.useEffect(() => {
        if (typeof editorUrl !== 'string') {
          setXml(null)
          return
        }
        setXml(undefined)
        let active = true
        void xmlOfEditorUrl(editorUrl).then(
          value => { if (active) setXml(value) },
          () => { if (active) setXml(null) },
        )
        return () => { active = false }
      }, [editorUrl])
      return xml
    }

    /** The source behind a Mermaid or CSV `create=` link, or null. */
    function useCreateSource(editorUrl) {
      const [source, setSource] = React.useState(undefined)
      React.useEffect(() => {
        const payload = payloadOf(editorUrl)
        if (payload === null || payload.kind !== 'create') {
          setSource(null)
          return
        }
        setSource(undefined)
        let active = true
        void createSourceOf(payload.spec).then(
          value => { if (active) setSource(value) },
          () => { if (active) setSource(null) },
        )
        return () => { active = false }
      }, [editorUrl])
      return source
    }

    function useDesktopStatus() {
      // A resolved answer is the initial state, so a remount does not start from
      // "unknown": only the first mount in a page waits for the Host.
      const [status, setStatus] = React.useState(desktopStatusValue ?? null)
      React.useEffect(() => {
        let active = true
        const update = () => {
          void refreshDesktopStatus().then(
            value => { if (active) setStatus(value) },
            () => { if (active) setStatus(normalizedDesktopStatus({ available: false })) },
          )
        }
        update()
        const onVisibility = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') update()
        }
        window.addEventListener('focus', update)
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        return () => {
          active = false
          window.removeEventListener('focus', update)
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [])
      return status
    }

    function useOnlineStatus() {
      const read = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)
      const [online, setOnline] = React.useState(read)
      React.useEffect(() => {
        const update = () => setOnline(read())
        window.addEventListener('online', update)
        window.addEventListener('offline', update)
        update()
        return () => {
          window.removeEventListener('online', update)
          window.removeEventListener('offline', update)
        }
      }, [])
      return online
    }

    /**
     * The download behind one link. A `#R` document saves its inflated XML as
     * `.drawio`; a `#create=` link saves the Mermaid/CSV source it was built
     * from. `state` is "pending" while the fragment decodes, "none" when the
     * link carries nothing downloadable, and "ready" once `run` can save it.
     */
    function useDiagramDownload(editorUrl, xml) {
      const payload = payloadOf(editorUrl)
      const create = payload !== null && payload.kind === 'create'
      // The hook stays unconditional: for a link it does not own it settles on
      // null immediately.
      const source = useCreateSource(editorUrl)
      if (create) {
        if (source === undefined) return { create: true, state: 'pending' }
        if (source === null) return { create: true, state: 'none' }
        const type = source.extension === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8'
        return {
          create: true,
          state: 'ready',
          run: () => downloadText('diagram.' + source.extension, source.text, type),
        }
      }
      if (xml === undefined) return { create: false, state: 'pending' }
      if (xml === null) return { create: false, state: 'none' }
      return {
        create: false,
        state: 'ready',
        run: () => downloadXmlFile('diagram.drawio', xml),
      }
    }

    /**
     * Launch a document in draw.io Desktop through the Host. A successful POST
     * means the application was handed the file, so "opened" is a dispatch;
     * either result label shows briefly and then returns to idle.
     */
    function useOpenDesktopXml(xml) {
      const status = useDesktopStatus()
      const [phase, setPhase] = React.useState('idle')
      const [reason, setReason] = React.useState('')
      React.useEffect(() => {
        if (phase !== 'opened' && phase !== 'failed') return undefined
        const timer = setTimeout(() => setPhase('idle'), phase === 'opened' ? 1500 : 3000)
        return () => clearTimeout(timer)
      }, [phase])
      const available = status !== null && status.available === true && typeof xml === 'string'
      const open = React.useCallback(async () => {
        if (typeof xml !== 'string') return
        setPhase('opening')
        setReason('')
        try {
          const response = await fetch(HOST_OPEN, {
            method: 'POST',
            headers: { 'content-type': 'application/xml;charset=utf-8' },
            body: xml,
          })
          if (!response.ok) {
            let message = 'HTTP ' + response.status
            try {
              const body = await response.json()
              if (body !== null && typeof body.error === 'string') message = body.error
            } catch {
              // A non-JSON error body keeps the status code.
            }
            throw new Error(message)
          }
          setPhase('opened')
        } catch (error) {
          setReason(error instanceof Error ? error.message : String(error))
          setPhase('failed')
        }
      }, [xml])
      return { available, phase, reason, open }
    }

    function Header({ editorUrl, labels }) {
      return h(
        'div',
        { style: styles.head },
        h('span', null, labels.title()),
        editorUrl ? h(DiagramActionsMenu, { editorUrl, labels }) : null,
      )
    }

    // -------------------------------------------------------- tool row card --
    function DrawioCard(props) {
      const labels = labelsFor(props.t)
      const block = props && props.block
      if (props.phase !== 'result' || !block) {
        return h('div', { style: styles.card }, h(Header, { labels }), h('div', { style: styles.note }, labels.pending()))
      }
      if (block.isError) {
        const detail = textOf(block).trim().slice(0, 600)
        return h(
          'div',
          { style: styles.card },
          h(Header, { labels }),
          h('div', { style: styles.error }, detail || labels.failed()),
        )
      }
      const editorUrl = editorUrlOf(textOf(block))
      if (editorUrl === null) {
        return h('div', { style: styles.card }, h(Header, { labels }), h('div', { style: styles.note }, labels.noUrl()))
      }
      return h(
        'div',
        { style: styles.card },
        h(Header, { editorUrl, labels }),
        h(DiagramView, {
          editorUrl,
          title: labels.title(),
          labels,
          status: { loading: labels.pending(), failed: labels.failed() },
          style: { height: 340 },
        }),
      )
    }

    // ------------------------------------------------- turn-tail preview --
    // The row's controls use the shared outlined glyphs above: a caret and a
    // diagonal arrow thin out and drift off-baseline as soon as the browser
    // substitutes another face.
    const ChevronDown = () => h(SvgIcon, {}, h('path', { d: 'M3.5 5.5 L7 9 L10.5 5.5' }))
    const ChevronUp = () => h(SvgIcon, {}, h('path', { d: 'M3.5 8.5 L7 5 L10.5 8.5' }))
    // An arrow leaving its box: the destination is another application.
    const ExternalIcon = () =>
      h(
        SvgIcon,
        { size: 12 },
        h('path', { d: 'M5.5 2.5 H11.5 V8.5' }),
        h('path', { d: 'M11.5 2.5 L2.5 11.5' }),
      )
    // A titled window: the "View in window" entry is labelled and must not
    // reuse the corner-frame glyph the Fit control already owns.
    const WindowIcon = () =>
      h(
        SvgIcon,
        {},
        h('path', { d: 'M2.5 3.5 H11.5 V10.5 H2.5 Z' }),
        h('path', { d: 'M2.5 6 H11.5' }),
      )
    // The two open destinations are editors on different machines: a monitor
    // for the installed application, a globe for the web one. A word would not
    // fit a 14px column, and the row's text already names it.
    const MonitorIcon = () =>
      h(
        SvgIcon,
        {},
        h('path', { d: 'M2.5 3.5 H11.5 V9.5 H2.5 Z' }),
        h('path', { d: 'M7 9.5 V11.5' }),
        h('path', { d: 'M5.5 11.5 H8.5' }),
      )
    const GlobeIcon = () =>
      h(
        SvgIcon,
        {},
        h('path', { d: 'M7 2.5 A4.5 4.5 0 1 0 7 11.5 A4.5 4.5 0 1 0 7 2.5' }),
        h('path', { d: 'M2.5 7 H11.5' }),
        h('path', { d: 'M7 2.5 C4.6 4.3 4.6 9.7 7 11.5 C9.4 9.7 9.4 4.3 7 2.5' }),
      )
    // A launch that succeeded says so in place of the destination it just used,
    // so the confirmation costs no width in a row that is otherwise icon-only.
    const CheckIcon = () => h(SvgIcon, {}, h('path', { d: 'M3 7.5 L5.7 10.2 L11 4.6' }))
    const CloseIcon = () => h(SvgIcon, {}, h('path', { d: 'M3.5 3.5 L10.5 10.5' }), h('path', { d: 'M10.5 3.5 L3.5 10.5' }))
    // The Host conversation header's own `IconEllipsisOutlineRegular` geometry:
    // three 1px-radius dots at x = 3/8/13 in a 16px box. Drawn rather than
    // typed: a font ellipsis changes spacing and weight with the surrounding
    // face and stops reading as the same control.
    const MoreIcon = () =>
      h(
        SvgIcon,
        { size: 14, viewBox: '0 0 16 16' },
        h('circle', { cx: 3, cy: 8, r: 1, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 8, cy: 8, r: 1, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 13, cy: 8, r: 1, fill: 'currentColor', stroke: 'none' }),
      )

    // ---------------------------------------------------- modal layer --
    // One stack for every dialog this module can have open. Only the top layer
    // answers Escape/Tab, and the page scroll lock is reference-counted.
    const modalLayerStack = []
    let pageScrollLocks = 0
    let pageScrollSnapshot = null

    function lockPageScroll() {
      if (typeof document === 'undefined') return
      if (pageScrollLocks === 0) {
        pageScrollSnapshot = {
          body: document.body.style.overflow,
          root: document.documentElement.style.overflow,
        }
        document.body.style.overflow = 'hidden'
        document.documentElement.style.overflow = 'hidden'
      }
      pageScrollLocks += 1
    }

    function unlockPageScroll() {
      if (typeof document === 'undefined') return
      pageScrollLocks = Math.max(0, pageScrollLocks - 1)
      if (pageScrollLocks === 0 && pageScrollSnapshot !== null) {
        document.body.style.overflow = pageScrollSnapshot.body
        document.documentElement.style.overflow = pageScrollSnapshot.root
        pageScrollSnapshot = null
      }
    }

    function pushModalLayer(layer) {
      modalLayerStack.push(layer)
      if (modalLayerStack.length === 1) lockPageScroll()
    }

    function popModalLayer(layer) {
      const index = modalLayerStack.lastIndexOf(layer)
      if (index >= 0) modalLayerStack.splice(index, 1)
      if (modalLayerStack.length === 0) unlockPageScroll()
    }

    /** Whether the node (or an ancestor inside `boundary`) can scroll that way. */
    function canScrollWithin(node, boundary, deltaX, deltaY) {
      let element = node
      while (element !== null && element !== undefined) {
        if (element.nodeType === 1) {
          const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(element) : null
          const overflowY = style === null ? element.style.overflowY : style.overflowY
          const overflowX = style === null ? element.style.overflowX : style.overflowX
          if (deltaY !== 0 && (overflowY === 'auto' || overflowY === 'scroll') &&
            element.scrollHeight - element.clientHeight > 1) {
            if (deltaY > 0 && element.scrollTop + element.clientHeight < element.scrollHeight - 1) return true
            if (deltaY < 0 && element.scrollTop > 1) return true
          }
          if (deltaX !== 0 && (overflowX === 'auto' || overflowX === 'scroll') &&
            element.scrollWidth - element.clientWidth > 1) {
            if (deltaX > 0 && element.scrollLeft + element.clientWidth < element.scrollWidth - 1) return true
            if (deltaX < 0 && element.scrollLeft > 1) return true
          }
        }
        if (element === boundary) break
        element = element.parentElement
      }
      return false
    }

    const barStyles = {
      row: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 12px',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 10,
        background: 'var(--dsw-alias-bg-layer-1)',
        fontSize: 13,
        color: 'var(--dsw-alias-label-primary)',
      },
      dot: {
        width: 10,
        height: 10,
        borderRadius: 3,
        background: 'var(--dsw-alias-state-success-primary)',
        flex: 'none',
      },
      text: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 1 },
      subtitle: {
        fontSize: 11,
        color: 'var(--dsw-alias-label-secondary)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
      body: { borderTop: '1px solid var(--dsw-alias-border-l1)' },
      // The layer still spans the viewport so it blocks background clicks. Its
      // painted mask starts below the Desktop caption, matching the host modal
      // layer and leaving the native window controls on their own strip.
      scrim: {
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // `--dsh-frame-overlay-top` is the host's viewport inset: 60px on
        // Windows Desktop (40px caption + 20px), 68px on macOS, and 20px in
        // native fullscreen. Keeping the minimum at 24px matches host dialogs
        // and plain web shells, where the variable is absent.
        paddingTop: 'max(24px, var(--dsh-frame-overlay-top, 24px))',
        paddingRight: 'clamp(24px, 3vw, 64px)',
        paddingBottom: 'clamp(24px, 3vw, 64px)',
        paddingLeft: 'clamp(24px, 3vw, 64px)',
        overscrollBehavior: 'contain',
      },
      mask: {
        position: 'absolute',
        inset: 'var(--dsh-frame-chrome-top, 0px) 0 0',
        // Host modal mask: the alias mask plus the host blur token. The
        // fallbacks keep the previous flat mask on a host without either.
        background: 'var(--dsw-alias-bg-mask-1, var(--dsw-alias-bg-mask-3))',
        backdropFilter: 'var(--dsw-mask-blur, none)',
        WebkitBackdropFilter: 'var(--dsw-mask-blur, none)',
      },
      // The dialog is where a diagram is actually read, so it fills the padded
      // scrim. At 1920px that leaves roughly 58px at either side and below the
      // header while keeping its close control clear of the Desktop caption
      // buttons. 100% of the padded scrim also avoids the scrollbar overflow
      // that a 100vw calculation would introduce.
      modal: {
        position: 'relative',
        zIndex: 1,
        width: '100%',
        height: '100%',
        maxWidth: 2600,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--dsw-alias-bg-layer-2)',
        border: 0,
        borderRadius: 'var(--dsw-radius-panel, 12px)',
        boxShadow: 'var(--dsw-elevation-prominent)',
        overflow: 'hidden',
      },
      // Host Modal header proportions: an h2 at 16/24 in the primary label
      // colour over a 22/24/12 padding box, not the 12px card header.
      modalHead: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flex: 'none',
        padding: '20px 24px 12px',
      },
      modalTitle: {
        margin: 0,
        minWidth: 0,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        fontSize: 16,
        lineHeight: '24px',
        fontWeight: 500,
        color: 'var(--dsw-alias-label-primary)',
      },
    }

    // ------------------------------------------------- online editor dialog --
    const editorStyles = {
      scrim: { ...barStyles.scrim, zIndex: 2147483001 },
      modal: { ...barStyles.modal },
      head: { ...barStyles.modalHead, alignItems: 'flex-start', gap: 16 },
      titleWrap: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
      provider: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      providerDot: {
        width: 6,
        height: 6,
        borderRadius: 999,
        background: 'var(--dsw-alias-brand-primary)',
        flex: 'none',
      },
      body: {
        position: 'relative',
        flex: '1 1 auto',
        minHeight: 0,
        overflow: 'hidden',
        background: 'var(--dsw-alias-bg-layer-1)',
      },
      frame: {
        display: 'block',
        width: '100%',
        height: '100%',
        border: 0,
        background: 'var(--dsw-alias-bg-layer-1)',
      },
      layer: {
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        boxSizing: 'border-box',
        padding: 32,
        background: 'var(--dsw-alias-bg-layer-2)',
        textAlign: 'center',
      },
      layerText: {
        margin: 0,
        maxWidth: 640,
        fontSize: 13,
        lineHeight: '20px',
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'pre-wrap',
      },
      alertBadge: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 44,
        height: 44,
        borderRadius: 999,
        background: 'var(--dsw-alias-interactive-bg-active)',
        color: 'var(--dsw-alias-state-error-primary)',
        flex: 'none',
      },
      alertTitle: {
        margin: 0,
        maxWidth: 720,
        fontSize: 18,
        lineHeight: '26px',
        fontWeight: 600,
        color: 'var(--dsw-alias-label-primary)',
      },
      alertBody: {
        margin: 0,
        maxWidth: 640,
        fontSize: 13,
        lineHeight: '21px',
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'pre-wrap',
      },
      alertActions: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
      footer: {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        flex: 'none',
        padding: '12px 24px',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-2)',
      },
      status: {
        flex: '1 1 260px',
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 13,
        lineHeight: '20px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      dot: { width: 8, height: 8, borderRadius: 999, flex: 'none', background: 'var(--dsw-alias-border-l2)' },
      actions: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
      primaryButton: {
        height: 32,
        minHeight: 32,
        gap: 6,
        padding: '0 12px',
        fontSize: 13,
        fontWeight: 600,
        background: 'var(--dsw-alias-brand-primary)',
        borderColor: 'var(--dsw-alias-brand-primary)',
        color: '#FFFFFF',
      },
      secondaryButton: { height: 32, minHeight: 32, padding: '0 11px', fontSize: 13, whiteSpace: 'nowrap' },
      linkAction: {
        ...zoomStyles.button,
        height: 32,
        minHeight: 32,
        padding: '0 11px',
        fontSize: 13,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
      },
      confirmLayer: {
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        boxSizing: 'border-box',
        background: 'var(--dsw-alias-bg-mask-1, var(--dsw-alias-bg-mask-3))',
        backdropFilter: 'var(--dsw-mask-blur, none)',
        WebkitBackdropFilter: 'var(--dsw-mask-blur, none)',
      },
      confirmCard: {
        width: 'min(440px, 100%)',
        boxSizing: 'border-box',
        padding: 24,
        borderRadius: 'var(--dsw-radius-panel, 12px)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-layer-1)',
        boxShadow: 'var(--dsw-elevation-prominent)',
        color: 'var(--dsw-alias-label-primary)',
      },
      confirmTitle: { margin: 0, fontSize: 17, lineHeight: '25px', fontWeight: 600 },
      confirmBody: {
        margin: '8px 0 18px',
        fontSize: 13,
        lineHeight: '21px',
        color: 'var(--dsw-alias-label-secondary)',
      },
      confirmActions: { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
      discardButton: {
        height: 32,
        minHeight: 32,
        padding: '0 11px',
        fontSize: 13,
        color: 'var(--dsw-alias-state-error-primary)',
        borderColor: 'var(--dsw-alias-state-error-primary)',
      },
    }

    /**
     * The on-demand official embed editor. Only mounted after a user clicks
     * "在线编辑"; the local preview remains mounted underneath. The dialog owns
     * the complete recovery UI: offline, slow load, timeout, editor error,
     * export failure, and confirmation before discarding undownloaded edits.
     */
    function OnlineEditorDialog({ payload, title, editorUrl, labels, onClose, timing }) {
      const online = useOnlineStatus()
      const [state, dispatch] = React.useReducer(embedEditorReducer, online, embedInitialState)
      const [generation, setGeneration] = React.useState(0)
      const dialogRef = React.useRef(null)
      const confirmCardRef = React.useRef(null)
      const closeButtonRef = React.useRef(null)
      const keepEditingRef = React.useRef(null)
      const frameRef = React.useRef(null)
      const exportTimerRef = React.useRef(undefined)
      const pendingExportRef = React.useRef(false)
      const exportRequestRevisionRef = React.useRef(0)
      const revisionRef = React.useRef(0)
      const dirtyRef = React.useRef(false)
      const onCloseRef = React.useRef(onClose)
      const payloadRef = React.useRef(payload)
      const titleRef = React.useRef(title)
      const stateRef = React.useRef(state)
      const requestCloseRef = React.useRef(() => {})
      const titleId = 'drawio-editor-title-' + React.useId()
      const statusId = 'drawio-editor-status-' + React.useId()
      const confirmId = 'drawio-editor-confirm-' + React.useId()
      const slowAfterMs = timing !== null && timing !== undefined && Number.isFinite(timing.slowAfterMs) ? timing.slowAfterMs : EMBED_SLOW_AFTER_MS
      const readyTimeoutMs = timing !== null && timing !== undefined && Number.isFinite(timing.readyTimeoutMs) ? timing.readyTimeoutMs : EMBED_READY_TIMEOUT_MS
      const exportTimeoutMs = timing !== null && timing !== undefined && Number.isFinite(timing.exportTimeoutMs) ? timing.exportTimeoutMs : EMBED_EXPORT_TIMEOUT_MS
      onCloseRef.current = onClose
      payloadRef.current = payload
      titleRef.current = title
      stateRef.current = state

      const isOnlineNow = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)

      requestCloseRef.current = () => {
        if (dirtyRef.current || pendingExportRef.current) dispatch({ type: 'requestClose' })
        else onCloseRef.current()
      }

      // Keep nested modal layers honest: this dialog takes focus on mount,
      // returns it on unmount, traps Tab, and only the top layer handles Escape.
      React.useEffect(() => {
        const dialog = dialogRef.current
        const layer = {}
        const previouslyFocused = typeof document !== 'undefined' ? document.activeElement : null
        pushModalLayer(layer)
        if (closeButtonRef.current !== null) closeButtonRef.current.focus({ preventScroll: true })
        const onKey = event => {
          if (modalLayerStack[modalLayerStack.length - 1] !== layer) return
          if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
          if (event.ctrlKey || event.altKey || event.metaKey) return
          if (event.key === 'Escape') {
            event.preventDefault()
            if (stateRef.current.confirmClose) dispatch({ type: 'cancelClose' })
            else requestCloseRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const root = stateRef.current.confirmClose && confirmCardRef.current !== null ? confirmCardRef.current : dialog
          if (root === null) return
          const focusable = Array.from(root.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
          )).filter(element => element.offsetParent !== null)
          if (focusable.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const current = document.activeElement
          if (!root.contains(current)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && (current === first || current === root)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && (current === last || current === root)) {
            event.preventDefault()
            first.focus()
          }
        }
        window.addEventListener('keydown', onKey)
        return () => {
          window.removeEventListener('keydown', onKey)
          if (exportTimerRef.current !== undefined) clearTimeout(exportTimerRef.current)
          popModalLayer(layer)
          if (previouslyFocused !== null && typeof previouslyFocused.focus === 'function' && previouslyFocused.isConnected) {
            try {
              previouslyFocused.focus({ preventScroll: true })
            } catch {
              previouslyFocused.focus()
            }
          }
        }
      }, [])

      React.useEffect(() => {
        if (state.confirmClose && keepEditingRef.current !== null) keepEditingRef.current.focus({ preventScroll: true })
      }, [state.confirmClose])

      React.useEffect(() => {
        if (!online) dispatch({ type: 'failed', reason: 'offline' })
      }, [online])

      React.useEffect(() => {
        if (!state.dirty || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const warn = event => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
      }, [state.dirty])

      // One protocol session per `generation`. A retry creates a fresh frame
      // and fresh timers; an old frame's late messages cannot affect the new one.
      React.useEffect(() => {
        const frame = frameRef.current
        if (frame === null) return undefined
        let disposed = false
        let settled = false
        let ready = false
        let initSent = false
        const clearLoadTimers = () => {
          clearTimeout(slowTimer)
          clearTimeout(readyTimer)
        }
        const fail = reason => {
          if (disposed || settled) return
          settled = true
          clearLoadTimers()
          pendingExportRef.current = false
          if (exportTimerRef.current !== undefined) {
            clearTimeout(exportTimerRef.current)
            exportTimerRef.current = undefined
          }
          dispatch({ type: 'failed', reason })
        }
        const slowTimer = setTimeout(() => { if (!disposed && !settled) dispatch({ type: 'slow' }) }, slowAfterMs)
        const readyTimer = setTimeout(() => fail('timeout'), readyTimeoutMs)
        const post = message => {
          try {
            frame.contentWindow.postMessage(JSON.stringify(message), EMBED_ORIGIN)
            return true
          } catch {
            return false
          }
        }
        const onMessage = event => {
          if (disposed) return
          const message = embedEventOf(event, frame.contentWindow)
          if (message === null) return
          if (typeof message.error === 'string' && message.error !== '') {
            if (!ready) fail('editor')
            else if (pendingExportRef.current) {
              pendingExportRef.current = false
              if (exportTimerRef.current !== undefined) {
                clearTimeout(exportTimerRef.current)
                exportTimerRef.current = undefined
              }
              dirtyRef.current = true
              dispatch({ type: 'exportFailed' })
            }
            return
          }
          if (message.event === 'init') {
            if (initSent || settled) return
            initSent = true
            let load
            try {
              load = embedLoadAction(payloadRef.current, titleRef.current, editorDarkAppearance())
            } catch {
              fail('editor')
              return
            }
            if (!post(load)) fail('editor')
            return
          }
          if (message.event === 'load') {
            if (settled) return
            settled = true
            ready = true
            clearLoadTimers()
            dispatch({ type: 'ready' })
            return
          }
          if (!ready) return
          if (message.event === 'autosave' && typeof message.xml === 'string') {
            revisionRef.current += 1
            dirtyRef.current = true
            dispatch({ type: 'dirty' })
            return
          }
          if (message.event === 'export' && pendingExportRef.current) {
            if (typeof message.xml !== 'string' || message.xml === '') {
              pendingExportRef.current = false
              if (exportTimerRef.current !== undefined) clearTimeout(exportTimerRef.current)
              dirtyRef.current = true
              dispatch({ type: 'exportFailed' })
              return
            }
            pendingExportRef.current = false
            if (exportTimerRef.current !== undefined) clearTimeout(exportTimerRef.current)
            exportTimerRef.current = undefined
            downloadXmlFile('diagram-edited.drawio', message.xml)
            dirtyRef.current = revisionRef.current !== exportRequestRevisionRef.current
            dispatch({ type: 'exported' })
            return
          }
          if (message.event === 'save' && typeof message.xml === 'string') {
            pendingExportRef.current = false
            if (exportTimerRef.current !== undefined) {
              clearTimeout(exportTimerRef.current)
              exportTimerRef.current = undefined
            }
            downloadXmlFile('diagram-edited.drawio', message.xml)
            dirtyRef.current = false
            revisionRef.current = stateRef.current.revision
            dispatch({ type: 'savedSnapshot' })
            if (message.exit === true) onCloseRef.current()
            return
          }
          if (message.event === 'exit') requestCloseRef.current()
        }
        window.addEventListener('message', onMessage)
        return () => {
          disposed = true
          clearLoadTimers()
          window.removeEventListener('message', onMessage)
        }
      }, [generation])

      const handleRetry = () => {
        pendingExportRef.current = false
        if (exportTimerRef.current !== undefined) {
          clearTimeout(exportTimerRef.current)
          exportTimerRef.current = undefined
        }
        revisionRef.current = 0
        dirtyRef.current = false
        exportRequestRevisionRef.current = 0
        dispatch({ type: 'retry', online: isOnlineNow() })
        setGeneration(value => value + 1)
      }

      const handleExport = () => {
        const frame = frameRef.current
        if (frame === null || frame.contentWindow === null || pendingExportRef.current) return
        if (stateRef.current.phase !== 'ready' || stateRef.current.status === 'exporting') return
        pendingExportRef.current = true
        exportRequestRevisionRef.current = revisionRef.current
        dispatch({ type: 'exportStart' })
        if (exportTimerRef.current !== undefined) clearTimeout(exportTimerRef.current)
        exportTimerRef.current = setTimeout(() => {
          if (!pendingExportRef.current) return
          pendingExportRef.current = false
          exportTimerRef.current = undefined
          dirtyRef.current = true
          dispatch({ type: 'exportFailed' })
        }, exportTimeoutMs)
        try {
          frame.contentWindow.postMessage(JSON.stringify({ action: 'export', format: 'xml' }), EMBED_ORIGIN)
        } catch {
          pendingExportRef.current = false
          clearTimeout(exportTimerRef.current)
          exportTimerRef.current = undefined
          dirtyRef.current = true
          dispatch({ type: 'exportFailed' })
        }
      }

      const keepEditing = () => {
        dispatch({ type: 'cancelClose' })
        const frame = frameRef.current
        if (frame !== null && typeof frame.focus === 'function') frame.focus()
      }

      let failureTitle = labels.editorFailedTitle()
      let failureBody = labels.editorFailedBody()
      if (state.failure === 'offline') {
        failureTitle = labels.editorOfflineTitle()
        failureBody = labels.editorOfflineBody()
      } else if (state.failure === 'timeout') {
        failureTitle = labels.editorTimeoutTitle()
        failureBody = labels.editorTimeoutBody()
      }

      let statusText
      let dotColor = 'var(--dsw-alias-border-l2)'
      let busy = false
      if (state.phase === 'loading') {
        statusText = state.slow ? labels.editorSlow() : labels.editorLoading()
        dotColor = 'var(--dsw-alias-brand-primary)'
        busy = true
      } else if (state.phase === 'failed') {
        statusText = labels.editorServiceNote()
        dotColor = 'var(--dsw-alias-state-error-primary)'
      } else if (state.status === 'exporting') {
        statusText = labels.editorExporting()
        dotColor = 'var(--dsw-alias-brand-primary)'
        busy = true
      } else if (state.status === 'exportError') {
        statusText = labels.editorExportFailed()
        dotColor = 'var(--dsw-alias-state-error-primary)'
      } else if (state.dirty) {
        statusText = labels.editorDirty()
        dotColor = 'var(--dsw-alias-brand-primary)'
      } else if (state.status === 'exported') {
        statusText = labels.editorExported()
        dotColor = 'var(--dsw-alias-state-success-primary)'
      } else {
        statusText = labels.editorReady()
        dotColor = 'var(--dsw-alias-state-success-primary)'
      }
      if (state.phase === 'ready' && payload.kind === 'descriptor') {
        statusText += ' ' + labels.editorDescriptorNote()
      }
      const downloadDisabled = state.phase !== 'ready' || state.status === 'exporting'
      const downloadLabel = state.status === 'exported' && !state.dirty ? labels.editorDownloadAgain() : labels.editorDownload()

      return h(
        'div',
        { style: editorStyles.scrim },
        h('div', { style: barStyles.mask, 'aria-hidden': true }),
        h(
          'div',
          {
            ref: dialogRef,
            style: editorStyles.modal,
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': titleId,
            'aria-describedby': statusId,
            tabIndex: -1,
          },
          h(
            'div',
            { style: editorStyles.head },
            h(
              'div',
              { style: editorStyles.titleWrap },
              h('h2', { id: titleId, style: barStyles.modalTitle }, labels.editorHeading(title)),
              h(
                'div',
                { style: editorStyles.provider },
                h('span', { style: editorStyles.providerDot, 'aria-hidden': true }),
                h('span', null, labels.editorProvider()),
              ),
            ),
            h(ToolButton, {
              plain: true,
              label: labels.close(),
              buttonRef: closeButtonRef,
              onClick: () => requestCloseRef.current(),
            }, h(CloseIcon, {})),
          ),
          h(
            'div',
            { style: editorStyles.body },
            (state.phase === 'loading' || state.phase === 'ready') && online !== false
              ? h('iframe', {
                  key: 'drawio-embed-' + generation,
                  ref: frameRef,
                  src: EMBED_URL,
                  title: labels.editorFrame(),
                  sandbox: 'allow-scripts allow-same-origin allow-modals',
                  allow: 'clipboard-write',
                  referrerPolicy: 'no-referrer',
                  style: editorStyles.frame,
                })
              : null,
            state.phase === 'loading'
              ? h(
                  'div',
                  { style: editorStyles.layer },
                  h(LoadingState, { text: state.slow ? labels.editorSlow() : labels.editorLoading(), style: { flex: 'none', minHeight: 120 } }),
                  h('p', { style: editorStyles.layerText }, labels.editorLoadingHint()),
                )
              : null,
            state.phase === 'failed'
              ? h(
                  'div',
                  { style: editorStyles.layer, role: 'alert', 'aria-live': 'assertive' },
                  h('span', { style: editorStyles.alertBadge, 'aria-hidden': true }, h(SvgIcon, { size: 22 }, h('path', { d: 'M11 2.5 L20 18.5 H2 Z' }), h('path', { d: 'M11 8 V12.5' }), h('path', { d: 'M11 15.3 V15.5' }))),
                  h('h3', { style: editorStyles.alertTitle }, failureTitle),
                  h('p', { style: editorStyles.alertBody }, failureBody),
                  h(
                    'div',
                    { style: editorStyles.alertActions },
                    h(ToolButton, { label: labels.retry(), onClick: handleRetry, style: editorStyles.primaryButton }, labels.retry()),
                    typeof editorUrl === 'string' && editorUrl !== ''
                      ? h('a', { href: editorUrl, target: '_blank', rel: 'noopener noreferrer', style: editorStyles.linkAction }, labels.editorOpenTab())
                      : null,
                    h(ToolButton, { label: labels.editorContinueLocal(), onClick: () => onCloseRef.current(), style: editorStyles.secondaryButton }, labels.editorContinueLocal()),
                  ),
                )
              : null,
            state.confirmClose
              ? h(
                  'div',
                  { style: editorStyles.confirmLayer },
                  h(
                    'div',
                    {
                      ref: confirmCardRef,
                      style: editorStyles.confirmCard,
                      role: 'alertdialog',
                      'aria-modal': 'true',
                      'aria-labelledby': confirmId,
                      tabIndex: -1,
                    },
                    h('h3', { id: confirmId, style: editorStyles.confirmTitle }, labels.editorDiscardTitle()),
                    h('p', { style: editorStyles.confirmBody }, labels.editorDiscardBody()),
                    h(
                      'div',
                      { style: editorStyles.confirmActions },
                      h(ToolButton, { label: labels.editorKeepEditing(), buttonRef: keepEditingRef, onClick: keepEditing, style: editorStyles.primaryButton }, labels.editorKeepEditing()),
                      h(ToolButton, { label: labels.editorDiscard(), onClick: () => onCloseRef.current(), style: editorStyles.discardButton }, labels.editorDiscard()),
                    ),
                  ),
                )
              : null,
          ),
          h(
            'div',
            { style: editorStyles.footer },
            h(
              'div',
              { id: statusId, style: editorStyles.status, role: 'status', 'aria-live': 'polite', 'aria-busy': busy ? 'true' : 'false' },
              h('span', { style: { ...editorStyles.dot, background: dotColor }, 'aria-hidden': true }),
              h('span', null, statusText),
            ),
            state.phase === 'ready'
              ? h(
                  'div',
                  { style: editorStyles.actions },
                  h(
                    ToolButton,
                    { label: downloadLabel, onClick: handleExport, disabled: downloadDisabled, style: editorStyles.primaryButton },
                    h(DownloadIcon, {}),
                    h('span', null, downloadLabel),
                  ),
                )
              : null,
          ),
        ),
      )
    }

    function DiagramPanel({ diagram, index, total, labels }) {
      const [open, setOpen] = React.useState(false)
      const [modal, setModal] = React.useState(false)
      const [attempt, setAttempt] = React.useState(0)
      const dialogRef = React.useRef(null)
      const closeButtonRef = React.useRef(null)
      const scrimRef = React.useRef(null)
      const titleId = 'drawio-modal-title-' + React.useId()

      React.useEffect(() => {
        if (!modal) return undefined
        const scrim = scrimRef.current
        const layer = {}
        const previouslyFocused = document.activeElement
        pushModalLayer(layer)
        if (closeButtonRef.current !== null) closeButtonRef.current.focus({ preventScroll: true })

        // The page must not scroll under the mask. Wheel/touch over the
        // backdrop, or over a canvas that cannot move further, is consumed
        // here; scrollable regions inside the dialog (zoomed canvas, page
        // list) keep their native scrolling.
        const onWheel = event => {
          if (event.defaultPrevented) return
          if (canScrollWithin(event.target, scrim, event.deltaX, event.deltaY)) return
          event.preventDefault()
        }
        const onTouchMove = event => {
          if (event.defaultPrevented) return
          // Two fingers are a pinch (native zoom), not a scroll to contain.
          if (event.touches !== undefined && event.touches.length > 1) return
          if (canScrollWithin(event.target, scrim, 0, 1)) return
          event.preventDefault()
        }
        const onKey = event => {
          // Only the top-most dialog answers, and never a key another layer
          // already consumed (an open page list's Escape sets defaultPrevented).
          if (modalLayerStack[modalLayerStack.length - 1] !== layer) return
          if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
          if (event.ctrlKey || event.altKey || event.metaKey) return
          if (event.key === 'Escape') {
            event.preventDefault()
            setModal(false)
            return
          }
          // Pan keys pressed while a toolbar button or the dialog itself has
          // focus move the canvas, not the conversation behind the mask.
          const active = document.activeElement
          const inList = active !== null && typeof active.closest === 'function' &&
            active.closest('[role="listbox"]') !== null
          const canvas = inList || dialogRef.current === null
            ? null
            : dialogRef.current.querySelector('[role="group"][tabindex="0"]')
          if (canvas !== null && active !== canvas) panCanvasForKey(canvas, event)
          if (event.key !== 'Tab') return
          const dialog = dialogRef.current
          if (dialog === null) return
          const focusable = Array.from(dialog.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
          )).filter(element => element.offsetParent !== null)
          if (focusable.length === 0) {
            event.preventDefault()
            dialog.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const current = document.activeElement
          if (!dialog.contains(current)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && (current === first || current === dialog)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && (current === last || current === dialog)) {
            event.preventDefault()
            first.focus()
          }
        }
        if (scrim !== null) {
          scrim.addEventListener('wheel', onWheel, { passive: false })
          scrim.addEventListener('touchmove', onTouchMove, { passive: false })
        }
        window.addEventListener('keydown', onKey)
        return () => {
          window.removeEventListener('keydown', onKey)
          if (scrim !== null) {
            scrim.removeEventListener('wheel', onWheel)
            scrim.removeEventListener('touchmove', onTouchMove)
          }
          popModalLayer(layer)
          if (previouslyFocused !== null && typeof previouslyFocused.focus === 'function' && previouslyFocused.isConnected) {
            try {
              previouslyFocused.focus({ preventScroll: true })
            } catch {
              previouslyFocused.focus()
            }
          }
        }
      }, [modal])

      const title = total > 1 ? `${labels.title()} ${labels.index(index, total)}` : labels.title()

      const row = h(
        'div',
        { style: barStyles.row },
        h('span', { style: barStyles.dot }),
        h(
          'div',
          { style: barStyles.text },
          h('span', null, title),
          h('span', { style: barStyles.subtitle }, labels.subtitle()),
        ),
        h(
          ToolButton,
          {
            plain: true,
            label: labels.modal(),
            onClick: () => setModal(true),
            style: { width: 'auto', padding: '0 8px', gap: 6, fontSize: 12 },
          },
          h(WindowIcon, {}),
          h('span', null, labels.modal()),
        ),
        h(
          ToolButton,
          {
            plain: true,
            label: open ? labels.collapse() : labels.expand(),
            'aria-expanded': open,
            onClick: () => setOpen(value => !value),
          },
          h(open ? ChevronUp : ChevronDown, {}),
        ),
        h(DiagramActionsMenu, { editorUrl: diagram.editorUrl, labels }),
      )

      return h(
        'div',
        { style: styles.card },
        row,
        open
          ? h(
              'div',
              { style: barStyles.body },
              h(DiagramView, {
                editorUrl: diagram.editorUrl,
                xml: diagram.xml,
                title,
                labels,
                status: { loading: labels.pending(), failed: labels.failed() },
                style: { height: 380 },
              }),
            )
          : null,
        modal
          ? h(
              'div',
              { ref: scrimRef, style: barStyles.scrim },
              // The mask is a sibling of the dialog, not its ancestor: only a
              // click that both starts and ends on the backdrop dismisses.
              h('div', { style: barStyles.mask, 'aria-hidden': true, onClick: () => setModal(false) }),
              h(
                'div',
                {
                  style: barStyles.modal,
                  ref: dialogRef,
                  role: 'dialog',
                  'aria-modal': 'true',
                  'aria-labelledby': titleId,
                  tabIndex: -1,
                },
                h(
                  'div',
                  { style: barStyles.modalHead },
                  h('h2', { id: titleId, style: barStyles.modalTitle }, title),
                  h(
                    ToolButton,
                    {
                      plain: true,
                      label: labels.close(),
                      buttonRef: closeButtonRef,
                      onClick: () => setModal(false),
                    },
                    h(CloseIcon, {}),
                  ),
                ),
                // The dialog is user-initiated and covers the viewport, so lazy
                // loading buys nothing here; the shared frame still waits for a
                // real box and rebuilds itself if that box changes.
                h(DiagramView, {
                  key: 'drawio-dialog-' + attempt,
                  editorUrl: diagram.editorUrl,
                  xml: diagram.xml,
                  title,
                  labels,
                  status: {
                    loading: labels.rendering ? labels.rendering() : labels.pending(),
                    failed: labels.renderFailed ? labels.renderFailed() : labels.failed(),
                  },
                  style: { flex: 1, minHeight: 0 },
                  onRetry: () => setAttempt(value => value + 1),
                }),
              ),
            )
          : null,
      )
    }

    /**
     * A turn-tail entry for a `.drawio` file the turn wrote or delivered.
     *
     * The session log only carries the file's path. Its bytes come from the
     * same Session-scoped workspace-files remote the Sidebar preview uses, so
     * the read stays confined to this Session's workspace and follows the
     * file's current content. While the file is being read (or when it can no
     * longer be read) the row still names the diagram instead of disappearing.
     */
    function SavedDiagramPanel({ path, sessionId, index, total, labels }) {
      const status = useDesktopStatus()
      const editorBase = status === null ? undefined : status.baseUrl
      const readerReady = React.useSyncExternalStore(
        subscribeWorkspaceReader, workspaceReaderReady, workspaceReaderReady,
      )
      const [state, setState] = React.useState({ phase: 'loading' })

      React.useEffect(() => {
        let active = true
        const controller = new AbortController()
        setState({ phase: 'loading' })
        // The remote may arrive after the first render. Stay in the loading
        // state until it does; the reader-ready store re-runs this effect.
        if (!readerReady) {
          return () => {
            active = false
            controller.abort()
          }
        }
        void readWorkspaceDiagram(sessionId, { path }, controller.signal).then(async result => {
          if (!active) return
          if (result === null || result === undefined || result.ok !== true) {
            setState({ phase: 'failed' })
            return
          }
          const bytes = result.value !== undefined && result.value !== null ? result.value.data : null
          const text = await decodeDocumentData(bytes)
          if (!active) return
          const xml = text === null ? null : diagramXmlOf(text)
          if (xml === null) {
            setState({ phase: 'failed' })
            return
          }
          return drawioUrlsOfXml(xml, editorBase).then(urls => {
            if (!active) return
            if (urls === null) {
              setState({ phase: 'failed' })
              return
            }
            setState({ phase: 'ready', xml, editorUrl: urls.editor })
          })
        }).catch(() => {
          if (active) setState({ phase: 'failed' })
        })
        return () => {
          active = false
          controller.abort()
        }
      }, [sessionId, path, editorBase, readerReady])

      const title = total > 1 ? `${labels.title()} ${labels.index(index, total)}` : labels.title()
      if (state.phase === 'ready') {
        return h(DiagramPanel, {
          diagram: { editorUrl: state.editorUrl, xml: state.xml },
          index,
          total,
          labels,
        })
      }
      const loading = state.phase === 'loading'
      return h(
        'div',
        { style: styles.card },
        h(
          'div',
          { style: barStyles.row },
          h('span', {
            style: {
              ...barStyles.dot,
              background: loading ? 'var(--dsw-alias-border-l2)' : 'var(--dsw-alias-state-error-primary)',
            },
          }),
          h(
            'div',
            { style: barStyles.text },
            h('span', null, title),
            h('span', { style: barStyles.subtitle }, loading ? labels.readingFile() : labels.fileFailed()),
          ),
        ),
      )
    }

    function TurnPreview(props) {
      const labels = labelsFor(props.t)
      const turn = props && props.turn
      const data = turnDataOf(turn, DRAWIO_TURN)
      const diagrams = data && Array.isArray(data.diagrams) ? data.diagrams : []
      const files = data && Array.isArray(data.files) ? data.files : []
      const total = diagrams.length + files.length
      if (total === 0) return null
      return h(
        'div',
        { style: { margin: '6px 0' } },
        [
          ...diagrams.map((diagram, index) =>
            h(DiagramPanel, { key: 'url:' + diagram.callId, diagram, index, total, labels }),
          ),
          ...files.map((path, offset) =>
            h(SavedDiagramPanel, {
              key: 'file:' + path,
              path,
              sessionId: props.sessionId,
              index: diagrams.length + offset,
              total,
              labels,
            }),
          ),
        ],
      )
    }

    // --------------------------------------------------- sidebar document --
    // A `.drawio` file opened in the right Sidebar is read by the document
    // preview owner and handed over as complete bytes. The viewer resolves the
    // whole document from the fragment, so the file itself is all the frame
    // needs: no Host round trip, no second read of the path.
    function DrawioDocument(props) {
      const labels = previewLabels(props && props.t)
      const content = props && props.content
      // `undefined` until the owner delivers bytes or while a Blob is read,
      // `null` when they hold no draw.io document (a renamed file, an empty
      // file, a dropped write).
      const xml = useDocumentContentXml(content)
      const [built, setBuilt] = React.useState(undefined)
      const status = useDesktopStatus()

      React.useEffect(() => {
        if (xml === undefined) {
          setBuilt(undefined)
          return
        }
        if (xml === null) {
          setBuilt({ xml: null, url: null })
          return
        }
        if (status === null) return
        let active = true
        void drawioUrlsOfXml(xml, status.baseUrl).then(
          urls => { if (active) setBuilt({ xml, url: urls === null ? null : urls.viewer, editor: urls === null ? null : urls.editor }) },
          () => { if (active) setBuilt({ xml, url: null, editor: null }) },
        )
        return () => { active = false }
      }, [xml, status === null ? null : status.baseUrl])

      if (xml === undefined) return null
      const name = fileNameOf(props && props.resourceAddress)
      const unsupported = h(
        'p',
        { style: styles.previewLine, role: 'alert' },
        labels.failed(),
        '\n',
        labels.hint(),
      )
      if (xml === null) return unsupported
      // A rebuild for the same document keeps the old frame mounted only until
      // the new fragment is ready; a stale fragment would show the old file.
      if (built === undefined || built.xml !== xml) {
        return h('p', { style: styles.previewLine }, labels.loading())
      }
      return h(DiagramView, {
        xml,
        editorUrl: built.editor,
        // Two `.drawio` tabs would otherwise share one accessible name.
        title: name === null ? labels.frame() : name + ' — ' + labels.frame(),
        labels,
        status: { loading: labels.loading(), failed: labels.failed() },
        style: { height: '100%', minHeight: 240 },
      })
    }

    /**
     * One desktop launch, shared by the labelled action and the menu row that
     * repeats it: the Host answers after spawning, so "opened" is a dispatch,
     * and the label falls back to the action after a moment either way.
     * @param address - the file's `dsh-resource://` address, or anything else
     * when the tab has none yet (the action then does nothing).
     */
    function useDesktopOpen(address) {
      const [phase, setPhase] = React.useState('idle')
      const [reason, setReason] = React.useState('')
      React.useEffect(() => {
        if (phase !== 'opened' && phase !== 'failed') return undefined
        const timer = setTimeout(() => setPhase('idle'), phase === 'opened' ? 1500 : 3000)
        return () => clearTimeout(timer)
      }, [phase])
      const open = React.useCallback(async () => {
        if (typeof address !== 'string') return
        setPhase('opening')
        setReason('')
        try {
          const response = await fetch(HOST_OPEN_FILE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ address }),
          })
          if (!response.ok) {
            let message = 'HTTP ' + response.status
            try {
              const body = await response.json()
              if (body !== null && typeof body.error === 'string') message = body.error
            } catch {
              // A non-JSON error body keeps the status code.
            }
            throw new Error(message)
          }
          setPhase('opened')
        } catch (error) {
          setReason(error instanceof Error ? error.message : String(error))
          setPhase('failed')
        }
      }, [address])
      return { phase, reason, open }
    }

    /** The label one launch phase shows, before the action it stands for. */
    function openPhaseLabel(phase, labels) {
      if (phase === 'opening') return labels.opening()
      if (phase === 'opened') return labels.opened()
      if (phase === 'failed') return labels.openFailed()
      return labels.openDesktop()
    }

    /**
     * The browser editor for this diagram: the same fragment destination as the
     * card's own link, so it needs nothing installed. Compact when the desktop
     * action stands beside it — one row carries one label, and the second
     * control says what the arrow already says.
     */
    function BrowserOpenAction({ href, labels, compact }) {
      const [hovered, setHovered] = React.useState(false)
      const [focused, setFocused] = React.useState(false)
      return h(
        'a',
        {
          href,
          target: '_blank',
          rel: 'noreferrer',
          title: labels.edit(),
          'aria-label': labels.edit(),
          // Keyboard focus gets the same surface a pointer gets on hover, so the
          // control is findable without reaching for the mouse.
          style: {
            ...styles.toolbarAction,
            ...(compact === true ? styles.toolbarIcon : null),
            background: hovered || focused ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
          },
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
        },
        compact === true ? null : labels.edit(),
        h(ExternalIcon, {}),
      )
    }

    const menuStyles = {
      panel: {
        position: 'fixed',
        zIndex: 10000,
        minWidth: 140,
        maxWidth: 260,
        padding: 4,
        boxSizing: 'border-box',
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm)',
        boxShadow: 'var(--dsw-elevation-prominent)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
      },
      label: {
        padding: '4px 8px',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 11,
        lineHeight: '16px',
      },
      item: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        boxSizing: 'border-box',
        border: 0,
        borderRadius: 4,
        padding: '5px 8px',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: 12,
        lineHeight: '18px',
        textAlign: 'left',
        cursor: 'pointer',
      },
      itemHover: {
        background: 'var(--dsw-alias-interactive-bg-hover)',
      },
      itemDisabled: {
        color: 'var(--dsw-alias-label-secondary)',
        opacity: 0.6,
        cursor: 'default',
      },
      // One icon column, so the text of every row starts at the same x even
      // when a glyph is drawn at 14px beside one at 16px.
      icon: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 16,
        height: 16,
        flex: 'none',
      },
    }

    /**
     * A small local menu. DSH's Client best practices forbid loading another
     * Harness Client package as a module, so this control owns its placement,
     * keyboard walk and focus return instead of depending on the platform
     * Menu primitive.
     */
    function Menu({ open, anchor, items, onClose, onSelect, align = 'start', ariaLabel }) {
      const anchorRef = React.useRef(null)
      const menuRef = React.useRef(null)
      const restoreRef = React.useRef(null)
      const [position, setPosition] = React.useState(null)
      const [hot, setHot] = React.useState(null)
      const anchorNode = node => {
        anchorRef.current = node
      }
      // A host element takes `ref`; a function component (our ToolButton)
      // takes it as the ordinary `anchorRef` prop, which also avoids the
      // React 18 "function components cannot be given refs" warning.
      const anchorElement = React.isValidElement(anchor)
        ? React.cloneElement(anchor, typeof anchor.type === 'string' ? { ref: anchorNode } : { anchorRef: anchorNode })
        : anchor

      const restoreFocus = () => {
        const target = restoreRef.current
        if (target !== null && typeof target.focus === 'function' && target.isConnected) target.focus()
      }

      React.useEffect(() => {
        if (!open) return undefined
        restoreRef.current = document.activeElement
        const frame = window.requestAnimationFrame(() => {
          const first = menuRef.current === null ? null : menuRef.current.querySelector('button[role="menuitem"]:not([disabled])')
          if (first !== null) first.focus()
        })
        return () => {
          window.cancelAnimationFrame(frame)
        }
      }, [open])

      React.useLayoutEffect(() => {
        if (!open) {
          setPosition(null)
          return
        }
        const node = anchorRef.current
        const menu = menuRef.current
        if (node === null || menu === null) return
        const box = node.getBoundingClientRect()
        const size = menu.getBoundingClientRect()
        let left = align === 'end' ? box.right - size.width : box.left
        left = Math.max(8, Math.min(left, window.innerWidth - size.width - 8))
        let top = box.bottom + 4
        if (top + size.height > window.innerHeight - 8) {
          top = Math.max(8, box.top - size.height - 4)
        }
        setPosition({ top, left })
      }, [open, align])

      React.useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          const node = menuRef.current
          const anchorNode = anchorRef.current
          if (node !== null && node.contains(event.target)) return
          if (anchorNode !== null && anchorNode.contains(event.target)) return
          onClose()
        }
        const onScroll = () => onClose()
        const onResize = () => onClose()
        document.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('scroll', onScroll, true)
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          window.removeEventListener('scroll', onScroll, true)
          window.removeEventListener('resize', onResize)
        }
      }, [open, onClose])

      const onKeyDown = event => {
        const node = menuRef.current
        if (node === null) return
        const buttons = Array.from(node.querySelectorAll('button[role="menuitem"]:not([disabled])'))
        const current = buttons.indexOf(document.activeElement)
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
          restoreFocus()
          return
        }
        if (event.key === 'Tab') {
          // Dismiss on Tab but leave its default action alone: focus is put
          // back on the trigger first, so the browser advances from there to
          // the next (or previous) tabbable control in one key press.
          onClose()
          restoreFocus()
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          if (buttons.length === 0) return
          event.preventDefault()
          let next = current
          if (event.key === 'Home') next = 0
          else if (event.key === 'End') next = buttons.length - 1
          else if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % buttons.length
          else next = current < 0 ? buttons.length - 1 : (current - 1 + buttons.length) % buttons.length
          buttons[next].focus()
        }
      }

      if (!open) return anchorElement

      return h(
        React.Fragment,
        null,
        anchorElement,
        h(
          'div',
          {
            ref: menuRef,
            role: 'menu',
            'aria-label': ariaLabel,
            style: {
              ...menuStyles.panel,
              top: position === null ? 0 : position.top,
              left: position === null ? 0 : position.left,
              visibility: position === null ? 'hidden' : 'visible',
            },
            onKeyDown,
          },
          items.map((item, index) => {
            if (item.type === 'label') {
              return h('div', { key: item.id ?? 'label-' + index, role: 'presentation', style: menuStyles.label }, item.text)
            }
            const disabled = item.disabled === true
            return h(
              'button',
              {
                key: item.id ?? index,
                type: 'button',
                role: 'menuitem',
                ...(disabled ? { disabled: true, 'aria-disabled': 'true' } : null),
                ...(typeof item.title === 'string' && item.title !== '' ? { title: item.title } : null),
                style: {
                  ...menuStyles.item,
                  ...(disabled ? menuStyles.itemDisabled : hot === item.id ? menuStyles.itemHover : null),
                },
                onMouseEnter: () => { if (!disabled) setHot(item.id) },
                onMouseLeave: () => setHot(null),
                onFocus: () => { if (!disabled) setHot(item.id) },
                onBlur: () => setHot(null),
                onClick: () => {
                  if (disabled) return
                  const target = restoreRef.current
                  onSelect(item.id)
                  if (target !== null && typeof target.focus === 'function' && target.isConnected) target.focus()
                },
              },
              h('span', { style: menuStyles.icon, 'aria-hidden': 'true' }, item.icon ?? null),
              h('span', null, item.label),
            )
          }),
        ),
      )
    }

    /**
     * The one ⋯ trigger for a diagram's three actions: save the document,
     * open it in draw.io Desktop when the Host has it, and open it in the web
     * app. The trigger copies the Host conversation header's overflow glyph;
     * the rows keep the monitor/globe glyphs from the Sidebar's "open with"
     * menu, and download uses the toolbar's down-into-a-file glyph.
     */
    function DiagramActionsMenu({ editorUrl, labels }) {
      const xml = useDocumentXml(editorUrl)
      const download = useDiagramDownload(editorUrl, xml)
      const desktop = useOpenDesktopXml(xml)
      const [menuOpen, setMenuOpen] = React.useState(false)

      const items = []
      if (download.state !== 'none') {
        items.push({
          id: 'download',
          label: download.create ? labels.downloadSource() : labels.download(),
          icon: h(DownloadIcon, {}),
          disabled: download.state === 'pending',
        })
      }
      if (desktop.available) {
        items.push({
          id: 'desktop',
          label: openPhaseLabel(desktop.phase, labels),
          icon: h(desktop.phase === 'opened' ? CheckIcon : MonitorIcon, {}),
          disabled: desktop.phase === 'opening',
          ...(desktop.phase === 'failed' && desktop.reason !== '' ? { title: desktop.reason } : null),
        })
      }
      items.push({ id: 'browser', label: labels.edit(), icon: h(GlobeIcon, {}) })

      const select = id => {
        setMenuOpen(false)
        if (id === 'download') {
          if (download.state === 'ready') download.run()
          return
        }
        if (id === 'desktop') {
          void desktop.open()
          return
        }
        // A row activation is the gesture a popup blocker asks for.
        if (id === 'browser') window.open(editorUrl, '_blank', 'noopener,noreferrer')
      }

      const failed = desktop.phase === 'failed'
      const status = desktop.phase === 'idle' ? '' : openPhaseLabel(desktop.phase, labels)
      const trigger = h(
        ToolButton,
        {
          plain: true,
          label: labels.more(),
          title: failed && desktop.reason !== '' ? desktop.reason : labels.more(),
          'aria-haspopup': 'menu',
          'aria-expanded': menuOpen ? 'true' : 'false',
          onClick: () => setMenuOpen(value => !value),
          style: menuOpen
            ? { background: 'var(--dsw-alias-interactive-bg-active)', color: 'var(--dsw-alias-label-primary)' }
            : undefined,
        },
        h(MoreIcon, {}),
      )

      return h(
        'span',
        { style: styles.actionMenu },
        // The launch result the old inline label carried. Keeping the live
        // region mounted means a screen reader hears the same three states;
        // failure colours the words instead of hiding them in a tooltip.
        h(
          'span',
          {
            role: 'status',
            'aria-live': 'polite',
            style: {
              ...styles.actionStatus,
              ...(status === '' ? null : styles.actionStatusShown),
              ...(failed ? styles.actionStatusError : null),
            },
          },
          status,
        ),
        h(Menu, {
          open: menuOpen,
          ariaLabel: labels.more(),
          anchor: trigger,
          items,
          align: 'end',
          onClose: () => setMenuOpen(false),
          onSelect: select,
        }),
      )
    }

    /**
     * The "open with" split control: one labelled action, and — when both
     * destinations exist — a caret that opens the other one. It takes the shape
     * the row already uses for its platform split buttons (open-with, viewer
     * mode). Its local Menu owns placement, arrow-key walk and focus return.
     * @param address - the file's `dsh-resource://` address.
     * @param editor - the browser editor URL, or null when this Client cannot
     * build one: the pill then carries the action alone, with no caret.
     */
    function SplitOpenControl({ address, editor, labels }) {
      const { phase, reason, open } = useDesktopOpen(address)
      const [menuOpen, setMenuOpen] = React.useState(false)
      const [hot, setHot] = React.useState(null)
      const surface = name => (hot === name ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent')
      const hasMenu = typeof editor === 'string'
      const items = [
        { type: 'label', id: 'open-location', text: labels.openTo() },
        { id: 'desktop', label: labels.openDesktop(), icon: h(MonitorIcon, {}) },
        ...(hasMenu ? [{ id: 'browser', label: labels.edit(), icon: h(GlobeIcon, {}) }] : []),
      ]
      const select = id => {
        setMenuOpen(false)
        if (id === 'desktop') {
          void open()
          return
        }
        // A row activation is the gesture a popup blocker asks for.
        if (id === 'browser') window.open(editor, '_blank', 'noopener,noreferrer')
      }
      const label = openPhaseLabel(phase, labels)
      // Icon-only at rest: the row is a strip of icon buttons and the tooltip
      // names the destination. A failure is the one case that widens back into a
      // label — a launch that did not happen must not live only in a tooltip.
      const failed = phase === 'failed'
      const primary = h(
        'button',
        {
          type: 'button',
          style: {
            ...styles.splitPrimary,
            background: surface('primary'),
            color: failed ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-primary)',
            cursor: phase === 'opening' ? 'default' : 'pointer',
          },
          title: failed ? reason : label,
          'aria-label': label,
          'aria-busy': phase === 'opening',
          disabled: phase === 'opening',
          onMouseEnter: () => setHot('primary'),
          onMouseLeave: () => setHot(null),
          onFocus: () => setHot('primary'),
          onBlur: () => setHot(null),
          onClick: () => {
            setMenuOpen(false)
            void open()
          },
        },
        failed ? labels.openFailed() : h(phase === 'opened' ? CheckIcon : MonitorIcon, {}),
      )
      const caret = !hasMenu ? null : h(
        'button',
        {
          type: 'button',
          style: { ...styles.splitCaret, background: surface('caret') },
          title: labels.openTo(),
          'aria-label': labels.openTo(),
          'aria-haspopup': 'menu',
          'aria-expanded': menuOpen ? 'true' : 'false',
          onMouseEnter: () => setHot('caret'),
          onMouseLeave: () => setHot(null),
          onFocus: () => setHot('caret'),
          onBlur: () => setHot(null),
          onClick: () => setMenuOpen(value => !value),
        },
        h(ChevronDown, {}),
      )
      return h(Menu, {
        open: menuOpen && hasMenu,
        ariaLabel: labels.openTo(),
        anchor: h(
          'span',
          { style: styles.splitControl },
          primary,
          caret,
          h(
            'span',
            { style: styles.visuallyHidden, role: 'status', 'aria-live': 'polite' },
            phase === 'idle' ? '' : label,
          ),
        ),
        items,
        align: 'end',
        onClose: () => setMenuOpen(false),
        onSelect: select,
      })
    }

    /**
     * Where this diagram can be opened. A pending browser URL only costs the
     * caret — the action renders in the same pill from the first frame.
     * @param props.address - the file's address, or undefined when the tab has none yet.
     * @param props.editor - the browser editor URL, or null when there is none.
     * @param props.labels - the preview's strings.
     */
    function OpenLocationControl({ address, editor, labels }) {
      return h(SplitOpenControl, { address, editor, labels })
    }

    /**
     * The toolbar action for one diagram file. Both destinations hold the same
     * document, so the row carries one control rather than two: the split control
     * when the Host reports draw.io Desktop installed, the browser editor alone
     * when it does not. The fragment behind the browser link needs
     * CompressionStream, so the control appears as soon as either destination is
     * known.
     */
    function DrawioOpen(props) {
      const labels = previewLabels(props && props.t)
      const content = props && props.content
      const xml = useDocumentContentXml(content)
      const [editor, setEditor] = React.useState(undefined)
      // The keyed toolbar slot hands over the file's bytes only; the file's
      // address is its tab's own content id, the address the Host resolves and
      // confines to the Session's workspace. It is read through the injected tab
      // reader at one stable position, because a Hook cannot be skipped between
      // renders.
      const tabInfo = props !== undefined && typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
      const address = typeof (props && props.resourceAddress) === 'string'
        ? props.resourceAddress
        : tabInfo !== undefined && tabInfo !== null && tabInfo.tab !== undefined && typeof tabInfo.tab.contentId === 'string'
          ? tabInfo.tab.contentId
          : undefined
      const status = useDesktopStatus()

      React.useEffect(() => {
        if (status === null || xml === undefined || xml === null) return
        let active = true
        void drawioUrlsOfXml(xml, status.baseUrl).then(
          urls => { if (active) setEditor(urls === null ? null : urls.editor) },
          () => { if (active) setEditor(null) },
        )
        return () => { active = false }
      }, [xml, status === null ? null : status.baseUrl])

      // Nothing may be said before the Host answers: "browser only" and "desktop
      // too" are different controls, and switching the renderer remounts this
      // slot, so a guess would be painted on every switch.
      if (status === null) return null
      const desktop = status.available === true && typeof address === 'string'
      if (!desktop) {
        return typeof editor === 'string'
          ? h('span', { style: styles.headerSlot }, h(BrowserOpenAction, { href: editor, labels }))
          : null
      }
      return h(
        'span',
        { style: styles.headerSlot },
        h(OpenLocationControl, { address, editor: typeof editor === 'string' ? editor : null, labels }),
      )
    }

    const plugin = {
      inject: ['slots'],
      apply(ctx) {
        // The locale service can appear after this module applies, and a
        // dictionary registered against nothing never arrives: register it when
        // the service exists, and resolve the bound translator on first use.
        ctx.inject(['locale'], scope => {
          const locale = typeof scope.get === 'function' ? scope.get('locale') : scope.locale
          if (locale === undefined || typeof locale.register !== 'function') return
          scope.effect(() => locale.register(LOCALE_NS, DICTIONARY), 'drawio: dictionaries')
        })
        // Saved `.drawio` files in a turn-tail panel are read through the same
        // Session-confined workspace-files remote the Sidebar preview uses.
        // Inject it lazily so a composition without the remote still loads the
        // URL-based panels instead of refusing this Client module.
        const attachWorkspaceFiles = scope => {
          const remote = scope.remote ?? (typeof scope.get === 'function' ? scope.get('remote') : undefined)
          const files = remote !== undefined && remote !== null ? remote.workspaceFiles : undefined
          if (files === undefined || typeof files.readBytes !== 'function') return
          scope.effect(() => {
            // DSH 0.4 takes WorkspaceLocation { path, hostId? } and insists on
            // an absolute path; DSH 0.3 took the path string. The adapter keeps
            // both hosts working, including during a rolling upgrade.
            const reader = (sessionId, location, signal) =>
              readWorkspaceBytesCompat(files, sessionId, location, {}, signal)
            return setWorkspaceFileReader(reader)
          }, 'drawio: workspace diagram files')
        }
        // DSH 0.4 names associated services with a colon. The installed 0.3
        // runtime only knows the legacy dotted key, so register through both
        // and let the reader Set collapse to one idempotent source while both
        // aliases exist in a compatibility build.
        ctx.inject(['remote', 'remote:workspaceFiles'], attachWorkspaceFiles)
        ctx.inject(['remote', 'remote.workspaceFiles'], attachWorkspaceFiles)
        let dictionary
        const translate = () => {
          if (dictionary === undefined) {
            let locale
            try {
              locale = ctx.get('locale')
            } catch {
              locale = undefined
            }
            dictionary = bindDictionary(locale)
          }
          return dictionary
        }
        ctx.effect(
          () =>
            ctx.slots.inject('tool.call.toolview', () =>
              TOOL_KEYS.map(key => ctx.slots.register({ name: 'tool.call.toolview', key, locale: LOCALE_NS }, DrawioCard)),
            ),
          'drawio: tool cards',
        )
        ctx.effect(
          () =>
            ctx.slots.inject('conversation.chat.turnTail', () =>
              ctx.slots.register(
                { name: 'conversation.chat.turnTail', id: 'drawio-turn-preview', order: 10, locale: LOCALE_NS },
                TurnPreview,
              ),
            ),
          'drawio: turn preview',
        )
        // Two public extension points make the sidebar preview: the metadata
        // claims the `drawio` suffix, and the keyed document body draws it.
        // Without the claim the file falls back to the text viewer, which is
        // still offered as the second choice in the viewer menu.
        ctx.inject(['documentPreviews'], scope => {
          const previews =
            typeof scope.get === 'function' ? scope.get('documentPreviews') : scope.documentPreviews
          if (previews === undefined || typeof previews.register !== 'function') return
          scope.effect(
            () =>
              previews.register({
                id: DRAWIO_PREVIEW,
                extensions: ['drawio', 'drawio.xml'],
                priority: 'extension',
                title: () => stringOf(translate(), 'preview.title', FALLBACK_PREVIEW.title),
                loading: 'bytes-complete',
                wrap: false,
              }),
            'drawio: sidebar preview',
          )
        })
        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.tab.document', () =>
              ctx.slots.register({ name: 'sidebar.right.tab.document', key: DRAWIO_PREVIEW, locale: LOCALE_NS }, DrawioDocument),
            ),
          'drawio: sidebar body',
        )
        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.tab.document.action', () =>
              ctx.slots.register(
                { name: 'sidebar.right.tab.document.action', key: DRAWIO_PREVIEW, locale: LOCALE_NS },
                DrawioOpen,
              ),
            ),
          'drawio: sidebar toolbar',
        )
        // The projection must be registered lazily: `uiConversation` is not
        // necessarily available while this Client module applies, and a missed
        // registration is invisible until the turn panels silently disappear.
        // `ctx.inject` runs the callback once the service exists, and the scope
        // removes the Definition again when the service goes away.
        ctx.inject(['uiConversation'], scope => {
          const conversation =
            typeof scope.get === 'function' ? scope.get('uiConversation') : scope.uiConversation
          if (conversation === undefined || typeof conversation.events?.register !== 'function') return
          scope.effect(() => {
            try {
              const dispose = conversation.events.register(drawioTurnDefinition)
              return () => dispose()
            } catch (error) {
              // A reloaded Client can meet its own Definition still registered.
              if (!(error instanceof Error) || !error.message.includes('already registered')) throw error
              return () => {}
            }
          }, 'drawio: turn projection')
        })
      },
    }
    // Non-enumerable test seam for the pure protocol/state helpers and the
    // dialog component. It is not part of the DSH plugin surface.
    Object.defineProperty(plugin, '__drawioInternals', {
      enumerable: false,
      value: {
        EMBED_ORIGIN,
        EMBED_URL,
        decodeDocumentData,
        EMBED_SLOW_AFTER_MS,
        EMBED_READY_TIMEOUT_MS,
        EMBED_EXPORT_TIMEOUT_MS,
        embedLoadAction,
        embedEventOf,
        canOfferOnlineEditor,
        colorLuminance,
        editorDarkAppearance,
        embedInitialState,
        embedEditorReducer,
        readWorkspaceBytesCompat,
        workspaceReaderReady,
        readWorkspaceDiagram,
        xmlOfEditorUrl,
        pagesOfXml,
        diagramSvgOf,
        labelsFor,
        previewLabels,
        OnlineEditorDialog,
        DiagramView,
        DrawioDocument,
        DrawioOpen,
        SavedDiagramPanel,
        CsvFallback,
        ZoomSurface,
      },
    })
    return plugin
  },
})
