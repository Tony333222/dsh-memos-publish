/**
 * dsh-memos-publish — Client half.
 *
 * Three seats, one operation:
 *
 *  1. `deliverables.file.actions` — the button row inside every delivered-file
 *     card. The owner props carry `actionUrl`, whose query holds the file's
 *     `sessionId`, `seq` and `index`, so the button sends exactly the file
 *     whose card it sits on and the Host re-derives the real path through its
 *     own Session-authorized route. The browser never names a filesystem path.
 *  2. `sidebar.right.tab.document.actions` — the document-preview toolbar, for
 *     a Markdown file already open in the right sidebar.
 *  3. `settings.section` — the connection page: endpoint, token, API mode,
 *     default visibility, and a live connection test.
 *
 * Loader contract: this file is served verbatim by dsh-client-modules. The
 * factory receives the shell's module table and its return value becomes the
 * module exports (`{ inject, apply }`). React comes from that table, so the
 * bundle has no dependencies and no build step.
 */
window.__ModuleLoader__.load({
  id: 'dsh-memos-publish',
  factory(require) {
    'use strict'

    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const NS = 'memosSender'
    const CONFIG_ROUTE = 'api/memos.config'
    const TEST_ROUTE = 'api/memos.test'
    const SEND_ROUTE = 'api/memos.send'

    // -----------------------------------------------------------------------
    // Copy.
    // -----------------------------------------------------------------------

    const zh = {
      'action.send': '发布到 Memos',
      'action.sendShort': 'Memos',
      'action.sending': '发布中…',
      'action.sent': '已发布',
      'action.retry': '发布失败，点击重试',
      'action.retryShort': '重试',
      'toast.ok': '已发布到 Memos',
      'toast.error': '发布失败',
      'settings.title': 'Memos 直送',
      'settings.description': '把对话里生成的 Markdown 文档发布为自托管 Memos 的备忘录。',
      'settings.endpoint': 'Memos 地址',
      'settings.endpointHint': '填到端口即可，例如 https://memo.example.com；不要在末尾加 /api。',
      'settings.token': '访问令牌（token）',
      'settings.tokenHint': 'Memos「设置 → 个人头像 → 访问令牌」里新建的值。只存入本机凭据库，不写入设置文件。',
      'settings.tokenConfigured': '已保存 token，留空表示保持不变。',
      'settings.tokenMissing': '还没有保存 token。',
      'settings.apiMode': 'API 模式',
      'settings.apiModeHint': '自动 = 先试新版 /api，再试旧版 /api/v1（≤0.24）。',
      'settings.apiMode.auto': '自动探测',
      'settings.apiMode.new': '新版（/api）',
      'settings.apiMode.legacy': '旧版（/api/v1）',
      'settings.visibility': '默认可见性',
      'settings.visibilityHint': '工具调用或按钮发布时使用的默认可见性。',
      'settings.visibility.PRIVATE': '私有',
      'settings.visibility.PROTECTED': '受保护',
      'settings.visibility.PUBLIC': '公开',
      'settings.save': '保存',
      'settings.saving': '保存中…',
      'settings.saved': '已保存',
      'settings.saveFailed': '保存失败',
      'settings.test': '测试连接',
      'settings.testing': '测试中…',
      'settings.testOk': '连接成功（API 前缀 {prefix}）',
      'settings.testFailed': '测试失败',
      'settings.loading': '读取设置…',
      'settings.loadFailed': '无法读取设置',
      'settings.invalidEndpoint': '地址必须以 http:// 或 https:// 开头',
    }

    const en = {
      'action.send': 'Publish to Memos',
      'action.sendShort': 'Memos',
      'action.sending': 'Publishing…',
      'action.sent': 'Published',
      'action.retry': 'Publish failed, click to retry',
      'action.retryShort': 'Retry',
      'toast.ok': 'Published to Memos',
      'toast.error': 'Publish failed',
      'settings.title': 'Memos',
      'settings.description': 'Publish Markdown documents from the conversation to your self-hosted Memos instance.',
      'settings.endpoint': 'Memos address',
      'settings.endpointHint': 'Include the port, e.g. https://memo.example.com; do not append /api.',
      'settings.token': 'Access token',
      'settings.tokenHint': 'Created in Memos under Settings → avatar → Access tokens. Stored in the local credential store, never in the settings file.',
      'settings.tokenConfigured': 'A token is saved; leave blank to keep it.',
      'settings.tokenMissing': 'No token saved yet.',
      'settings.apiMode': 'API mode',
      'settings.apiModeHint': 'Auto tries the modern /api first, then the legacy /api/v1 (≤0.24).',
      'settings.apiMode.auto': 'Auto-detect',
      'settings.apiMode.new': 'Modern (/api)',
      'settings.apiMode.legacy': 'Legacy (/api/v1)',
      'settings.visibility': 'Default visibility',
      'settings.visibilityHint': 'Used by the button and the agent tool unless overridden.',
      'settings.visibility.PRIVATE': 'Private',
      'settings.visibility.PROTECTED': 'Protected',
      'settings.visibility.PUBLIC': 'Public',
      'settings.save': 'Save',
      'settings.saving': 'Saving…',
      'settings.saved': 'Saved',
      'settings.saveFailed': 'Could not save',
      'settings.test': 'Test connection',
      'settings.testing': 'Testing…',
      'settings.testOk': 'Connected (API prefix {prefix})',
      'settings.testFailed': 'Test failed',
      'settings.loading': 'Loading settings…',
      'settings.loadFailed': 'Could not load settings',
      'settings.invalidEndpoint': 'The address must start with http:// or https://',
    }

    // -----------------------------------------------------------------------
    // Style: theme tokens only, namespaced class prefix.
    // -----------------------------------------------------------------------

    const CLASS = {
      tool: 'msw-tool',
      bubble: 'msw-bubble',
      section: 'msw-section',
      row: 'msw-row',
      label: 'msw-label',
      hint: 'msw-hint',
      input: 'msw-input',
      actions: 'msw-actions',
      button: 'msw-button',
      status: 'msw-status',
    }

    const CSS = `
.msw-tool{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);height:24px;font-family:var(--dsw-font-family);align-items:center;color:var(--dsw-alias-label-primary);white-space:nowrap;cursor:pointer;background:0 0;justify-content:center;gap:4px;padding:3px 5px;font-size:11px;line-height:16px;display:inline-flex}
.msw-tool:hover:not(:disabled),.msw-tool:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
.msw-tool:disabled{cursor:default}
.msw-tool:focus-visible{box-shadow:inset 0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline:none}
.msw-tool svg{flex:none;display:block;width:13px;height:13px}
.msw-tool[data-state=sent]{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,transparent)}
.msw-tool[data-state=error]{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent)}
.msw-tool[data-size=regular]{height:28px;padding:0 8px;font-size:12px;line-height:20px;gap:5px;border-color:transparent}
.msw-tool[data-size=regular]:hover:not(:disabled),.msw-tool[data-size=regular]:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
.msw-tool[data-size=regular] svg{width:15px;height:15px}
.msw-bubble{position:fixed;z-index:1000;max-width:340px;border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 6px 24px rgba(0,0,0,.18);padding:9px 12px;font-size:12px;line-height:18px;white-space:normal;text-align:left;pointer-events:none;animation:msw-toast-in .14s ease-out}
.msw-bubble::after{content:"";position:absolute;top:100%;right:14px;border:5px solid transparent;border-top-color:var(--dsw-alias-bg-layer-2)}
.msw-bubble[data-tone=ok]{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);color:var(--dsw-alias-label-primary)}
.msw-bubble[data-tone=ok] .msw-bubbleTitle{color:var(--dsw-alias-state-success-primary)}
.msw-bubble[data-tone=error]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);color:var(--dsw-alias-label-primary)}
.msw-bubble[data-tone=error] .msw-bubbleTitle{color:var(--dsw-alias-state-error-primary)}
.msw-bubbleTitle{font-weight:500;display:block}
.msw-bubblePath{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;display:block;margin-top:2px;word-break:break-all}
@keyframes msw-toast-in{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
.msw-section{display:flex;flex-direction:column;gap:14px;padding:4px 0 24px}
.msw-row{display:flex;flex-direction:column;gap:5px}
.msw-label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:20px}
.msw-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;margin:0}
.msw-input{box-sizing:border-box;width:100%;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;padding:5px 8px;min-height:30px}
.msw-input:focus-visible{border-color:var(--dsw-alias-state-business-primary);outline:none}
.msw-actions{display:flex;align-items:center;gap:8px}
.msw-button{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);height:30px;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;background:var(--dsw-alias-bg-layer-1);align-items:center;justify-content:center;gap:6px;padding:0 12px;font-size:13px;line-height:20px;display:inline-flex}
.msw-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.msw-button:focus-visible{box-shadow:inset 0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline:none}
.msw-button:disabled{cursor:default;opacity:.6}
.msw-status{font-size:12px;line-height:18px;margin:0}
.msw-status[data-kind=ok]{color:var(--dsw-alias-state-success-primary)}
.msw-status[data-kind=error]{color:var(--dsw-alias-state-error-primary)}
.msw-status[data-kind=pending]{color:var(--dsw-alias-label-tertiary)}
`

    /**
     * A standalone cell for the delivered-file row. The shipped "open in app"
     * control is a split button whose own box provides the visible border;
     * ours is a separate button, so it takes the same border, height and
     * type, and this wrapper adds the gap that keeps the two from touching.
     */
    const SEPARATED = { position: 'relative', display: 'inline-flex', marginLeft: 6, flex: 'none' }

    /** Install the stylesheet once per page; unmounting the owner removes it. */
    function Styles() {
      React.useEffect(() => {
        const tagId = 'dsh-memos-publish/dsh-memos-publish.css'
        if (document.querySelector(`style[data-plugin-css=${JSON.stringify(tagId)}]`) !== null) return undefined
        const tag = document.createElement('style')
        tag.dataset.plugin = 'dsh-memos-publish'
        tag.dataset.pluginCss = tagId
        tag.textContent = CSS
        document.head.appendChild(tag)
        return () => {
          tag.remove()
        }
      }, [])
      return null
    }

    // -----------------------------------------------------------------------
    // Host API helper.
    // -----------------------------------------------------------------------

    /** One JSON response body, or a failure envelope when the route failed. */
    async function callJson(url, init) {
      try {
        const response = await fetch(url, init)
        const value = await response.json()
        if (value === null || typeof value !== 'object') return { ok: false, error: { message: `HTTP ${response.status}` } }
        return value
      } catch (error) {
        return { ok: false, error: { message: error instanceof Error ? error.message : String(error) } }
      }
    }

    /** The paper-plane glyph drawn inline, sized like the neighbouring icon. */
    function SendIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M14.2 1.8 1.9 6.4l4.3 1.7 1.7 4.3 6.3-10.6Z',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M6.2 8.1 9.6 4.7', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }),
      )
    }

    // -----------------------------------------------------------------------
    // The publish control shared by both file seats.
    // -----------------------------------------------------------------------

    /**
     * A toast anchored under a control, rendered through a portal.
     *
     * The delivered-file card sets `overflow:hidden` and
     * `container-type:inline-size`, so an absolutely positioned child inside
     * the card is clipped AND a `position:fixed` child would be contained by
     * the card's inline-size container. A portal into `document.body` escapes
     * both, which is why the feedback cannot simply be an inline sibling.
     */
    function FeedbackToast(props) {
      const { anchor, tone, title, detail } = props
      const [position, setPosition] = React.useState(null)

      React.useLayoutEffect(() => {
        const place = () => {
          const element = anchor.current
          if (element === null || !element.isConnected) return
          const rect = element.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) return
          setPosition({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) })
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [anchor])

      if (position === null) return null
      return ReactDOM.createPortal(
        h(
          'div',
          {
            className: CLASS.bubble,
            'data-tone': tone,
            role: tone === 'error' ? 'alert' : 'status',
            'aria-live': tone === 'error' ? 'assertive' : 'polite',
            style: { top: position.top, right: position.right },
          },
          h('span', { className: 'msw-bubbleTitle' }, title),
          detail === undefined || detail === '' ? null : h('span', { className: 'msw-bubblePath' }, detail),
        ),
        document.body,
      )
    }

    /**
     * One publish button with its own visible result.
     *
     * Feedback is deliberately layered: the button itself turns green/red,
     * and a toast under the clicked control names the permalink on success or
     * the reason on failure.
     * @param props `{ body, t, disabled, compact }`; `body` is the POST
     *   payload naming either delivery coordinates or an explicit workspace
     *   path, and `t` is the namespace translator bound in `apply`.
     */
    function SendButton(props) {
      const { body, t, disabled, compact } = props
      const [phase, setPhase] = React.useState('idle')
      const [feedback, setFeedback] = React.useState(null)
      const anchor = React.useRef(null)
      const timer = React.useRef(undefined)
      const alive = React.useRef(true)

      React.useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
          clearTimeout(timer.current)
        }
      }, [])

      const run = async () => {
        if (body === null) return
        clearTimeout(timer.current)
        setPhase('sending')
        setFeedback(null)
        const result = await callJson(SEND_ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!alive.current) return
        if (result.ok === true) {
          const value = result.value ?? {}
          setPhase('sent')
          setFeedback({
            tone: 'ok',
            title: t('toast.ok'),
            detail: String(value.link ?? value.title ?? ''),
          })
          timer.current = setTimeout(() => {
            if (!alive.current) return
            setPhase('idle')
            setFeedback(null)
          }, 7000)
          return
        }
        setPhase('error')
        setFeedback({ tone: 'error', title: t('toast.error'), detail: result.error?.message ?? '' })
        timer.current = setTimeout(() => {
          if (!alive.current) return
          setFeedback(null)
        }, 12000)
      }

      const text =
        phase === 'sending'
          ? t('action.sending')
          : phase === 'sent'
            ? t('action.sent')
            : phase === 'error'
              ? compact
                ? t('action.retryShort')
                : t('action.retry')
              : compact
                ? t('action.sendShort')
                : t('action.send')
      const hint = feedback === null ? t('action.send') : `${feedback.title}${feedback.detail === '' ? '' : ` — ${feedback.detail}`}`
      return h(
        'span',
        { ref: anchor, style: compact === true ? SEPARATED : { display: 'inline-flex', flex: 'none' } },
        h(
          'button',
          {
            type: 'button',
            className: CLASS.tool,
            'data-size': compact === true ? undefined : 'regular',
            'data-state': phase === 'error' ? 'error' : phase === 'sent' ? 'sent' : 'idle',
            'aria-label': hint,
            'aria-busy': phase === 'sending' ? true : undefined,
            title: hint,
            disabled: disabled === true || phase === 'sending',
            onClick: () => {
              void run()
            },
          },
          h(SendIcon),
          h('span', null, text),
        ),
        feedback === null
          ? null
          : h(FeedbackToast, { anchor, tone: feedback.tone, title: feedback.title, detail: feedback.detail, t }),
      )
    }

    /** Whether a display path looks like a Markdown document. */
    function isMarkdown(path) {
      return typeof path === 'string' && /\.(md|markdown|mdown|mdx)$/i.test(path)
    }

    // -----------------------------------------------------------------------
    // Seat 1: delivered-file card actions.
    // -----------------------------------------------------------------------

    /**
     * The delivered-file row button.
     * @param t namespace translator bound in `apply`.
     * @returns the slot component.
     */
    function deliveryAction(t) {
      return function DeliveryAction(props) {
        const { actionUrl, sessionId } = props
        const body = React.useMemo(() => {
          if (typeof actionUrl !== 'string' || actionUrl === '') return null
          const at = actionUrl.indexOf('?')
          if (at === -1) return null
          const query = new URLSearchParams(actionUrl.slice(at + 1))
          const seq = query.get('seq')
          const index = query.get('index')
          const id = query.get('sessionId') ?? sessionId
          if (id === undefined || id === '' || seq === null || index === null) return null
          if (!/^\d+$/.test(seq) || !/^\d+$/.test(index)) return null
          return { sessionId: id, seq: Number(seq), index: Number(index) }
        }, [actionUrl, sessionId])
        if (body === null) return null
        return h(SendButton, { body, t, disabled: props.pending === true, compact: true })
      }
    }

    // -----------------------------------------------------------------------
    // Seat 2: document-preview toolbar.
    // -----------------------------------------------------------------------

    /**
     * The preview-toolbar button. Owner props carry the previewed file's Host
     * path; a non-Markdown file contributes nothing.
     * @param t namespace translator bound in `apply`.
     * @returns the slot component.
     */
    function previewAction(t) {
      return function PreviewAction(props) {
        const { absolutePath, path, sessionId } = props
        const target = typeof absolutePath === 'string' ? absolutePath : typeof path === 'string' ? path : ''
        if (!isMarkdown(target) || typeof sessionId !== 'string' || sessionId === '') return null
        return h(SendButton, { body: { sessionId, path: target }, t, disabled: props.pending === true, compact: false })
      }
    }

    // -----------------------------------------------------------------------
    // Seat 3: settings section.
    // -----------------------------------------------------------------------

    /** One labelled field with its hint. */
    function Field(props) {
      return h(
        'div',
        { className: CLASS.row },
        h('label', { className: CLASS.label, htmlFor: props.id }, props.label),
        props.children,
        props.hint === undefined ? null : h('p', { className: CLASS.hint }, props.hint),
      )
    }

    /** A select over a fixed option list whose labels come from `t`. */
    function SelectField(props) {
      return h(
        'select',
        {
          id: props.id,
          className: CLASS.input,
          value: props.value,
          disabled: props.disabled === true,
          onChange: (event) => props.onChange(event.target.value),
        },
        props.options.map((option) => h('option', { key: option, value: option }, props.labelOf(option))),
      )
    }

    /**
     * The settings page: connection data, token, API mode, visibility, and a
     * live test.
     * @param t namespace translator bound in `apply`.
     * @returns the slot component.
     */
    function settingsSection(t) {
      return function SettingsSection() {
        const [state, setState] = React.useState(null)
        const [loadError, setLoadError] = React.useState('')
        const [form, setForm] = React.useState({
          endpoint: '',
          token: '',
          apiMode: 'auto',
          visibility: 'PRIVATE',
        })
        const [busy, setBusy] = React.useState('')
        const [status, setStatus] = React.useState({ kind: 'pending', text: '' })

        React.useEffect(() => {
          let alive = true
          void (async () => {
            const result = await callJson(CONFIG_ROUTE)
            if (!alive) return
            if (result.ok !== true) {
              setLoadError(result.error?.message ?? t('settings.loadFailed'))
              return
            }
            const value = result.value ?? {}
            setState(value)
            setForm({
              endpoint: value.endpoint ?? '',
              token: '',
              apiMode: value.apiMode ?? 'auto',
              visibility: value.visibility ?? 'PRIVATE',
            })
          })()
          return () => {
            alive = false
          }
        }, [])

        const patch = (key, value) => setForm((current) => ({ ...current, [key]: value }))

        const save = async () => {
          if (form.endpoint !== '' && !/^https?:\/\//i.test(form.endpoint)) {
            setStatus({ kind: 'error', text: t('settings.invalidEndpoint') })
            return
          }
          setBusy('save')
          setStatus({ kind: 'pending', text: t('settings.saving') })
          const payload = { ...form }
          if (payload.token.trim() === '') delete payload.token
          const result = await callJson(CONFIG_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          })
          setBusy('')
          if (result.ok !== true) {
            setStatus({ kind: 'error', text: result.error?.message ?? t('settings.saveFailed') })
            return
          }
          setState(result.value ?? null)
          setForm((current) => ({ ...current, token: '' }))
          setStatus({ kind: 'ok', text: t('settings.saved') })
        }

        const test = async () => {
          setBusy('test')
          setStatus({ kind: 'pending', text: t('settings.testing') })
          const result = await callJson(TEST_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{}',
          })
          setBusy('')
          if (result.ok !== true) {
            setStatus({ kind: 'error', text: result.error?.message ?? t('settings.testFailed') })
            return
          }
          const value = result.value ?? {}
          setStatus({ kind: 'ok', text: t('settings.testOk', { prefix: String(value.prefix ?? '') }) })
        }

        if (state === null) {
          return h(
            'section',
            { className: CLASS.section, 'data-memos-settings': true },
            h(Styles),
            h('p', { className: CLASS.hint }, loadError === '' ? t('settings.loading') : loadError),
          )
        }

        return h(
          'section',
          { className: CLASS.section, 'data-memos-settings': true },
          h(Styles),
          h('p', { className: CLASS.hint }, t('settings.description')),
          h(
            Field,
            { id: 'msw-endpoint', label: t('settings.endpoint'), hint: t('settings.endpointHint') },
            h('input', {
              id: 'msw-endpoint',
              className: CLASS.input,
              type: 'text',
              value: form.endpoint,
              placeholder: 'https://memo.example.com',
              disabled: busy !== '',
              onChange: (event) => patch('endpoint', event.target.value),
            }),
          ),
          h(
            Field,
            {
              id: 'msw-token',
              label: t('settings.token'),
              hint: state.tokenConfigured === true ? t('settings.tokenConfigured') : t('settings.tokenMissing'),
            },
            h('input', {
              id: 'msw-token',
              className: CLASS.input,
              type: 'password',
              value: form.token,
              placeholder: state.tokenConfigured === true ? '••••••••' : '',
              autoComplete: 'off',
              disabled: busy !== '',
              onChange: (event) => patch('token', event.target.value),
            }),
          ),
          h(
            Field,
            { id: 'msw-apimode', label: t('settings.apiMode'), hint: t('settings.apiModeHint') },
            h(SelectField, {
              id: 'msw-apimode',
              value: form.apiMode,
              options: ['auto', 'new', 'legacy'],
              labelOf: (option) => t(`settings.apiMode.${option}`),
              disabled: busy !== '',
              onChange: (value) => patch('apiMode', value),
            }),
          ),
          h(
            Field,
            { id: 'msw-visibility', label: t('settings.visibility'), hint: t('settings.visibilityHint') },
            h(SelectField, {
              id: 'msw-visibility',
              value: form.visibility,
              options: ['PRIVATE', 'PROTECTED', 'PUBLIC'],
              labelOf: (option) => t(`settings.visibility.${option}`),
              disabled: busy !== '',
              onChange: (value) => patch('visibility', value),
            }),
          ),
          h(
            'div',
            { className: CLASS.actions },
            h(
              'button',
              { type: 'button', className: CLASS.button, disabled: busy !== '', onClick: () => void save() },
              busy === 'save' ? t('settings.saving') : t('settings.save'),
            ),
            h(
              'button',
              { type: 'button', className: CLASS.button, disabled: busy !== '', onClick: () => void test() },
              busy === 'test' ? t('settings.testing') : t('settings.test'),
            ),
          ),
          status.text === '' ? null : h('p', { className: CLASS.status, 'data-kind': status.kind }, status.text),
        )
      }
    }

    const inject = ['slots', 'locale']

    /**
     * Register the dictionaries and the three seat components.
     * @param ctx client root context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-memos-publish: dictionaries')
      const t = ctx.locale.bind(NS)

      // Delivered-file card. `conversation.chat.turnTail` declares this child
      // list, so a fresh id adds our cell beside the shipped entries.
      ctx.effect(
        () =>
          ctx.slots.inject('deliverables.file.actions', () =>
            ctx.slots.register(
              { name: 'deliverables.file.actions', id: 'memos-send', order: 31, locale: NS },
              deliveryAction(t),
            ),
          ),
        'dsh-memos-publish: delivery actions',
      )

      // Document-preview toolbar.
      ctx.effect(
        () =>
          ctx.slots.inject('sidebar.right.tab.document.actions', () =>
            ctx.slots.register(
              { name: 'sidebar.right.tab.document.actions', id: 'memos-send', order: 31, locale: NS },
              previewAction(t),
            ),
          ),
        'dsh-memos-publish: preview actions',
      )

      // Settings page.
      ctx.effect(
        () =>
          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              { name: 'settings.section', id: 'dsh-memos-publish', order: 71, locale: NS, label: () => t('settings.title') },
              settingsSection(t),
            ),
          ),
        'dsh-memos-publish: settings section',
      )
    }

    return { inject, apply }
  },
})
