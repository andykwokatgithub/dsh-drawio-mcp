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

    // Visible text goes through the Client locale service; these strings are the
    // registered dictionaries and, for a profile without that service, the
    // fallback the components read directly.
    const DICTIONARY = {
      zh: {
        card: {
          title: 'draw.io 图表',
          subtitle: '对话内生成 · 点开展开预览',
          edit: '在浏览器中编辑',
          expand: '展开预览',
          collapse: '收起预览',
          modal: '以窗口查看',
          close: '关闭',
          pending: '正在生成图表…',
          failed: '这张图没有生成成功',
          noUrl: '结果里没有图表链接。',
          multiple: '{index}/{total}',
        },
        preview: {
          // The selector beside it lists modes, so this names the mode and the
          // action beside it names the destination; "draw.io" appears once.
          title: '图表',
          frame: 'draw.io 图表预览',
          loading: '正在解析图表…',
          failed: '这个文件里没有可显示的 draw.io 图表。',
          hint: '右上角的「打开方式」可以切换成纯文本。',
          edit: '在 draw.io 中打开',
        },
      },
      en: {
        card: {
          title: 'draw.io diagram',
          subtitle: 'Drawn in this conversation · expand to preview',
          edit: 'Edit in browser',
          expand: 'Expand preview',
          collapse: 'Collapse preview',
          modal: 'View in window',
          close: 'Close',
          pending: 'Drawing the diagram…',
          failed: 'The diagram was not created',
          noUrl: 'No diagram link in the result.',
          multiple: '{index}/{total}',
        },
        preview: {
          title: 'Diagram',
          frame: 'draw.io diagram preview',
          loading: 'Reading the diagram…',
          failed: 'This file holds no draw.io diagram to show.',
          hint: 'Use “Open with” in the toolbar to read it as text.',
          edit: 'Open in draw.io',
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
        expand: () => fill('expand'),
        collapse: () => fill('collapse'),
        modal: () => fill('modal'),
        close: () => fill('close'),
        pending: () => fill('pending'),
        failed: () => fill('failed'),
        noUrl: () => fill('noUrl'),
        index: (index, total) => fill('multiple', { index: index + 1, total }),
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
        // The editor link carries `border=10`, a page margin meant for a tab that
        // has the whole window. In a frame the margin is dead space the viewer
        // still counts when it fits the page, so the framed page sits larger than
        // its box and loses its left edge. The sidebar preview already frames with
        // `border=0`; the card and the modal must frame the same way.
        viewer.searchParams.set('border', '0')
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
      viewer.searchParams.set('border', '0')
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
      frame: { display: 'block', width: '100%', border: 'none', background: 'var(--dsw-alias-bg-layer-2)' },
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

    function Header({ editorUrl, labels }) {
      return h(
        'div',
        { style: styles.head },
        h('span', null, labels.title()),
        editorUrl
          ? h('a', { href: editorUrl, target: '_blank', rel: 'noreferrer', style: styles.link }, labels.edit(), ' ↗')
          : null,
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
      const viewerUrl = editorUrl === null ? null : viewerUrlOf(editorUrl)
      if (viewerUrl === null) {
        return h('div', { style: styles.card }, h(Header, { labels }), h('div', { style: styles.note }, labels.noUrl()))
      }
      return h(
        'div',
        { style: styles.card },
        h(Header, { editorUrl, labels }),
        h('iframe', {
          src: viewerUrl,
          title: labels.title(),
          ...FRAME_PROPS,
          style: { ...styles.frame, height: 340 },
        }),
      )
    }

    // ------------------------------------------------- turn-tail preview --
    // The row's controls are 14px outlined glyphs drawn here rather than font
    // characters: a caret and a diagonal arrow thin out and drift off-baseline
    // as soon as the browser substitutes another font.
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
        padding: 24,
      },
      modal: {
        width: 'min(1400px, 94vw)',
        height: '86vh',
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

      React.useEffect(() => {
        if (!modal) return
        const onKey = event => { if (event.key === 'Escape') setModal(false) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [modal])

      // draw.io's viewer fits the page exactly once, when it loads, to the box it
      // measures then — and never again. So the frame must not exist until the
      // dialog has a real box: an iframe loaded while its slot is still 0×0 keeps
      // a 100% zoom that neither the browser nor the viewer ever revisits, which
      // is the page sitting oversized in the dialog with both sides cut off.
      // Once the frame is up, a box that changes size (a sidebar opening, a window
      // resize) reloads it for the same reason.
      const [ready, setReady] = React.useState(false)
      const [frameKey, setFrameKey] = React.useState(0)
      const frameBox = React.useRef(null)

      React.useEffect(() => {
        if (!modal) {
          setReady(false)
          return undefined
        }
        const measurable = () => {
          const node = frameBox.current
          if (node === null) return false
          const rect = node.getBoundingClientRect()
          if (rect.width < 2 || rect.height < 2) return false
          setReady(true)
          return true
        }
        if (measurable()) return undefined
        const schedule = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : callback => setTimeout(callback, 16)
        const cancel = typeof cancelAnimationFrame === 'function'
          ? cancelAnimationFrame
          : clearTimeout
        let handle = schedule(function poll() { if (!measurable()) handle = schedule(poll) })
        return () => cancel(handle)
      }, [modal])

      React.useEffect(() => {
        if (!ready) return undefined
        const node = frameBox.current
        if (node === null || typeof ResizeObserver !== 'function') return undefined
        let size = node.getBoundingClientRect()
        let timer
        const observer = new ResizeObserver(() => {
          const next = node.getBoundingClientRect()
          if (Math.abs(next.width - size.width) < 2 && Math.abs(next.height - size.height) < 2) return
          size = next
          clearTimeout(timer)
          timer = setTimeout(() => setFrameKey(key => key + 1), 250)
        })
        observer.observe(node)
        return () => {
          clearTimeout(timer)
          observer.disconnect()
        }
      }, [ready])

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
              h('iframe', { src: diagram.viewerUrl, title, ...FRAME_PROPS, style: { ...styles.frame, height: 380 } }),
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
                h(
                  'div',
                  {
                    ref: frameBox,
                    style: { flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' },
                  },
                  ready
                    ? h('iframe', {
                        key: frameKey,
                        src: diagram.viewerUrl,
                        title,
                        ...FRAME_PROPS,
                        // The dialog is user-initiated and covers the viewport, so
                        // lazy loading buys nothing and can start the viewer before
                        // its slot has a size.
                        loading: 'eager',
                        style: { display: 'block', width: '100%', height: '100%', border: 'none' },
                      })
                    : null,
                ),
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
          urls => { if (active) setBuilt({ xml, url: urls === null ? null : urls.viewer }) },
          () => { if (active) setBuilt({ xml, url: null }) },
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
      if (built.url === null) return unsupported
      return h('iframe', {
        src: built.url,
        // Two `.drawio` tabs would otherwise share one accessible name.
        title: name === null ? labels.frame() : name + ' — ' + labels.frame(),
        ...FRAME_PROPS,
        style: { ...styles.frame, height: '100%', minHeight: 240 },
      })
    }

    // The framed viewer shows the whole page at the Sidebar's width, so a dense
    // diagram is read in the editor instead of squeezed into the pane. Same
    // destination and same fragment as the conversation card's own button.
    function DrawioOpen(props) {
      const labels = previewLabels(props && props.t)
      const content = props && props.content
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

      // The toolbar stays as it is until the address exists; a disabled stub
      // would shift the reload button beside it.
      if (typeof editor !== 'string') return null
      return h(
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
