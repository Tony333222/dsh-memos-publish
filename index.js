/**
 * dsh-memos-publish — Host half.
 *
 * One operation, three entry points:
 *
 *  1. `/api/memos.config` — read/save the connection settings (endpoint, api
 *     mode, default visibility). The token is never written to the settings
 *     file: it lives under a DSH credential reference (`tokenRef`).
 *  2. `/api/memos.test` — probe the Memos REST API and report which prefix
 *     answered.
 *  3. `/api/memos.send` — publish one Markdown document from a Session
 *     workspace, addressed either by delivered-file coordinates
 *     (sessionId + seq + index) or by an explicit workspace-relative path.
 *  4. The `memos_send` agent tool — the same operation for the model.
 *
 * API-version handling (learned from the memos-hub Obsidian plugin): Memos
 * 26.x+ serves the REST API under `/api`, releases up to 0.24 under
 * `/api/v1`. `apiMode: auto` tries `/api` first, then `/api/v1`, and caches
 * the prefix that answered for the lifetime of the host process. 401/403
 * means the token was rejected (Memos 26.10+ rotates old tokens), NOT a wrong
 * prefix.
 *
 * @module dsh-memos-publish
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, dirname, basename, extname } from 'node:path'
import { homedir } from 'node:os'

/** Routes are served from this relative prefix (browser-relative form). */
const CONFIG_PATH = '/api/memos.config'
const TEST_PATH = '/api/memos.test'
const SEND_PATH = '/api/memos.send'

/** Non-secret connection settings live beside the other per-deployment files. */
const SETTINGS_FILE = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'dsh-memos-publish.json')

const API_MODES = ['auto', 'new', 'legacy']
const VISIBILITIES = ['PRIVATE', 'PROTECTED', 'PUBLIC']

/** REST prefix candidates per API mode (newer Memos first in auto mode). */
const PREFIXES = { new: ['/api'], legacy: ['/api/v1'], auto: ['/api', '/api/v1'] }

const DEFAULTS = {
  endpoint: '',
  tokenRef: 'MEMOS_API_TOKEN',
  apiMode: 'auto',
  visibility: 'PRIVATE',
  timeoutMs: 15000,
}

/** endpoint → the prefix that answered, for this host process. */
const prefixCache = new Map()

// ---------------------------------------------------------------------------
// Settings.
// ---------------------------------------------------------------------------

/** Keep only known, well-typed keys; everything else falls back. */
function normalizeSettings(source, fallback = DEFAULTS) {
  const base = { ...fallback }
  if (source === null || typeof source !== 'object') return base
  if (typeof source.endpoint === 'string') base.endpoint = source.endpoint.trim().replace(/\/+$/, '')
  if (typeof source.tokenRef === 'string' && source.tokenRef.trim() !== '') base.tokenRef = source.tokenRef.trim()
  if (typeof source.apiMode === 'string' && API_MODES.includes(source.apiMode)) base.apiMode = source.apiMode
  if (typeof source.visibility === 'string' && VISIBILITIES.includes(source.visibility.toUpperCase())) {
    base.visibility = source.visibility.toUpperCase()
  }
  if (typeof source.timeoutMs === 'number' && Number.isFinite(source.timeoutMs)) {
    base.timeoutMs = Math.min(60000, Math.max(2000, Math.round(source.timeoutMs)))
  }
  return base
}

/** Read the settings file over the row config; also report token presence. */
async function loadState(ctx, base) {
  let file = {}
  try {
    const text = await readFile(SETTINGS_FILE, 'utf8')
    const parsed = JSON.parse(text)
    if (parsed !== null && typeof parsed === 'object') file = parsed
  } catch {
    file = {}
  }
  const settings = normalizeSettings(file, normalizeSettings(base, DEFAULTS))
  let tokenConfigured = false
  try {
    const info = await ctx.credentials.describe(settings.tokenRef)
    tokenConfigured = info.configured
  } catch {
    tokenConfigured = false
  }
  return { settings, tokenConfigured }
}

/** Persist the non-secret half of the settings. */
async function saveSettings(settings) {
  await mkdir(dirname(SETTINGS_FILE), { recursive: true })
  await writeFile(SETTINGS_FILE, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
}

/** Resolve the token value for one request; the value never leaves the Host. */
async function resolveToken(ctx, settings) {
  try {
    const resolved = await ctx.credentials.resolve(settings.tokenRef)
    if (resolved === undefined || resolved.value === '') return null
    return resolved.value
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// HTTP helpers.
// ---------------------------------------------------------------------------

/** One JSON response for the browser. */
function json(value, status = 200) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
}

/** One failure response in the shape the Client shows verbatim. */
function fail(status, code, message) {
  return json({ ok: false, error: { code, message } }, status)
}

/** Parse a JSON object body, or null. */
async function readBody(request) {
  try {
    const value = await request.json()
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Memos REST client with API-prefix negotiation.
// ---------------------------------------------------------------------------

/**
 * Call one Memos REST endpoint, trying the prefix candidates for the current
 * apiMode (the cached winner first). Network failures stop the loop — the
 * host is unreachable either way.
 * @returns `{ ok: true, response, prefix }` or `{ ok: false, code, message }`.
 */
async function memosFetch(settings, token, suffix, init, signal) {
  const candidates = [...PREFIXES[settings.apiMode] ?? PREFIXES.auto]
  const cached = prefixCache.get(settings.endpoint)
  if (cached !== undefined && candidates.includes(cached)) {
    candidates.splice(candidates.indexOf(cached), 1)
    candidates.unshift(cached)
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    ...(init && init.body !== undefined ? { 'content-type': 'application/json' } : {}),
  }
  for (const prefix of candidates) {
    let response
    try {
      response = await fetch(`${settings.endpoint}${prefix}${suffix}`, { ...init, headers, signal })
    } catch (error) {
      return {
        ok: false,
        code: 'unreachable',
        message: `无法连接 Memos（${error instanceof Error ? error.message : String(error)}）。请检查地址是否可从此机器访问。`,
      }
    }
    if (response.status === 404 || response.status === 410) continue // wrong prefix, try the next one
    prefixCache.set(settings.endpoint, prefix)
    return { ok: true, response, prefix }
  }
  return {
    ok: false,
    code: 'no-api',
    message: '在 /api 与 /api/v1 下都没有找到 Memos REST API：请确认地址指向 Memos 实例本身（不要带 /api 后缀），或在设置里改选对应的 API 模式。',
  }
}

/** Best-effort error body text for messages. */
async function safeText(response) {
  try {
    return (await response.text()).trim().slice(0, 200)
  } catch {
    return ''
  }
}

/** Map a token-rejection status onto an actionable message. */
function tokenRejection(status) {
  return {
    ok: false,
    code: 'bad-token',
    message: `Memos 拒绝了该访问令牌（HTTP ${status}）。Memos 26.10 起会轮换旧 token：请到「设置 → 个人头像 → 访问令牌」新建一个并粘贴到上方设置。`,
  }
}

/**
 * Publish one Markdown document as a Memos memo.
 * @param input `{ sessionId, path }` or `{ sessionId, seq, index }`, plus an
 *   optional `visibility` override.
 */
async function sendDocument(ctx, settings, input, signal) {
  if (settings.endpoint === '') return { ok: false, code: 'not-configured', message: '请先在「插件设置 → Memos 直送」里填写 Memos 地址。' }
  const token = await resolveToken(ctx, settings)
  if (token === null) return { ok: false, code: 'no-token', message: '请先在「插件设置 → Memos 直送」里填写 Memos 访问令牌。' }

  let absolutePath
  if (typeof input.path === 'string' && input.path.trim() !== '') {
    const stat = await ctx.workspaceFiles.stat(
      { sessionId: input.sessionId, workspaceRoot: ctx.get('sandboxPolicy')?.workspaceRoot },
      input.path.trim(),
      signal,
    )
    absolutePath = stat.absolutePath
  } else {
    const resolved = await resolvePresentedPath(ctx, input.sessionId, input.seq, input.index, signal)
    if (!resolved.ok) return { ok: false, code: 'not-found', message: resolved.message }
    absolutePath = resolved.path
  }

  if (!/\.(md|markdown|mdown|mdx)$/i.test(absolutePath)) {
    return { ok: false, code: 'not-markdown', message: '只能发布 Markdown 文件（.md/.markdown/.mdx）。' }
  }

  let markdown
  try {
    markdown = await readFile(absolutePath, 'utf8')
  } catch {
    return { ok: false, code: 'unreadable', message: '无法读取该文件：它可能已被移动或删除。' }
  }
  if (markdown.trim() === '') return { ok: false, code: 'empty', message: '这个文档是空的，没有可发布的内容。' }

  const override = typeof input.visibility === 'string' ? input.visibility.toUpperCase() : ''
  const visibility = VISIBILITIES.includes(override) ? override : settings.visibility

  const created = await createMemo(settings, token, markdown, visibility, signal)
  if (!created.ok) return created
  return { ok: true, title: titleFor(markdown, absolutePath), link: created.link, visibility, prefix: created.prefix }
}

/** POST /memos with the document body. */
async function createMemo(settings, token, content, visibility, signal) {
  const sent = await memosFetch(settings, token, '/memos', { method: 'POST', body: JSON.stringify({ content, visibility }) }, signal)
  if (!sent.ok) return { ok: false, code: sent.code, message: sent.message }
  const { response, prefix } = sent
  if (response.status === 401 || response.status === 403) return tokenRejection(response.status)
  if (response.status < 200 || response.status >= 300) {
    const snippet = await safeText(response)
    return { ok: false, code: 'http', message: `Memos 返回 HTTP ${response.status}${snippet === '' ? '。' : `：${snippet}`}` }
  }
  const body = await response.json().catch(() => ({}))
  // Newer API answers {memo:{uid,…}}, older {data:{uid}}; the uid builds the
  // permalink shared with the user.
  const uid = body?.memo?.uid ?? body?.data?.uid ?? ''
  return { ok: true, prefix, link: uid === '' ? '' : `${settings.endpoint}/memos/${uid}` }
}

/** First heading (or the file stem) as the human label for the toast. */
function titleFor(markdown, absolutePath) {
  const heading = /^#{1,6}\s+(.+)$/m.exec(markdown)
  const text = (heading?.[1] ?? '').replace(/[*_`#]/g, '').trim()
  return text === '' ? basename(absolutePath, extname(absolutePath)) : text.slice(0, 120)
}

// ---------------------------------------------------------------------------
// Coordinate resolution: Session event file → absolute Host path.
// ---------------------------------------------------------------------------

/**
 * Resolve a delivered-file card's coordinates to a Host path.
 * @returns `{ ok: true, path }` or `{ ok: false, status, message }`.
 */
async function resolvePresentedPath(ctx, sessionId, seq, index, signal) {
  const read = await ctx.sessionQuery.readEvent({ sessionId, seq, before: 0, after: 0 }, signal)
  const event = read?.target
  const files = event?.type === 'deliverables/presented' && Array.isArray(event.data?.files) ? event.data.files : null
  if (files === null) return { ok: false, status: 404, message: '该对话里没有这条交付文件记录。' }
  const declared = files[index]
  const relPath = typeof declared?.path === 'string' ? declared.path.trim() : ''
  if (relPath === '') return { ok: false, status: 404, message: '这条交付记录里没有对应下标的文件。' }
  const session = read.session
  const stat = await ctx.workspaceFiles.stat(
    {
      sessionId,
      workspaceRoot: session?.cwd ?? ctx.get('sandboxPolicy')?.workspaceRoot,
    },
    relPath,
    signal,
  )
  return { ok: true, path: stat.absolutePath }
}

// ---------------------------------------------------------------------------
// Agent tool.
// ---------------------------------------------------------------------------

function toolDefinition(ctx, base) {
  return {
    name: 'memos_send',
    description:
      '把当前会话工作区里的一个 Markdown 文件发布为自托管 Memos 的一条备忘录（memo）。path 是相对会话工作区的 .md/.markdown 文件路径；visibility 可临时覆盖插件设置的默认可见性。发布前需要用户明确要求。',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '相对当前会话工作区的 Markdown 文件路径，例如 notes/report.md。' },
        visibility: { type: 'string', enum: VISIBILITIES, description: '可见性；省略时使用插件设置里的默认值。' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          title: { type: 'string' },
          link: { type: 'string' },
          visibility: { type: 'string' },
          code: { type: 'string' },
          message: { type: 'string' },
        },
        required: ['ok'],
      },
      render: (args, value) => [
        {
          type: 'text',
          text:
            value?.ok === true
              ? `已发布到 Memos：${value.title ?? ''}${value.link ? `（${value.link}）` : ''}，可见性 ${value.visibility ?? ''}。`
              : `发布到 Memos 失败：${value?.message ?? '未知错误'}`,
        },
      ],
    },
    isConcurrencySafe: () => false,
    execute: async (args, exec) => {
      const sessionId = exec?.agent?.id
      if (typeof sessionId !== 'string' || sessionId === '') {
        return { ok: false, code: 'no-session', message: '该工具只能在会话内调用（文件按工作区归属解析）。' }
      }
      const { settings } = await loadState(ctx, base)
      return sendDocument(
        ctx,
        settings,
        { sessionId, path: String(args?.path ?? ''), visibility: args?.visibility },
        exec?.signal,
      )
    },
  }
}

// ---------------------------------------------------------------------------
// Routes.
// ---------------------------------------------------------------------------

/** Register the three browser-facing routes. */
function registerRoutes(ctx, base) {
  // Connection settings.
  ctx.connection.fetch.register({
    path: CONFIG_PATH,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      if (request.method === 'GET') {
        const { settings, tokenConfigured } = await loadState(ctx, base)
        return json({ ok: true, value: { ...settings, tokenConfigured } })
      }
      const body = await readBody(request)
      if (body === null) return fail(400, 'bad-request', '请求体必须是 JSON 对象。')
      const { settings, tokenConfigured } = await loadState(ctx, base)
      const next = normalizeSettings(body, settings)
      if (typeof body.endpoint === 'string' && next.endpoint !== '' && !/^https?:\/\//i.test(next.endpoint)) {
        return fail(400, 'bad-endpoint', 'Memos 地址必须以 http:// 或 https:// 开头。')
      }
      if (typeof body.token === 'string' && body.token.trim() !== '') {
        await ctx.credentials.set(next.tokenRef, body.token.trim())
      }
      await saveSettings(next)
      prefixCache.delete(next.endpoint)
      const tokenIsConfigured = typeof body.token === 'string' && body.token.trim() !== '' ? true : tokenConfigured
      return json({ ok: true, value: { ...next, tokenConfigured: tokenIsConfigured } })
    },
  })

  // Connection test: one cheap authenticated GET through the prefix probe.
  ctx.connection.fetch.register({
    path: TEST_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const { settings } = await loadState(ctx, base)
      if (settings.endpoint === '') return fail(400, 'not-configured', '请先填写 Memos 地址。')
      const token = await resolveToken(ctx, settings)
      if (token === null) return fail(400, 'no-token', '请先填写 Memos 访问令牌。')
      const signal = AbortSignal.timeout(settings.timeoutMs)
      const sent = await memosFetch(settings, token, '/memos?pageSize=1', { method: 'GET' }, signal)
      if (!sent.ok) return fail(502, sent.code, sent.message)
      const { response, prefix } = sent
      if (response.status === 401 || response.status === 403) return fail(401, 'bad-token', tokenRejection(response.status).message)
      if (response.status < 200 || response.status >= 300) {
        const snippet = await safeText(response)
        return fail(502, 'http', `Memos 对 GET ${prefix}/memos 返回 HTTP ${response.status}${snippet === '' ? '。' : `：${snippet}`}`)
      }
      const body = await response.json().catch(() => ({}))
      const total = typeof body?.totalSize === 'number' ? body.totalSize : Array.isArray(body?.memos) ? body.memos.length : undefined
      return json({ ok: true, value: { prefix, total } })
    },
  })

  // Publish one document: either card coordinates or an explicit path.
  ctx.connection.fetch.register({
    path: SEND_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const body = await readBody(request)
      if (body === null) return fail(400, 'bad-request', '请求体必须是 JSON 对象。')
      const sessionId = body.sessionId
      if (typeof sessionId !== 'string' || sessionId === '') return fail(400, 'bad-request', '缺少会话标识。')
      const numeric = (value) => (value === undefined || value === null || !/^\d+$/.test(String(value)) ? undefined : Number(value))
      const seq = numeric(body.seq)
      const index = numeric(body.index)
      const input =
        seq !== undefined && index !== undefined
          ? { sessionId, seq, index }
          : { sessionId, path: typeof body.path === 'string' ? body.path : '' }
      if (typeof body.visibility === 'string') input.visibility = body.visibility
      const { settings } = await loadState(ctx, base)
      const signal = request.signal instanceof AbortSignal ? request.signal : AbortSignal.timeout(settings.timeoutMs)
      const result = await sendDocument(ctx, settings, input, signal)
      if (result.ok === true) return json({ ok: true, value: result })
      const status = result.code === 'not-configured' || result.code === 'no-token' || result.code === 'bad-token' ? 400 : 502
      return fail(status, result.code ?? 'send-failed', result.message ?? '发布失败。')
    },
  })
}

// ---------------------------------------------------------------------------
// Plugin entry.
// ---------------------------------------------------------------------------

/** Hard dependencies: the authenticated route registry, credentials, Session reads, workspace files, tools. */
export const inject = ['connection', 'credentials', 'sessionQuery', 'workspaceFiles', 'tools']

/**
 * Mount the routes and the Agent tool.
 * @param ctx host context carrying the injected services.
 * @param config the row's config (connection defaults).
 */
export function apply(ctx, config) {
  const base = normalizeSettings(config, DEFAULTS)
  ctx.effect(() => () => {}, 'dsh-memos-publish: lifetime')
  registerRoutes(ctx, base)
  ctx.effect(() => ctx.tools.register(toolDefinition(ctx, base)), 'dsh-memos-publish: memos_send tool')
}
