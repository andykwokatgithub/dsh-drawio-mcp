window.__ModuleLoader__.load({
  id: 'dsh-drawio-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // The draw.io tools answer with "Draw.io Editor URL:\n<url>" plus a note.
    const EDITOR_URL = /https:\/\/app\.diagrams\.net\/[^\s<>"'`]+/
    const TOOL_KEYS = [
      'mcp__drawio__open_drawio_xml',
      'mcp__drawio__open_drawio_mermaid',
      'mcp__drawio__open_drawio_csv',
    ]
    const DRAWIO_TOOLS = new Set(TOOL_KEYS)
    const DRAWIO_TURN = 'drawioTurn'
    const LOCALE_NS = 'drawio'
    // The right Sidebar's document viewer picks an implementation by suffix;
    // this id is both its metadata name and the key of its body component, so
    // it is kept in step with the package name. A sidebar tab that was open
    // under the old id is simply reopened once after the rename.
    const DRAWIO_PREVIEW = 'dsh-drawio-mcp/diagram'
    const VIEWER_ORIGIN = 'https://viewer.diagrams.net/'
    const EDITOR_ORIGIN = 'https://app.diagrams.net/'
    const HOST_STATUS = '/drawio/status'
    const HOST_RENDER = '/drawio/render'
    const HOST_OPEN = '/drawio/open'
    const HOST_OPEN_FILE = '/drawio/open-file'

    // Visible text goes through the Client locale service; these strings are the
    // registered dictionaries and, for a profile without that service, the
    // fallback the components read directly.
    const DICTIONARY = {
      zh: {
        card: {
          title: 'draw.io 图表',
          subtitle: '对话内生成 · 点开展开预览',
          edit: '在浏览器中编辑',
          download: '下载 .drawio',
          openDesktop: '在桌面版打开',
          opening: '正在打开…',
          opened: '已打开',
          openFailed: '打开失败',
          expand: '展开预览',
          collapse: '收起预览',
          modal: '以窗口查看',
          close: '关闭',
          pending: '正在生成图表…',
          failed: '这张图没有生成成功',
          noUrl: '结果里没有图表链接。',
          multiple: '{index}/{total}',
          zoomIn: '放大',
          zoomOut: '缩小',
          fit: '适应',
          exportSvg: '导出 SVG',
          prevPage: '上一页',
          nextPage: '下一页',
          pages: '页面',
        },
        preview: {
          // The selector beside it lists modes, so this names the mode and the
          // action beside it names the destination; "draw.io" appears once.
          title: '图表',
          frame: 'draw.io 图表预览',
          loading: '正在解析图表…',
          failed: '这个文件里没有可显示的 draw.io 图表。',
          hint: '右上角的「打开方式」可以切换成纯文本。',
          edit: '在浏览器中打开',
          openDesktop: '在桌面版打开',
          opening: '正在打开…',
          opened: '已打开',
          openFailed: '打开失败',
          zoomIn: '放大',
          zoomOut: '缩小',
          fit: '适应',
          exportSvg: '导出 SVG',
          prevPage: '上一页',
          nextPage: '下一页',
          pages: '页面',
        },
      },
      en: {
        card: {
          title: 'draw.io diagram',
          subtitle: 'Drawn in this conversation · expand to preview',
          edit: 'Edit in browser',
          download: 'Download .drawio',
          openDesktop: 'Open in desktop',
          opening: 'Opening…',
          opened: 'Opened',
          openFailed: 'Could not open',
          expand: 'Expand preview',
          collapse: 'Collapse preview',
          modal: 'View in window',
          close: 'Close',
          pending: 'Drawing the diagram…',
          failed: 'The diagram was not created',
          noUrl: 'No diagram link in the result.',
          multiple: '{index}/{total}',
          zoomIn: 'Zoom in',
          zoomOut: 'Zoom out',
          fit: 'Fit',
          exportSvg: 'Export SVG',
          prevPage: 'Previous page',
          nextPage: 'Next page',
          pages: 'Pages',
        },
        preview: {
          title: 'Diagram',
          frame: 'draw.io diagram preview',
          loading: 'Reading the diagram…',
          failed: 'This file holds no draw.io diagram to show.',
          hint: 'Use “Open with” in the toolbar to read it as text.',
          edit: 'Open in browser',
          openDesktop: 'Open in desktop',
          opening: 'Opening…',
          opened: 'Opened',
          openFailed: 'Could not open',
          zoomIn: 'Zoom in',
          zoomOut: 'Zoom out',
          fit: 'Fit',
          exportSvg: 'Export SVG',
          prevPage: 'Previous page',
          nextPage: 'Next page',
          pages: 'Pages',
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
        title: () => fill('title'),
        subtitle: () => fill('subtitle'),
        edit: () => fill('edit'),
        download: () => fill('download'),
        openDesktop: () => fill('openDesktop'),
        opening: () => fill('opening'),
        opened: () => fill('opened'),
        openFailed: () => fill('openFailed'),
        expand: () => fill('expand'),
        collapse: () => fill('collapse'),
        modal: () => fill('modal'),
        close: () => fill('close'),
        pending: () => fill('pending'),
        failed: () => fill('failed'),
        noUrl: () => fill('noUrl'),
        index: (index, total) => fill('multiple', { index: index + 1, total }),
        // Language-neutral: the size of the drawing on screen, one pixel per
        // document pixel, which every draw.io user reads as 1:1.
        actualSize: () => '1:1',
        zoomIn: () => fill('zoomIn'),
        zoomOut: () => fill('zoomOut'),
        fit: () => fill('fit'),
        // The export control is an icon; this string is all a tooltip and a
        // screen reader get, so it names the action as well as the file.
        exportSvg: () => fill('exportSvg'),
        prevPage: () => fill('prevPage'),
        nextPage: () => fill('nextPage'),
        pages: () => fill('pages'),
      }
    }

    /** Resolve the document preview's strings, falling back the same way. */
    function previewLabels(t) {
      const fill = key => stringOf(t, 'preview.' + key, FALLBACK_PREVIEW[key])
      return {
        frame: () => fill('frame'),
        loading: () => fill('loading'),
        failed: () => fill('failed'),
        hint: () => fill('hint'),
        edit: () => fill('edit'),
        openDesktop: () => fill('openDesktop'),
        opening: () => fill('opening'),
        opened: () => fill('opened'),
        openFailed: () => fill('openFailed'),
        actualSize: () => '1:1',
        zoomIn: () => fill('zoomIn'),
        zoomOut: () => fill('zoomOut'),
        fit: () => fill('fit'),
        exportSvg: () => fill('exportSvg'),
        prevPage: () => fill('prevPage'),
        nextPage: () => fill('nextPage'),
        pages: () => fill('pages'),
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
      return match ? match[0].replace(/[),.;:]+$/, '') : null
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
    async function drawioUrlsOfXml(xml) {
      const fragment = await fragmentOfXml(xml)
      if (fragment === null) return null
      const viewer = new URL(VIEWER_ORIGIN)
      viewer.searchParams.set('lightbox', '1')
      viewer.searchParams.set('nav', '1')
      viewer.searchParams.set('border', '16')
      viewer.hash = fragment
      return { viewer: viewer.toString(), editor: EDITOR_ORIGIN + '#' + fragment }
    }

    // ------------------------------------------------------- turn projection --
    // Which diagram belongs to which Turn is derived from the session log, not
    // kept in client memory: a Turn-scoped Definition folds the Turn's tool
    // events, and `buildLocationData` publishes the result on that Turn. Every
    // Turn therefore renders its own panel, survives a reload, and cannot leak
    // into another Session.
    const drawioTurnDefinition = {
      kind: DRAWIO_TURN,
      match(event) {
        if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' }
        if (event.type === 'tool/call' || event.type === 'tool/result') {
          return { id: String(event.data.turn), role: 'update' }
        }
        return null
      },
      start(_context, match) {
        if (match.event.type !== 'turn/start') {
          throw new Error('drawioTurn start match must be turn/start')
        }
        return { turn: match.event.data.turn, pending: [], diagrams: [] }
      },
      update(context, match) {
        const state = context.state
        const event = match.event
        if (state === undefined) return state
        if (event.type === 'tool/call') {
          if (!DRAWIO_TOOLS.has(event.data.name)) return state
          return { ...state, pending: [...state.pending, event.data.callId] }
        }
        if (event.type === 'tool/result') {
          const callId = event.data.message?.toolCallId
          if (callId === undefined || !state.pending.includes(callId)) return state
          const pending = state.pending.filter(id => id !== callId)
          const editorUrl = editorUrlOf(textOf(event.data.message))
          const viewerUrl = editorUrl === null ? null : viewerUrlOf(editorUrl)
          if (viewerUrl === null) return { ...state, pending }
          return { ...state, pending, diagrams: [...state.diagrams, { callId, editorUrl, viewerUrl }] }
        }
        return state
      },
      buildLocationData(context, scope) {
        if (scope !== 'turn' || context.state === undefined) return null
        return {
          kind: 'turn',
          turn: context.state.turn,
          key: DRAWIO_TURN,
          value: { diagrams: context.state.diagrams },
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
      headActions: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flex: 'none',
      },
      // A text action, not a toolbar icon: the header has no 28px control row
      // and the format is the point, so the label carries it.
      headButton: {
        appearance: 'none',
        border: 0,
        margin: 0,
        padding: 0,
        background: 'transparent',
        color: 'var(--dsw-alias-brand-primary)',
        font: 'inherit',
        fontSize: 12,
        lineHeight: 1,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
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
    const VIEWER_SCRIPT = 'https://viewer.diagrams.net/js/viewer-static.min.js'
    // The stage is the fixed box the viewer fits the document into. A large one
    // keeps the retained SVG detailed when a pane scales it down.
    const STAGE_WIDTH = 1600
    const STAGE_HEIGHT = 2000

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
    // plain "no", not an error the preview should show.
    let desktopStatusPromise
    function desktopAvailable() {
      if (desktopStatusPromise === undefined) {
        desktopStatusPromise = fetch(HOST_STATUS, { headers: { accept: 'application/json' } })
          .then(response => (response.ok ? response.json() : { available: false }))
          .then(value => (value !== null && typeof value === 'object' && value.available === true
            ? value
            : { available: false }))
          .catch(() => ({ available: false }))
        void desktopStatusPromise.catch(() => { desktopStatusPromise = undefined })
      }
      return desktopStatusPromise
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
    const MERMAID_SCRIPT = 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js'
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

    /** One one-page document rendered to an SVG, or its loading/failure state. */
    function useDiagramSvg(xml) {
      const [rendered, setRendered] = React.useState({ kind: 'loading' })
      const source = typeof xml === 'string' ? xml : null
      React.useEffect(() => {
        let active = true
        setRendered({ kind: 'loading' })
        if (source === null) return undefined
        void diagramSvgOf(source).then(
          result => { if (active) setRendered({ kind: 'ready', ...result }) },
          () => {
            // The viewer script is the fast path (online and cached). When it
            // is blocked or unavailable, the Host can render the same page
            // with the installed Desktop, which keeps the preview local.
            void hostDiagramSvgOf(source).then(
              result => { if (active) setRendered({ kind: 'ready', ...result }) },
              () => { if (active) setRendered({ kind: 'failed' }) },
            )
          },
        )
        return () => { active = false }
      }, [source])
      return rendered
    }

    /** The pages of one preview document, or its loading/failure state. */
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
          return await pagesOfXml(documentXml)
        })().then(
          list => { if (active) setPages({ kind: 'ready', pages: list }) },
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
    function SvgIcon({ children, size = 14 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 14 14',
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

    // Neither a disk nor the word: a floppy says "save somewhere" and cannot say
    // "SVG" at this size, and three letters of a format are a smudge. So the
    // button says what it does — the drawing goes down into a file — which is
    // the one thing a mark in a 16px box can carry. The format is in the title
    // and the accessible name.
    const ExportSvgIcon = () =>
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
        touchAction: 'none',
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
    function ToolButton({ label, onClick, children, style, ...rest }) {
      const [hovered, setHovered] = React.useState(false)
      const [pressed, setPressed] = React.useState(false)
      const [ring, setRing] = React.useState(false)
      const state = pressed
        ? { background: 'var(--dsw-alias-interactive-bg-active)', color: 'var(--dsw-alias-label-primary)' }
        : hovered
          ? { background: 'var(--dsw-alias-interactive-bg-hover)', color: 'var(--dsw-alias-label-primary)' }
          : null
      return h(
        'button',
        {
          ...rest,
          type: 'button',
          title: label,
          'aria-label': label,
          onClick,
          onPointerEnter: () => setHovered(true),
          onPointerLeave: () => {
            setHovered(false)
            setPressed(false)
          },
          onPointerDown: event => { if (event.button === 0) setPressed(true) },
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
            ...zoomStyles.button,
            // The browser's own ring is a fuzzy halo on a 26px control; the
            // token ring below replaces it, and only while it is warranted.
            outline: 'none',
            ...state,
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
     * The rendered document in a scrollable surface the user zooms and pans.
     *
     * The surface is sized document × scale, so the scroll range covers every
     * pixel of the drawing: the frame is the only clipper, and its scrollbars
     * reach both ends. A zoom keeps the point under the pointer steady, and the
     * Fit / 1:1 button alternates between the whole drawing and its real pixel
     * size — 1:1 is the stage scale inverted, since the surface scales an SVG
     * the viewer already drew for its stage.
     */
    function ZoomSurface({ rendered, style, labels, pagerInfo }) {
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
        // The 24px is the surface's own gutter: at fit the drawing never sits
        // against the frame's edge, so its outer border stays readable.
        const width = Math.max(32, frame.clientWidth - 24)
        const height = Math.max(32, frame.clientHeight - 24)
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
        const onKeyDown = event => { if (event.key === 'Escape') setListOpen(false) }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [listOpen])
      React.useEffect(() => { setListOpen(false) }, [pageIndex])

      const onPointerDown = event => {
        const frame = frameRef.current
        if (frame === null || event.button !== 0) return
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

      // A one-page document has nothing to page: the control appears only when
      // the file holds more than one page, so a single-page preview stays bare.
      // The count itself is the third control — a narrow pane cannot afford a
      // second entry point next to two steppers that already do the same thing.
      const pager = pagerInfo === null || pagerInfo === undefined
        ? null
        : h('div', { ref: pagerRef, style: { ...zoomStyles.group, position: 'relative' } },
            h(ToolButton, { label: labels.prevPage(), onClick: pagerInfo.prev, style: { padding: 0 } }, h(ChevronLeft, {})),
            h(
              ToolButton,
              {
                label: labels.pages(),
                'aria-haspopup': 'listbox',
                'aria-expanded': listOpen,
                onClick: () => setListOpen(value => !value),
                style: { gap: 3, padding: '0 5px' },
              },
              h('span', null, (pagerInfo.index + 1) + '/' + pagerInfo.total),
              caret,
            ),
            h(ToolButton, { label: labels.nextPage(), onClick: pagerInfo.next, style: { padding: 0 } }, h(ChevronRight, {})),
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

      // Export the drawing as it is on screen. The surface holds a live SVG at
      // its natural size — the zoom is a CSS transform — so a clone with the
      // width/height forced back is exactly the picture the user is looking at.
      const surfaceSvg = () => {
        const host = surfaceRef.current
        const node = host === null ? null : host.querySelector('svg')
        if (node === null) return null
        const clone = node.cloneNode(true)
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        clone.setAttribute('width', String(rendered.width))
        clone.setAttribute('height', String(rendered.height))
        clone.removeAttribute('style')
        return { clone, width: rendered.width, height: rendered.height }
      }

      const fileBase = () => {
        const name = typeof labels.title === 'function' ? labels.title() : ''
        return name === '' ? 'diagram' : name
      }

      const download = (blob, name) => {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = name
        link.rel = 'noopener'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
      }

      const exportSvg = () => {
        const picked = surfaceSvg()
        if (picked === null) return
        const markup = '<?xml version="1.0" encoding="UTF-8"?>\n' +
          new XMLSerializer().serializeToString(picked.clone)
        download(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), fileBase() + '.svg')
      }

      const exportTools = h('div', { style: zoomStyles.group },
        h(ToolButton, { label: labels.exportSvg(), onClick: exportSvg, style: { padding: 0 } }, h(ExportSvgIcon, {})),
      )

      return h(
        'div',
        { style: { position: 'relative', ...style } },
        h(
          'div',
          {
            ref: frameRef,
            style: zoomStyles.frame,
            onPointerDown,
            onPointerMove,
            onPointerUp: endDrag,
            onPointerCancel: endDrag,
            onPointerLeave: event => { if (drag.current !== null) endDrag(event) },
          },
          h('div', { ref: surfaceRef, style: zoomStyles.surface }),
        ),
        h('div', { style: zoomStyles.tools },
          pager,
          exportTools,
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
      )
    }

    /**
     * One diagram preview: the same-page surface when the viewer script runs,
     * and the framed viewer when it does not (offline, or a policy that blocks
     * the script). The fallback keeps the previous behaviour rather than
     * leaving a hole where a diagram should be.
     */
    function DiagramView({ xml, editorUrl, title, labels, status, style }) {
      // Three payloads reach this component: a document (a `.drawio` file, or a
      // `#R…` link), Mermaid source (`#create={"type":"mermaid"}`), and anything
      // else — CSV, above all — which only the viewer application can import.
      const payload = React.useMemo(() => payloadOf(editorUrl), [editorUrl])
      const mermaid = payload !== null && payload.kind === 'create' && payload.spec.type === 'mermaid'
        ? payload.spec
        : null
      const mermaidRendered = useMermaidSvg(mermaid)
      const selfRendered = typeof xml === 'string' || (payload !== null && payload.kind === 'document')
      const pages = useDiagramPages(xml, selfRendered ? editorUrl : '')
      const [index, setIndex] = React.useState(0)
      const total = pages.kind === 'ready' ? pages.pages.length : 0
      const settled = total > 0 ? Math.min(index, total - 1) : 0
      const page = total > 0 ? pages.pages[settled] : null
      const rendered = useDiagramSvg(page === null ? null : page.xml)
      // A new document starts at its first page rather than at the old index.
      React.useEffect(() => { setIndex(0) }, [pages])
      const active = mermaid === null ? rendered : mermaidRendered
      if (active.kind === 'ready') {
        return h(ZoomSurface, {
          rendered: active,
          style,
          labels,
          // A Mermaid diagram is one drawing: it has no pages to page through.
          pagerInfo: mermaid === null && total > 1
            ? {
                index: settled,
                total,
                items: pages.pages.map(entry => entry.name ?? ''),
                prev: () => setIndex(value => (value - 1 + total) % total),
                next: () => setIndex(value => (value + 1) % total),
                go: position => setIndex(position),
              }
            : null,
        })
      }
      // A document that produced no page, or one that failed to render, is a
      // failure rather than a slow load: without this the preview would sit on
      // the loading line forever, because no page ever reaches the renderer.
      const failed = mermaid === null
        ? !selfRendered || pages.kind === 'failed' || rendered.kind === 'failed'
        : mermaidRendered.kind === 'failed'
      if (failed) {
        const viewerUrl = typeof editorUrl === 'string' ? viewerUrlOf(editorUrl) : null
        if (viewerUrl === null) return h('p', { style: styles.previewLine }, status.failed)
        return h(FittedFrame, { src: viewerUrl, title, ...FRAME_PROPS, style: { height: '100%', minHeight: 240, ...style } })
      }
      return h('p', { style: { ...styles.previewLine, minHeight: 120 } }, status.loading)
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

    /** The document behind a card, as a .drawio file the user can open. */
    function downloadXmlFile(name, xml) {
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.rel = 'noopener'
      document.body.appendChild(link)
      link.click()
      link.remove()
      // The click starts the download; the blob can go shortly after.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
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

    function useDesktopStatus() {
      const [status, setStatus] = React.useState(null)
      React.useEffect(() => {
        let active = true
        void desktopAvailable().then(
          value => { if (active) setStatus(value) },
          () => { if (active) setStatus({ available: false }) },
        )
        return () => { active = false }
      }, [])
      return status
    }

    function DownloadButton({ xml, labels }) {
      if (xml === null) return null
      if (xml === undefined) {
        // Reserve the label's width while the fragment is inflated, so the
        // Edit link beside it does not jump once the action appears.
        return h('span', { style: { ...styles.headButton, visibility: 'hidden' }, 'aria-hidden': 'true' }, labels.download())
      }
      return h(
        'button',
        {
          type: 'button',
          style: styles.headButton,
          title: labels.download(),
          'aria-label': labels.download(),
          onClick: () => downloadXmlFile('diagram.drawio', xml),
        },
        labels.download(),
      )
    }

    function OpenDesktopButton({ xml, labels }) {
      const status = useDesktopStatus()
      const [phase, setPhase] = React.useState('idle')
      const [reason, setReason] = React.useState('')
      React.useEffect(() => {
        if (phase !== 'opened' && phase !== 'failed') return undefined
        const timer = setTimeout(() => setPhase('idle'), phase === 'opened' ? 1500 : 3000)
        return () => clearTimeout(timer)
      }, [phase])
      if (status === null || status.available !== true || typeof xml !== 'string') return null
      const label = phase === 'opening'
        ? labels.opening()
        : phase === 'opened'
          ? labels.opened()
          : phase === 'failed'
            ? labels.openFailed()
            : labels.openDesktop()
      const open = async () => {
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
      }
      return h(
        'button',
        {
          type: 'button',
          style: { ...styles.headButton, cursor: phase === 'opening' ? 'default' : 'pointer' },
          title: phase === 'failed' ? reason : labels.openDesktop(),
          'aria-label': label,
          'aria-busy': phase === 'opening',
          disabled: phase === 'opening',
          onClick: open,
        },
        label,
      )
    }

    function CardActions({ editorUrl, labels }) {
      const xml = useDocumentXml(editorUrl)
      return h(
        'div',
        { style: styles.headActions },
        h(DownloadButton, { xml, labels }),
        h(OpenDesktopButton, { xml, labels }),
        h('a', { href: editorUrl, target: '_blank', rel: 'noreferrer', style: styles.link }, labels.edit(), ' ↗'),
      )
    }

    function Header({ editorUrl, labels }) {
      return h(
        'div',
        { style: styles.head },
        h('span', null, labels.title()),
        editorUrl ? h(CardActions, { editorUrl, labels }) : null,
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
    const ExpandIcon = () =>
      h(
        SvgIcon,
        {},
        h('path', { d: 'M2.5 5.5 V2.5 H5.5' }),
        h('path', { d: 'M8.5 2.5 H11.5 V5.5' }),
        h('path', { d: 'M2.5 8.5 V11.5 H5.5' }),
        h('path', { d: 'M8.5 11.5 H11.5 V8.5' }),
      )
    // An arrow leaving its box: the destination is another application, which
    // the row's own expand glyph (four corners) would not say.
    const ExternalIcon = () =>
      h(
        SvgIcon,
        { size: 12 },
        h('path', { d: 'M5.5 2.5 H11.5 V8.5' }),
        h('path', { d: 'M11.5 2.5 L2.5 11.5' }),
      )
    const CloseIcon = () => h(SvgIcon, {}, h('path', { d: 'M3.5 3.5 L10.5 10.5' }), h('path', { d: 'M10.5 3.5 L3.5 10.5' }))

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
      iconButton: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer',
        padding: 4,
        borderRadius: 6,
      },
      body: { borderTop: '1px solid var(--dsw-alias-border-l1)' },
      scrim: {
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      },
      // The dialog is where a diagram is actually read, so it takes nearly the
      // whole window: the padded scrim is its only margin and the flex item
      // fills that box exactly. 100vw minus a padding would overflow a window
      // whose scrollbar already eats part of the viewport; 100% of the padded
      // scrim cannot.
      modal: {
        width: '100%',
        height: '100%',
        maxWidth: 2600,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 12,
        overflow: 'hidden',
      },
    }

    function DiagramPanel({ diagram, index, total, labels }) {
      const [open, setOpen] = React.useState(false)
      const [modal, setModal] = React.useState(false)
      const xml = useDocumentXml(diagram.editorUrl)

      React.useEffect(() => {
        if (!modal) return
        const onKey = event => { if (event.key === 'Escape') setModal(false) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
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
        h(DownloadButton, { xml, labels }),
        h(OpenDesktopButton, { xml, labels }),
        h('a', { href: diagram.editorUrl, target: '_blank', rel: 'noreferrer', style: styles.link }, labels.edit()),
        h(
          'button',
          {
            type: 'button',
            style: barStyles.iconButton,
            title: labels.modal(),
            'aria-label': labels.modal(),
            onClick: () => setModal(true),
          },
          h(ExpandIcon, {}),
        ),
        h(
          'button',
          {
            type: 'button',
            style: barStyles.iconButton,
            title: open ? labels.collapse() : labels.expand(),
            'aria-label': open ? labels.collapse() : labels.expand(),
            'aria-expanded': open,
            onClick: () => setOpen(value => !value),
          },
          h(open ? ChevronUp : ChevronDown, {}),
        ),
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
              { style: barStyles.scrim, onClick: () => setModal(false) },
              h(
                'div',
                {
                  style: barStyles.modal,
                  role: 'dialog',
                  'aria-modal': 'true',
                  'aria-label': title,
                  onClick: event => event.stopPropagation(),
                },
                h(
                  'div',
                  { style: styles.head },
                  h('span', null, title),
                  h(
                    'button',
                    {
                      type: 'button',
                      style: barStyles.iconButton,
                      onClick: () => setModal(false),
                      'aria-label': labels.close(),
                      title: labels.close(),
                    },
                    h(CloseIcon, {}),
                  ),
                ),
                // The dialog is user-initiated and covers the viewport, so lazy
                // loading buys nothing here; the shared frame still waits for a
                // real box and rebuilds itself if that box changes.
                h(DiagramView, {
                  editorUrl: diagram.editorUrl,
                  title,
                  labels,
                  status: { loading: labels.pending(), failed: labels.failed() },
                  style: { flex: 1, minHeight: 0 },
                }),
              ),
            )
          : null,
      )
    }

    function TurnPreview(props) {
      const labels = labelsFor(props.t)
      const turn = props && props.turn
      const data = turnDataOf(turn, DRAWIO_TURN)
      const diagrams = data && Array.isArray(data.diagrams) ? data.diagrams : []
      if (diagrams.length === 0) return null
      return h(
        'div',
        { style: { margin: '6px 0' } },
        diagrams.map((diagram, index) =>
          h(DiagramPanel, { key: diagram.callId, diagram, index, total: diagrams.length, labels }),
        ),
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
      // `undefined` until the owner delivers bytes, `null` when they hold no
      // draw.io document (a renamed file, an empty file, a dropped write).
      const xml = React.useMemo(() => {
        if (content === undefined || content === null || content.kind !== 'bytes') return undefined
        return diagramXmlOf(new TextDecoder().decode(content.data))
      }, [content])
      const [built, setBuilt] = React.useState(undefined)

      React.useEffect(() => {
        if (xml === undefined) {
          setBuilt(undefined)
          return
        }
        if (xml === null) {
          setBuilt({ xml: null, url: null })
          return
        }
        let active = true
        void drawioUrlsOfXml(xml).then(
          urls => { if (active) setBuilt({ xml, url: urls === null ? null : urls.viewer, editor: urls === null ? null : urls.editor }) },
          () => { if (active) setBuilt({ xml, url: null, editor: null }) },
        )
        return () => { active = false }
      }, [xml])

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

    // The framed viewer shows the whole page at the Sidebar's width, so a dense
    // diagram is read in the editor instead of squeezed into the pane. Same
    // destination and same fragment as the conversation card's own button.
    function OpenFileDesktopButton({ address, labels }) {
      const status = useDesktopStatus()
      const [phase, setPhase] = React.useState('idle')
      const [reason, setReason] = React.useState('')
      const [hovered, setHovered] = React.useState(false)
      const [focused, setFocused] = React.useState(false)
      React.useEffect(() => {
        if (phase !== 'opened' && phase !== 'failed') return undefined
        const timer = setTimeout(() => setPhase('idle'), phase === 'opened' ? 1500 : 3000)
        return () => clearTimeout(timer)
      }, [phase])
      if (status === null || status.available !== true || typeof address !== 'string') return null
      const label = phase === 'opening'
        ? labels.opening()
        : phase === 'opened'
          ? labels.opened()
          : phase === 'failed'
            ? labels.openFailed()
            : labels.openDesktop()
      const open = async () => {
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
      }
      return h(
        'button',
        {
          type: 'button',
          style: {
            ...styles.toolbarAction,
            appearance: 'none',
            border: 0,
            font: 'inherit',
            fontSize: 12,
            background: hovered || focused ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
            cursor: phase === 'opening' ? 'default' : 'pointer',
          },
          title: phase === 'failed' ? reason : labels.openDesktop(),
          'aria-label': label,
          'aria-busy': phase === 'opening',
          disabled: phase === 'opening',
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          onClick: open,
        },
        label,
      )
    }

    function DrawioOpen(props) {
      const labels = previewLabels(props && props.t)
      const content = props && props.content
      const address = props && props.resourceAddress
      const xml = React.useMemo(() => {
        if (content === undefined || content === null || content.kind !== 'bytes') return undefined
        return diagramXmlOf(new TextDecoder().decode(content.data))
      }, [content])
      const [editor, setEditor] = React.useState(undefined)
      const [hovered, setHovered] = React.useState(false)
      const [focused, setFocused] = React.useState(false)

      React.useEffect(() => {
        if (xml === undefined || xml === null) return
        let active = true
        void drawioUrlsOfXml(xml).then(
          urls => { if (active) setEditor(urls === null ? null : urls.editor) },
          () => { if (active) setEditor(null) },
        )
        return () => { active = false }
      }, [xml])

      // The desktop action only needs the file address, so it is not held back
      // by the browser link's fragment (which needs CompressionStream).
      const desktop = h(OpenFileDesktopButton, { address, labels })
      if (typeof editor !== 'string') return desktop
      return h(
        React.Fragment,
        null,
        h(
          'a',
          {
            href: editor,
            target: '_blank',
            rel: 'noreferrer',
            // Keyboard focus gets the same surface a pointer gets on hover, so the
            // control is findable without reaching for the mouse.
            style: {
              ...styles.toolbarAction,
              background: hovered || focused ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
            },
            onMouseEnter: () => setHovered(true),
            onMouseLeave: () => setHovered(false),
            onFocus: () => setFocused(true),
            onBlur: () => setFocused(false),
          },
          labels.edit(),
          h(ExternalIcon, {}),
        ),
        desktop,
      )
    }

    return {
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
  },
})
