/**
 * Client half of @local/dsh-chat-zoom-wider-composer.
 *
 * Three features, all through the theme's published CSS axis:
 *
 * 1. Frozen 140% composer: the main conversation's input card and the dock
 *    cards above it (queue, todo) are fixed at 1.4x the host base width
 *    (capped at 85vw) plus the original +160px widening, by re-binding
 *    `--dsh-composer-card-max-width` on the conversation body. The width
 *    buttons never change it. Height is never changed.
 *
 * 2. Chat text zoom: an A-/100%/A+ control in `conversation.composer.dock`
 *    scales the chat flow typography between 80% and 160% in 5% steps. The
 *    override follows the theme's derivation in ui-theme
 *    gradient-shadow-text.css: primary/secondary/code sizes and deltas, plus
 *    the markdown token ladder, all computed from the Settings font size
 *    multiplied by the zoom factor, so the Settings preference and this zoom
 *    compose.
 *
 * 3. Chat width zoom: an independent 宽-/100%/宽+ control (main conversation
 *    only) scales the body's width axis (--dsh-chat-content-width-resolved /
 *    --dsh-chat-content-width) between 60% and 150% in 5% steps on an
 *    unclamped base, capped at 130vw, and reclaims the transcript scroller's
 *    side padding, so the message column, message bubbles, and wide tables
 *    widen toward the panel edges while the composer stays frozen. Writing
 *    the resolved axis on the body keeps DSH 0.3's end-reserve calculation
 *    (right-hand room for a pinned session panel) consistent with the zoom.
 *    The host width drag handles are hidden while the override is active
 *    because their geometry reads the unzoomed axis on the parent element.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-chat-zoom-wider-composer',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'chat-zoom-wider-composer'
    const DEFAULT_FACTOR = 1

    const dictionaries = {
      zh: {
        ariaLabel: '聊天内容缩放',
        zoomIn: '放大聊天内容',
        zoomOut: '缩小聊天内容',
        reset: '恢复 100%',
        widthAria: '聊天内容宽度',
        widthIn: '加宽聊天内容',
        widthOut: '收窄聊天内容',
        widthReset: '恢复宽度 100%',
        widthInLabel: '宽+',
        widthOutLabel: '宽\u2212',
        widthValuePrefix: '宽',
      },
      en: {
        ariaLabel: 'Chat content zoom',
        zoomIn: 'Enlarge chat content',
        zoomOut: 'Shrink chat content',
        reset: 'Reset to 100%',
        widthAria: 'Chat content width',
        widthIn: 'Widen chat content',
        widthOut: 'Narrow chat content',
        widthReset: 'Reset width to 100%',
        widthInLabel: 'W+',
        widthOutLabel: 'W\u2212',
        widthValuePrefix: 'W',
      },
    }

    /* ---- per-browser persisted factor stores ---- */

    function createStoredFactor(storageKey, min, max, step) {
      const listeners = new Set()
      let value = readFactor()

      function clamp(next) {
        const stepped = Math.round(next / step) * step
        return Math.min(max, Math.max(min, stepped))
      }

      function readFactor() {
        try {
          const raw = localStorage.getItem(storageKey)
          if (raw !== null) {
            const parsed = Number.parseFloat(raw)
            if (Number.isFinite(parsed)) return clamp(parsed)
          }
        } catch {
          /* storage unavailable */
        }
        return DEFAULT_FACTOR
      }

      function set(next) {
        const clamped = clamp(next)
        if (clamped === value) return
        value = clamped
        try {
          localStorage.setItem(storageKey, String(clamped))
        } catch {
          /* storage unavailable */
        }
        for (const listener of [...listeners]) listener()
      }

      function subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      }

      function use() {
        if (typeof React.useSyncExternalStore === 'function') {
          return React.useSyncExternalStore(subscribe, () => value)
        }
        /* Fallback for older React builds. */
        const [, force] = React.useReducer((counter) => counter + 1, 0)
        React.useEffect(() => subscribe(force), [])
        return value
      }

      return { get: () => value, set, subscribe, use }
    }

    const textZoom = createStoredFactor('dsh.chat-zoom-wider-composer.zoom', 0.8, 1.6, 0.05)
    const widthFactor = createStoredFactor('dsh.chat-zoom-wider-composer.width', 0.6, 1.5, 0.05)

    /* ---- stylesheets ---- */

    function readBodySize(name, fallback) {
      try {
        const value = getComputedStyle(document.body).getPropertyValue(name).trim()
        const parsed = Number.parseFloat(value)
        if (Number.isFinite(parsed) && parsed > 0) return parsed
      } catch {
        /* unavailable */
      }
      return fallback
    }

    function px(value) {
      return `${Math.round(value * 100) / 100}px`
    }

    /**
     * Static styles: the frozen 140% composer axis and the control chrome.
     * The composer no longer follows the width buttons: its cap is fixed at
     * 1.4x the host base width (the look kept from the 140% width step),
     * capped at 85vw, plus the original +160px widening (192px offset from
     * the axis). Only the composer stack reads this variable; the transcript
     * column reads --dsh-chat-content-width, which the width control owns.
     *
     * Declared on the Conversation body ([data-conversation-content]) because
     * DSH 0.3 no longer inherits the width inputs (--dsh-chat-user-width,
     * --dsh-conversation-column-width): they exist only on the body itself.
     * Control styles use theme tokens only and plugin-prefixed classes.
     */
    const STATIC_CSS = `
[data-slot='main.conversation'] [data-conversation-content] {
  --dsh-chat-base-width: var(--dsh-chat-user-width, clamp(680px, calc(var(--dsh-conversation-column-width, 0px) * 0.64), 920px));
  --dsh-composer-card-max-width: calc(min(calc(var(--dsh-chat-base-width) * 1.4), 85vw) + 192px);
}

.wcz-root {
  display: inline-flex;
  align-items: center;
}

.wcz-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.wcz-group + .wcz-group {
  margin-left: 10px;
}

.wcz-btn,
.wcz-value {
  box-sizing: border-box;
  height: 22px;
  padding: 0 6px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: var(--dsw-font-family);
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
}

.wcz-value {
  font-variant-numeric: tabular-nums;
}

@media (hover: hover) {
  .wcz-btn:hover:not(:disabled),
  .wcz-value:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

.wcz-btn:disabled,
.wcz-value:disabled {
  opacity: 0.4;
  cursor: default;
}
`

    /**
     * Text zoom overrides scoped to the chat flow slot. At 100% nothing is
     * emitted so the Settings font preference works exactly as shipped.
     * Values follow the derivations in @deepseek-ai/dsh-client-ui-theme
     * (styles/gradient-shadow-text.css), scaled by the zoom factor:
     *   primary        = base * zoom
     *   delta          = primary - 14
     *   secondary      = min(primary - 1, max(13, primary - 2))
     *   secondaryDelta = secondary - 13
     *   code           = codeBase * zoom
     *   codeDelta      = code - 11
     */
    function textOverrides() {
      const zoom = textZoom.get()
      if (zoom === DEFAULT_FACTOR) return ''
      const base = readBodySize('--dsh-content-font-size', 14)
      const codeBase = readBodySize('--dsh-code-font-size', 11)
      const primary = base * zoom
      const delta = primary - 14
      const secondary = Math.min(primary - 1, Math.max(13, primary - 2))
      const secondaryDelta = secondary - 13
      const code = codeBase * zoom
      const codeDelta = code - 11

      const D = 'var(--dsh-content-font-delta)'
      const DS = 'var(--dsh-content-font-delta-secondary)'
      const CD = 'var(--dsh-code-font-delta)'
      const F = 'var(--dsh-content-font-size)'
      const S = 'var(--dsh-content-font-size-secondary)'
      const C = 'var(--dsh-code-font-size)'
      const FAM = 'var(--dsw-font-family)'
      /* The theme's code tokens reference this name verbatim. */
      const CODE_FAM = 'var(--ds-font-family-code)'

      const vars = [
        ['--dsh-content-font-size', px(primary)],
        ['--dsh-content-font-delta', px(delta)],
        ['--dsh-content-font-size-secondary', px(secondary)],
        ['--dsh-content-font-delta-secondary', px(secondaryDelta)],
        ['--dsh-code-font-size', px(code)],
        ['--dsh-code-font-delta', px(codeDelta)],
        ['--dsw-font-markdown-h1', `700 calc(21px + ${D}) / calc(30px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-h1-font-size', `calc(21px + ${D})`],
        ['--dsw-font-markdown-h1-line-height', `calc(30px + ${D})`],
        ['--dsw-font-markdown-h2', `700 calc(19px + ${D}) / calc(28px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-h2-font-size', `calc(19px + ${D})`],
        ['--dsw-font-markdown-h2-line-height', `calc(28px + ${D})`],
        ['--dsw-font-markdown-h3', `700 calc(18px + ${D}) / calc(26px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-h3-font-size', `calc(18px + ${D})`],
        ['--dsw-font-markdown-h3-line-height', `calc(26px + ${D})`],
        ['--dsw-font-markdown-h4', `600 ${F} / calc(24px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-h4-font-size', F],
        ['--dsw-font-markdown-h4-line-height', `calc(24px + ${D})`],
        ['--dsw-font-markdown-base', `${F} / calc(24px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-base-font-size', F],
        ['--dsw-font-markdown-base-line-height', `calc(24px + ${D})`],
        ['--dsw-font-markdown-base-strong', `600 ${F} / calc(24px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-base-strong-font-size', F],
        ['--dsw-font-markdown-base-strong-line-height', `calc(24px + ${D})`],
        ['--dsw-font-markdown-base-italic', `italic 400 ${F} / calc(24px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-base-italic-font-size', F],
        ['--dsw-font-markdown-base-italic-line-height', `calc(24px + ${D})`],
        ['--dsw-font-markdown-base-strong-italic', `italic 600 ${F} / calc(24px + ${D}) ${FAM}`],
        ['--dsw-font-markdown-base-strong-italic-font-size', F],
        ['--dsw-font-markdown-base-strong-italic-line-height', `calc(24px + ${D})`],
        ['--dsw-font-markdown-table', `${S} / calc(22px + ${DS}) ${FAM}`],
        ['--dsw-font-markdown-table-font-size', S],
        ['--dsw-font-markdown-table-line-height', `calc(22px + ${DS})`],
        ['--dsw-font-markdown-table-head', `500 ${S} / calc(22px + ${DS}) ${FAM}`],
        ['--dsw-font-markdown-table-head-font-size', S],
        ['--dsw-font-markdown-table-head-line-height', `calc(22px + ${DS})`],
        ['--dsw-font-markdown-code', `calc(12px + ${CD}) / calc(19px + ${CD}) ${CODE_FAM}`],
        ['--dsw-font-markdown-code-font-size', `calc(12px + ${CD})`],
        ['--dsw-font-markdown-code-line-height', `calc(19px + ${CD})`],
        ['--dsw-font-markdown-code-block', `${C} / calc(19px + ${CD}) ${CODE_FAM}`],
        ['--dsw-font-markdown-code-block-font-size', C],
        ['--dsw-font-markdown-code-block-line-height', `calc(19px + ${CD})`],
        ['--dsw-font-markdown-code-block-small', `${C} / calc(16px + ${CD}) ${CODE_FAM}`],
        ['--dsw-font-markdown-code-block-small-font-size', C],
        ['--dsw-font-markdown-code-block-small-line-height', `calc(16px + ${CD})`],
      ]
      const declarations = vars.map(([name, value]) => `  ${name}: ${value};`).join('\n')
      return `[data-slot='conversation.chat.flow'] {\n${declarations}\n}\n`
    }

    /**
     * Width zoom overrides for the main conversation. The zoom base is the
     * host axis value without the 920px upper clamp (the user's dragged
     * preference wins when present), so wide columns keep scaling with the
     * factor. The cap follows the user's "try 130%": 130vw, although the
     * conversation panel (bounded by the sidebars and the window layout) is
     * the real ceiling. The transcript scroller's 32px side padding is
     * reclaimed down to 8px while zoomed so the column reaches the panel
     * edges. The composer is deliberately untouched: its cap reads the frozen
     * 140% axis, not this variable. While the override is active the host
     * width drag handles are hidden: their geometry reads the unzoomed axis
     * on the parent element and would otherwise sit misplaced.
     *
     * DSH 0.3 derives the chat "end reserve" (room kept on the right for a
     * pinned session panel) from --dsh-chat-content-width-resolved on the
     * Conversation body. Overriding only --dsh-chat-content-width on the
     * scroll element left that math on the unzoomed width, and the body
     * padded the scrollport's end by a stale inset: the column shifted left
     * with a large empty band on the right. The zoom therefore writes the
     * resolved axis on the body itself (and the alias, which keeps DSH
     * 0.2.x working); every derivation - end inset, aside gutter, handles -
     * now sees the zoomed width.
     */
    function widthOverrides() {
      const factor = widthFactor.get()
      if (factor === DEFAULT_FACTOR) return ''
      const zoomed = `min(calc(var(--dsh-chat-zoom-base) * ${factor}), 130vw)`
      return `
[data-slot='main.conversation'] [data-conversation-content] {
  --dsh-chat-zoom-base: var(--dsh-chat-user-width, max(680px, calc(var(--dsh-conversation-column-width, 0px) * 0.64)));
  --dsh-chat-content-width-resolved: ${zoomed};
  --dsh-chat-content-width: ${zoomed};
}

[data-slot='main.conversation'] :has(> [data-chat-flow]:not([data-step-process-content])) {
  padding-left: 8px;
  padding-right: 8px;
}

[data-slot='main.conversation'] [data-width-handle] {
  display: none;
}
`
    }

    function dynamicCss() {
      return textOverrides() + widthOverrides()
    }

    /* ---- controls rendered in the composer dock ---- */

    function factorButtons(group) {
      return h(
        'div',
        { className: 'wcz-group', role: 'group', 'aria-label': group.aria, title: group.hint },
        h(
          'button',
          {
            type: 'button',
            className: 'wcz-btn',
            disabled: group.factor.get() <= group.min,
            title: group.outTitle,
            'aria-label': group.outTitle,
            onClick: () => group.factor.set(group.factor.get() - group.step),
          },
          group.outLabel,
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'wcz-value',
            disabled: group.factor.get() === DEFAULT_FACTOR,
            title: group.resetTitle,
            'aria-label': group.resetTitle,
            'aria-live': 'polite',
            onClick: () => group.factor.set(DEFAULT_FACTOR),
          },
          `${group.valuePrefix ?? ''}${Math.round(group.factor.get() * 100)}%`,
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'wcz-btn',
            disabled: group.factor.get() >= group.max || group.capped === true,
            title: group.inTitle,
            'aria-label': group.inTitle,
            onClick: () => group.factor.set(group.factor.get() + group.step),
          },
          group.inLabel,
        ),
      )
    }

    function DockControl(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const rootRef = React.useRef(null)
      const [isMain, setIsMain] = React.useState(false)
      const [widthCapped, setWidthCapped] = React.useState(false)
      /* The width control only makes sense for the main conversation; the
         embedded subagent composer keeps just the text zoom group. */
      React.useLayoutEffect(() => {
        const root = rootRef.current
        if (root === null) return
        const main = root.closest("[data-slot='main.conversation']")
        setIsMain(main !== null)
        if (main === null) return
        const scroll = main.querySelector('[data-conversation-scroll]')
        if (scroll === null) return
        const measure = () => {
          const column = main.querySelector('[data-chat-flow]')
          if (column === null || column.parentElement === null) return
          /* While zoomed, the transcript scroller's side padding is
             reclaimed to 8px per side (widthOverrides); once the rendered
             column fills the remaining width, further width+ has no visible
             effect and is disabled. */
          const available = column.parentElement.clientWidth - 16
          setWidthCapped(column.getBoundingClientRect().width + 1 >= available)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(scroll)
        const column = main.querySelector('[data-chat-flow]')
        if (column !== null) {
          if (column.parentElement !== null) observer.observe(column.parentElement)
          observer.observe(column)
        }
        return () => {
          observer.disconnect()
        }
      }, [])

      const zoom = textZoom.use()
      const width = widthFactor.use()
      void zoom
      void width

      const groups = [
        {
          factor: textZoom,
          min: 0.8,
          max: 1.6,
          step: 0.05,
          aria: t('ariaLabel'),
          hint: t('ariaLabel'),
          inTitle: t('zoomIn'),
          outTitle: t('zoomOut'),
          resetTitle: t('reset'),
          inLabel: 'A+',
          outLabel: 'A\u2212',
        },
        {
          factor: widthFactor,
          min: 0.6,
          max: 1.5,
          step: 0.05,
          aria: t('widthAria'),
          hint: t('widthAria'),
          inTitle: t('widthIn'),
          outTitle: t('widthOut'),
          resetTitle: t('widthReset'),
          inLabel: t('widthInLabel'),
          outLabel: t('widthOutLabel'),
          valuePrefix: t('widthValuePrefix'),
          capped: widthCapped,
        },
      ]

      return h('div', { ref: rootRef, className: 'wcz-root' }, groups
        .filter((group, index) => index === 0 || isMain)
        .map((group) => factorButtons(group)))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), `${NS}: dictionaries`)

        /* Wider composer axis and control chrome; removed on dispose. */
        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-plugin-style', NS)
          style.textContent = STATIC_CSS
          document.head.append(style)
          return () => {
            style.remove()
          }
        })

        /* Text and width overrides; follow both stores and the Settings font
           size. */
        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-plugin-style', `${NS}-zoom`)
          const update = () => {
            style.textContent = dynamicCss()
          }
          update()
          const unsubscribeZoom = textZoom.subscribe(update)
          const unsubscribeWidth = widthFactor.subscribe(update)
          document.head.append(style)
          /* The Settings font-size preference is written as an inline style on
             <body> by the theme presenter; recompute when it changes so the
             zoom stays relative to the user's size. */
          const observer = new MutationObserver(update)
          observer.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] })
          return () => {
            observer.disconnect()
            unsubscribeZoom()
            unsubscribeWidth()
            style.remove()
          }
        })

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'chat-zoom',
          order: 5,
          locale: NS,
        }, DockControl))
      },
    }
  },
})
