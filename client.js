window.__ModuleLoader__.load({
  id: '@local/drawio-mcp',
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
      },
    }
    const FALLBACK = DICTIONARY.zh.card

    /** Resolve the card's strings, falling back when no locale service is present. */
    function labelsFor(t) {
      const read = key => {
        if (typeof t !== 'function') return undefined
        try {
          const value = t('card.' + key)
          return value === 'card.' + key ? undefined : value
        } catch {
          return undefined
        }
      }
      const fill = (key, params) => {
        let text = read(key)
        if (typeof text !== 'string' || text.length === 0) text = FALLBACK[key]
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
        const viewer = new URL('https://viewer.diagrams.net/')
        viewer.hash = source.hash
        viewer.searchParams.set('lightbox', '1')
        viewer.searchParams.set('nav', '1')
        return viewer.toString()
      } catch {
        return null
      }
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
    }

    // The viewer loads the whole diagram itself, so the frame never needs the
    // referring page, and it must not load until the user asks for it.
    const FRAME_PROPS = {
      loading: 'lazy',
      referrerPolicy: 'no-referrer',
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
                h('iframe', { src: diagram.viewerUrl, title, ...FRAME_PROPS, style: { ...styles.frame, flex: 1, minHeight: 0 } }),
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

    return {
      inject: ['slots'],
      apply(ctx) {
        const locale = ctx.get('locale')
        if (locale !== undefined && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(LOCALE_NS, DICTIONARY), 'drawio: dictionaries')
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
