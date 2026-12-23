import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'

// Wrangler generates the Cloudflare bindings; JWT_SECRET is provisioned separately as a secret.
type Bindings = Env & { JWT_SECRET: string }

type AuthVariables = { userId: string; email: string }
type AppEnv = { Bindings: Bindings; Variables: AuthVariables }
type LedgerType = 'expense' | 'income'
type AccountType = 'cash' | 'bank' | 'e_wallet' | 'other'
type EntryRow = {
  id: string
  type: LedgerType
  amount_minor: number
  currency: string
  category_id: string | null
  category: string | null
  account_id: string | null
  account: string | null
  note: string
  occurred_at: string
  created_at: string
  updated_at: string
}

const app = new Hono<AppEnv>()
const encoder = new TextEncoder()
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7
const PBKDF2_ITERATIONS = 100_000
const DEFAULT_CATEGORIES: Array<{ name: string; type: LedgerType; icon: string; color: string }> = [
  { name: '餐饮美食', type: 'expense', icon: 'utensils', color: 'orange' },
  { name: '交通出行', type: 'expense', icon: 'car', color: 'blue' },
  { name: '生活购物', type: 'expense', icon: 'shopping', color: 'purple' },
  { name: '其他支出', type: 'expense', icon: 'other', color: 'blue' },
  { name: '工资收入', type: 'income', icon: 'income', color: 'green' },
  { name: '其他收入', type: 'income', icon: 'income', color: 'green' },
]

function jsonError(c: Context<AppEnv>, status: 400 | 401 | 404 | 409 | 500, code: string, message: string) {
  return c.json({ code, message }, status)
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

async function signToken(payload: { sub: string; email: string; exp: number }, secret: string): Promise<string> {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)))
  const content = `${header}.${body}`
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(content))
  return `${content}.${base64UrlEncode(new Uint8Array(signature))}`
}

async function verifyToken(token: string, secret: string): Promise<{ sub: string; email: string; exp: number } | null> {
  try {
    const [header, body, signature, extra] = token.split('.')
    if (!header || !body || !signature || extra) return null
    const parsedHeader = JSON.parse(new TextDecoder().decode(base64UrlDecode(header))) as { alg?: string }
    if (parsedHeader.alg !== 'HS256') return null
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const valid = await crypto.subtle.verify('HMAC', key, base64UrlDecode(signature), encoder.encode(`${header}.${body}`))
    if (!valid) return null
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(body))) as { sub?: string; email?: string; exp?: number }
    if (!payload.sub || !payload.email || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null
    return { sub: payload.sub, email: payload.email, exp: payload.exp }
  } catch {
    return null
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256)
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${base64UrlEncode(salt)}$${base64UrlEncode(new Uint8Array(bits))}`
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, expectedText] = stored.split('$')
  if (algorithm !== 'pbkdf2_sha256' || !iterationsText || !saltText || !expectedText) return false
  const iterations = Number(iterationsText)
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > PBKDF2_ITERATIONS) return false
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: base64UrlDecode(saltText), iterations, hash: 'SHA-256' }, key, 256)
  const actual = new Uint8Array(bits)
  const expected = base64UrlDecode(expectedText)
  if (actual.length !== expected.length) return false
  return crypto.subtle.timingSafeEqual(actual, expected)
}

async function issueToken(user: { id: string; email: string }, secret: string): Promise<string> {
  return signToken({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }, secret)
}

const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authorization = c.req.header('Authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  const payload = token ? await verifyToken(token, c.env.JWT_SECRET) : null
  if (!payload) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录或重新登录')
  c.set('userId', payload.sub)
  c.set('email', payload.email)
  await next()
}

function formatEntry(row: EntryRow) {
  const category = row.category || (row.type === 'income' ? '其他收入' : '其他支出')
  const iconKey = category === '餐饮美食' ? 'utensils'
    : category === '交通出行' ? 'car'
      : category === '生活购物' ? 'shopping'
        : row.type === 'income' ? 'income' : 'other'
  const color = iconKey === 'utensils' ? 'orange' : iconKey === 'car' ? 'blue' : iconKey === 'shopping' ? 'purple' : 'green'
  const date = new Date(row.occurred_at)
  const now = new Date()
  const time = date.toDateString() === now.toDateString()
    ? `今天 ${date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}`
    : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  return {
    id: row.id,
    title: row.note,
    categoryId: row.category_id,
    category,
    accountId: row.account_id,
    account: row.account || '默认账户',
    time,
    amountMinor: row.amount_minor,
    currency: row.currency,
    type: row.type,
    iconKey,
    color,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function resolveCategoryId(db: D1Database, userId: string, name: string, type: LedgerType): Promise<string> {
  const existing = await db.prepare('SELECT id FROM categories WHERE user_id = ? AND name = ? AND type = ? LIMIT 1')
    .bind(userId, name, type).first<{ id: string }>()
  if (existing) return existing.id
  await db.prepare('INSERT INTO categories (id, user_id, name, type) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, name, type) DO NOTHING')
    .bind(crypto.randomUUID(), userId, name, type).run()
  const resolved = await db.prepare('SELECT id FROM categories WHERE user_id = ? AND name = ? AND type = ? LIMIT 1')
    .bind(userId, name, type).first<{ id: string }>()
  if (!resolved) throw new Error('Unable to resolve ledger category')
  return resolved.id
}

app.use('/api/*', cors({
  origin: (origin, c) => {
    const allowed = c.env.FRONTEND_ORIGIN
    if (!origin || !allowed || allowed === '*') return allowed === '*' ? '*' : origin
    return origin === allowed ? origin : ''
  },
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
}))

app.get('/api/health', (c) => c.json({ ok: true, service: 'memo-ledger-api', environment: c.env.APP_ENV }))

app.post('/api/auth/register', async (c) => {
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) return jsonError(c, 500, 'AUTH_NOT_CONFIGURED', '服务端认证密钥尚未正确配置')
  const body = await c.req.json<{ email?: string; password?: string }>().catch(() => ({} as { email?: string; password?: string }))
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return jsonError(c, 400, 'INVALID_EMAIL', '请输入有效的邮箱地址')
  if (password.length < 10 || password.length > 128) return jsonError(c, 400, 'INVALID_PASSWORD', '密码长度需要为 10 到 128 位')

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1').bind(email).first<{ id: string }>()
  if (existing) return jsonError(c, 409, 'EMAIL_EXISTS', '该邮箱已经注册')
  const userId = crypto.randomUUID()
  const passwordHash = await hashPassword(password)
  try {
    const statements = [
      c.env.DB.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').bind(userId, email, passwordHash),
      ...DEFAULT_CATEGORIES.map((category) => c.env.DB.prepare('INSERT INTO categories (id, user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), userId, category.name, category.type, category.icon, category.color)),
      ...([
        { name: '现金', type: 'cash', icon: 'wallet', color: 'green' },
        { name: '银行卡', type: 'bank', icon: 'landmark', color: 'blue' },
        { name: '支付宝', type: 'e_wallet', icon: 'smartphone', color: 'blue' },
        { name: '微信', type: 'e_wallet', icon: 'message-circle', color: 'green' },
      ] as Array<{ name: string; type: AccountType; icon: string; color: string }>).map((account, index) => c.env.DB.prepare('INSERT INTO accounts (id, user_id, name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), userId, account.name, account.type, account.icon, account.color, index)),
    ]
    await c.env.DB.batch(statements)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown'
    if (message.includes('UNIQUE constraint failed')) return jsonError(c, 409, 'EMAIL_EXISTS', '该邮箱已经注册')
    console.error(JSON.stringify({ event: 'register_failed', message }))
    return jsonError(c, 500, 'REGISTER_FAILED', '注册暂时失败，请稍后重试')
  }
  const token = await issueToken({ id: userId, email }, c.env.JWT_SECRET)
  return c.json({ token, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS, user: { id: userId, email } }, 201)
})

app.post('/api/auth/login', async (c) => {
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) return jsonError(c, 500, 'AUTH_NOT_CONFIGURED', '服务端认证密钥尚未正确配置')
  const body = await c.req.json<{ email?: string; password?: string }>().catch(() => ({} as { email?: string; password?: string }))
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!email || !password) return jsonError(c, 400, 'INVALID_CREDENTIALS', '请输入邮箱和密码')
  const user = await c.env.DB.prepare('SELECT id, email, password_hash FROM users WHERE email = ? LIMIT 1')
    .bind(email).first<{ id: string; email: string; password_hash: string }>()
  if (!user || !(await verifyPassword(password, user.password_hash))) return jsonError(c, 401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
  const token = await issueToken({ id: user.id, email: user.email }, c.env.JWT_SECRET)
  return c.json({ token, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS, user: { id: user.id, email: user.email } })
})

app.use('/api/auth/me', authenticate)
app.get('/api/auth/me', (c) => c.json({ user: { id: c.get('userId'), email: c.get('email') } }))

app.use('/api/accounts', authenticate)
app.use('/api/accounts/*', authenticate)

app.get('/api/accounts', async (c) => {
  const rows = await c.env.DB.prepare(`
    SELECT a.id, a.name, a.type, a.opening_balance_minor, a.icon, a.color, a.sort_order, a.is_archived,
      a.opening_balance_minor
        + COALESCE(SUM(CASE WHEN e.type = 'income' THEN e.amount_minor WHEN e.type = 'expense' THEN -e.amount_minor ELSE 0 END), 0)
        + COALESCE((SELECT SUM(t.amount_minor) FROM account_transfers t WHERE t.to_account_id = a.id AND t.user_id = a.user_id AND t.deleted_at IS NULL), 0)
        - COALESCE((SELECT SUM(t.amount_minor) FROM account_transfers t WHERE t.from_account_id = a.id AND t.user_id = a.user_id AND t.deleted_at IS NULL), 0) AS balance_minor,
      COUNT(e.id) AS entry_count
    FROM accounts a
    LEFT JOIN ledger_entries e ON e.account_id = a.id AND e.user_id = a.user_id AND e.deleted_at IS NULL
    WHERE a.user_id = ?
    GROUP BY a.id
    ORDER BY a.is_archived, a.sort_order, a.name
  `).bind(c.get('userId')).all<{
    id: string; name: string; type: AccountType; opening_balance_minor: number; icon: string | null; color: string | null;
    sort_order: number; is_archived: number; balance_minor: number; entry_count: number
  }>()
  return c.json({ accounts: (rows.results || []).map((row) => ({
    id: row.id, name: row.name, type: row.type, openingBalanceMinor: row.opening_balance_minor,
    balanceMinor: row.balance_minor, icon: row.icon, color: row.color, sortOrder: row.sort_order,
    isArchived: row.is_archived === 1, entryCount: row.entry_count,
  })) })
})

app.post('/api/accounts', async (c) => {
  const body = await c.req.json<{ name?: string; type?: AccountType; openingBalanceMinor?: number }>().catch(() => ({} as { name?: string; type?: AccountType; openingBalanceMinor?: number }))
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const type = body.type
  const openingBalanceMinor = body.openingBalanceMinor ?? 0
  if (!name || name.length > 40) return jsonError(c, 400, 'INVALID_NAME', '账户名称不能为空且不能超过 40 个字符')
  if (!['cash', 'bank', 'e_wallet', 'other'].includes(type || '')) return jsonError(c, 400, 'INVALID_TYPE', '账户类型不正确')
  if (!Number.isSafeInteger(openingBalanceMinor) || openingBalanceMinor < 0 || openingBalanceMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_BALANCE', '期初余额必须为不小于 0 的有效金额')
  const id = crypto.randomUUID()
  try {
    await c.env.DB.prepare('INSERT INTO accounts (id, user_id, name, type, opening_balance_minor) VALUES (?, ?, ?, ?, ?)')
      .bind(id, c.get('userId'), name, type, openingBalanceMinor).run()
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) return jsonError(c, 409, 'ACCOUNT_EXISTS', '已存在同名账户')
    throw error
  }
  return c.json({ account: { id, name, type, openingBalanceMinor, balanceMinor: openingBalanceMinor, isArchived: false, entryCount: 0 } }, 201)
})

app.patch('/api/accounts/:id', async (c) => {
  const body = await c.req.json<{ name?: string; type?: AccountType; openingBalanceMinor?: number; isArchived?: boolean }>().catch(() => ({} as { name?: string; type?: AccountType; openingBalanceMinor?: number; isArchived?: boolean }))
  const userId = c.get('userId')
  const existing = await c.env.DB.prepare('SELECT id, name, type, opening_balance_minor, is_archived FROM accounts WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), userId).first<{ id: string; name: string; type: AccountType; opening_balance_minor: number; is_archived: number }>()
  if (!existing) return jsonError(c, 404, 'ACCOUNT_NOT_FOUND', '账户不存在')
  const name = body.name === undefined ? existing.name : typeof body.name === 'string' ? body.name.trim() : ''
  const type = body.type === undefined ? existing.type : body.type
  const openingBalanceMinor = body.openingBalanceMinor === undefined ? existing.opening_balance_minor : body.openingBalanceMinor
  const isArchived = body.isArchived === undefined ? existing.is_archived === 1 : body.isArchived
  if (!name || name.length > 40) return jsonError(c, 400, 'INVALID_NAME', '账户名称不能为空且不能超过 40 个字符')
  if (!['cash', 'bank', 'e_wallet', 'other'].includes(type)) return jsonError(c, 400, 'INVALID_TYPE', '账户类型不正确')
  if (!Number.isSafeInteger(openingBalanceMinor) || openingBalanceMinor < 0 || openingBalanceMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_BALANCE', '期初余额必须为不小于 0 的有效金额')
  if (body.isArchived !== undefined && typeof body.isArchived !== 'boolean') return jsonError(c, 400, 'INVALID_ARCHIVE_STATUS', '账户归档状态不正确')
  if (isArchived && existing.is_archived === 0) {
    const active = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM accounts WHERE user_id = ? AND is_archived = 0').bind(userId).first<{ count: number }>()
    if ((active?.count || 0) <= 1) return jsonError(c, 409, 'LAST_ACTIVE_ACCOUNT', '至少保留一个启用状态的账户')
  }
  try {
    await c.env.DB.prepare("UPDATE accounts SET name = ?, type = ?, opening_balance_minor = ?, is_archived = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ?")
      .bind(name, type, openingBalanceMinor, isArchived ? 1 : 0, existing.id, userId).run()
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) return jsonError(c, 409, 'ACCOUNT_EXISTS', '已存在同名账户')
    throw error
  }
  return c.json({ account: { id: existing.id, name, type, openingBalanceMinor, isArchived } })
})

app.delete('/api/accounts/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare('SELECT id, is_archived FROM accounts WHERE id = ? AND user_id = ?').bind(id, userId).first<{ id: string; is_archived: number }>()
  if (!existing) return jsonError(c, 404, 'ACCOUNT_NOT_FOUND', '账户不存在')
  if (existing.is_archived === 0) {
    const active = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM accounts WHERE user_id = ? AND is_archived = 0').bind(userId).first<{ count: number }>()
    if ((active?.count || 0) <= 1) return jsonError(c, 409, 'LAST_ACTIVE_ACCOUNT', '至少保留一个启用状态的账户')
  }
  const [usage, transferUsage] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM ledger_entries WHERE user_id = ? AND account_id = ?').bind(userId, id).first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM account_transfers WHERE user_id = ? AND (from_account_id = ? OR to_account_id = ?)').bind(userId, id, id).first<{ count: number }>(),
  ])
  if ((usage?.count || 0) > 0 || (transferUsage?.count || 0) > 0) return jsonError(c, 409, 'ACCOUNT_IN_USE', '该账户已有账单或转账记录，请先归档，不要删除历史账户')
  await c.env.DB.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?').bind(id, userId).run()
  return c.json({ ok: true })
})

app.use('/api/transfers', authenticate)
app.use('/api/transfers/*', authenticate)

app.get('/api/transfers', async (c) => {
  const rows = await c.env.DB.prepare(`
    SELECT t.id, t.from_account_id, fa.name AS from_account, t.to_account_id, ta.name AS to_account,
      t.amount_minor, t.note, t.occurred_at, t.created_at
    FROM account_transfers t
    INNER JOIN accounts fa ON fa.id = t.from_account_id AND fa.user_id = t.user_id
    INNER JOIN accounts ta ON ta.id = t.to_account_id AND ta.user_id = t.user_id
    WHERE t.user_id = ? AND t.deleted_at IS NULL
    ORDER BY t.occurred_at DESC, t.created_at DESC LIMIT 200
  `).bind(c.get('userId')).all<{
    id: string; from_account_id: string; from_account: string; to_account_id: string; to_account: string;
    amount_minor: number; note: string; occurred_at: string; created_at: string
  }>()
  return c.json({ transfers: (rows.results || []).map((row) => ({
    id: row.id, fromAccountId: row.from_account_id, fromAccount: row.from_account,
    toAccountId: row.to_account_id, toAccount: row.to_account, amountMinor: row.amount_minor,
    note: row.note, occurredAt: row.occurred_at, createdAt: row.created_at,
  })) })
})

app.post('/api/transfers', async (c) => {
  const body = await c.req.json<{ fromAccountId?: string; toAccountId?: string; amountMinor?: number; note?: string; occurredAt?: string }>()
    .catch(() => ({} as { fromAccountId?: string; toAccountId?: string; amountMinor?: number; note?: string; occurredAt?: string }))
  const userId = c.get('userId')
  const fromAccountId = typeof body.fromAccountId === 'string' ? body.fromAccountId : ''
  const toAccountId = typeof body.toAccountId === 'string' ? body.toAccountId : ''
  const amountMinor = body.amountMinor
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  const occurredAt = typeof body.occurredAt === 'string' && body.occurredAt ? body.occurredAt : new Date().toISOString()
  if (!fromAccountId || !toAccountId) return jsonError(c, 400, 'INVALID_ACCOUNT', '请选择转出账户和转入账户')
  if (fromAccountId === toAccountId) return jsonError(c, 400, 'SAME_ACCOUNT', '转出账户和转入账户不能相同')
  if (!Number.isSafeInteger(amountMinor) || !amountMinor || amountMinor < 1 || amountMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_AMOUNT', '转账金额必须为有效的正整数分')
  if (note.length > 200) return jsonError(c, 400, 'INVALID_NOTE', '转账备注不能超过 200 个字符')
  if (!Number.isFinite(Date.parse(occurredAt))) return jsonError(c, 400, 'INVALID_DATE', '转账时间不正确')
  const [fromAccount, toAccount] = await Promise.all([
    c.env.DB.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0').bind(fromAccountId, userId).first<{ id: string }>(),
    c.env.DB.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0').bind(toAccountId, userId).first<{ id: string }>(),
  ])
  if (!fromAccount || !toAccount) return jsonError(c, 400, 'ACCOUNT_NOT_FOUND', '转账账户不存在或已归档')
  const id = crypto.randomUUID()
  const result = await c.env.DB.prepare(`
    INSERT INTO account_transfers (id, user_id, from_account_id, to_account_id, amount_minor, note, occurred_at)
    SELECT ?, ?, ?, ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM accounts target WHERE target.id = ? AND target.user_id = ? AND target.is_archived = 0)
      AND (
      SELECT a.opening_balance_minor
        + COALESCE((SELECT SUM(CASE WHEN e.type = 'income' THEN e.amount_minor ELSE -e.amount_minor END) FROM ledger_entries e WHERE e.account_id = a.id AND e.user_id = a.user_id AND e.deleted_at IS NULL), 0)
        + COALESCE((SELECT SUM(t.amount_minor) FROM account_transfers t WHERE t.to_account_id = a.id AND t.user_id = a.user_id AND t.deleted_at IS NULL), 0)
        - COALESCE((SELECT SUM(t.amount_minor) FROM account_transfers t WHERE t.from_account_id = a.id AND t.user_id = a.user_id AND t.deleted_at IS NULL), 0)
      FROM accounts a WHERE a.id = ? AND a.user_id = ? AND a.is_archived = 0
    ) >= ?
  `).bind(id, userId, fromAccountId, toAccountId, amountMinor, note, new Date(occurredAt).toISOString(), toAccountId, userId, fromAccountId, userId, amountMinor).run()
  if (!result.meta.changes) return jsonError(c, 409, 'INSUFFICIENT_BALANCE', '转出账户余额不足，无法完成转账')
  return c.json({ transfer: { id, fromAccountId, toAccountId, amountMinor, note, occurredAt: new Date(occurredAt).toISOString() } }, 201)
})

app.delete('/api/transfers/:id', async (c) => {
  const result = await c.env.DB.prepare("UPDATE account_transfers SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
    .bind(c.req.param('id'), c.get('userId')).run()
  if (!result.meta.changes) return jsonError(c, 404, 'TRANSFER_NOT_FOUND', '转账记录不存在')
  return c.json({ ok: true })
})

app.use('/api/categories', authenticate)
app.use('/api/categories/*', authenticate)

app.get('/api/categories', async (c) => {
  const type = c.req.query('type')
  if (type && type !== 'expense' && type !== 'income') return jsonError(c, 400, 'INVALID_TYPE', '分类类型不正确')
  const rows = await c.env.DB.prepare(`
    SELECT id, name, type, icon, color, sort_order
    FROM categories WHERE user_id = ? ${type ? 'AND type = ?' : ''}
    ORDER BY type, sort_order, name
  `).bind(...(type ? [c.get('userId'), type] : [c.get('userId')])).all<{
    id: string; name: string; type: LedgerType; icon: string | null; color: string | null; sort_order: number
  }>()
  return c.json({ categories: (rows.results || []).map((row) => ({
    id: row.id, name: row.name, type: row.type, icon: row.icon, color: row.color, sortOrder: row.sort_order,
  })) })
})

app.post('/api/categories', async (c) => {
  const body = await c.req.json<{ name?: string; type?: LedgerType; icon?: string; color?: string }>().catch(() => ({} as { name?: string; type?: LedgerType; icon?: string; color?: string }))
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const type = body.type
  if (!name || name.length > 40) return jsonError(c, 400, 'INVALID_NAME', '分类名称不能为空且不能超过 40 个字符')
  if (type !== 'expense' && type !== 'income') return jsonError(c, 400, 'INVALID_TYPE', '分类类型不正确')
  const id = crypto.randomUUID()
  try {
    await c.env.DB.prepare('INSERT INTO categories (id, user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, c.get('userId'), name, type, body.icon || null, body.color || null).run()
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) return jsonError(c, 409, 'CATEGORY_EXISTS', '同一收支类型下已存在这个分类')
    throw error
  }
  return c.json({ category: { id, name, type, icon: body.icon || null, color: body.color || null, sortOrder: 0 } }, 201)
})

app.patch('/api/categories/:id', async (c) => {
  const body = await c.req.json<{ name?: string; icon?: string | null; color?: string | null; sortOrder?: number }>().catch(() => ({} as { name?: string; icon?: string | null; color?: string | null; sortOrder?: number }))
  const userId = c.get('userId')
  const existing = await c.env.DB.prepare('SELECT id, name, type, icon, color, sort_order FROM categories WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), userId).first<{ id: string; name: string; type: LedgerType; icon: string | null; color: string | null; sort_order: number }>()
  if (!existing) return jsonError(c, 404, 'CATEGORY_NOT_FOUND', '分类不存在')
  const name = body.name === undefined ? existing.name : typeof body.name === 'string' ? body.name.trim() : ''
  const sortOrder = body.sortOrder === undefined ? existing.sort_order : body.sortOrder
  if (!name || name.length > 40) return jsonError(c, 400, 'INVALID_NAME', '分类名称不能为空且不能超过 40 个字符')
  if (!Number.isInteger(sortOrder) || sortOrder < 0) return jsonError(c, 400, 'INVALID_SORT_ORDER', '排序值不正确')
  try {
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE categories SET name = ?, icon = ?, color = ?, sort_order = ? WHERE id = ? AND user_id = ?')
        .bind(name, body.icon === undefined ? existing.icon : body.icon, body.color === undefined ? existing.color : body.color, sortOrder, existing.id, userId),
      c.env.DB.prepare("UPDATE budgets SET category_name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND category_id = ?")
        .bind(name, userId, existing.id),
    ])
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) return jsonError(c, 409, 'CATEGORY_EXISTS', '同一收支类型下已存在这个分类')
    throw error
  }
  return c.json({ category: { id: existing.id, name, type: existing.type, icon: body.icon === undefined ? existing.icon : body.icon, color: body.color === undefined ? existing.color : body.color, sortOrder } })
})

app.delete('/api/categories/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').bind(id, userId).first<{ id: string }>()
  if (!existing) return jsonError(c, 404, 'CATEGORY_NOT_FOUND', '分类不存在')
  const [entriesUsing, budgetsUsing] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM ledger_entries WHERE user_id = ? AND category_id = ?').bind(userId, id).first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM budgets WHERE user_id = ? AND category_id = ?').bind(userId, id).first<{ count: number }>(),
  ])
  if ((entriesUsing?.count || 0) > 0 || (budgetsUsing?.count || 0) > 0) return jsonError(c, 409, 'CATEGORY_IN_USE', '该分类已被账单或预算使用，请先调整关联数据')
  await c.env.DB.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').bind(id, userId).run()
  return c.json({ ok: true })
})

app.use('/api/entries', authenticate)
app.use('/api/entries/*', authenticate)

app.get('/api/entries', async (c) => {
  const requestedLimit = Number(c.req.query('limit') || 100)
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 200) : 100
  const rows = await c.env.DB.prepare(`
    SELECT e.id, e.type, e.amount_minor, e.currency, e.category_id, c.name AS category, e.account_id, a.name AS account, e.note, e.occurred_at, e.created_at, e.updated_at
    FROM ledger_entries e
    LEFT JOIN categories c ON c.id = e.category_id AND c.user_id = e.user_id
    LEFT JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.user_id = ? AND e.deleted_at IS NULL
    ORDER BY e.occurred_at DESC, e.created_at DESC LIMIT ?
  `).bind(c.get('userId'), limit).all<EntryRow>()
  return c.json({ entries: (rows.results || []).map(formatEntry) })
})

app.post('/api/entries', async (c) => {
  const body = await c.req.json<{ title?: string; category?: string; categoryId?: string; accountId?: string; amountMinor?: number; type?: LedgerType; currency?: string; occurredAt?: string }>().catch(() => ({} as { title?: string; category?: string; categoryId?: string; accountId?: string; amountMinor?: number; type?: LedgerType; currency?: string; occurredAt?: string }))
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const amountMinor = body.amountMinor
  const type = body.type
  const currency = typeof body.currency === 'string' ? body.currency.toUpperCase() : 'CNY'
  const occurredAt = typeof body.occurredAt === 'string' && body.occurredAt ? body.occurredAt : new Date().toISOString()
  const categoryName = (typeof body.category === 'string' ? body.category.trim() : '') || (type === 'income' ? '其他收入' : '其他支出')
  if (!title || title.length > 200) return jsonError(c, 400, 'INVALID_TITLE', '账单内容不能为空且不能超过 200 个字符')
  if (!Number.isSafeInteger(amountMinor) || !amountMinor || amountMinor < 1 || amountMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_AMOUNT', '金额必须为有效的正整数分')
  if (type !== 'expense' && type !== 'income') return jsonError(c, 400, 'INVALID_TYPE', '账单类型不正确')
  if (!/^[A-Z]{3}$/.test(currency)) return jsonError(c, 400, 'INVALID_CURRENCY', '币种必须为 3 位字母代码')
  if (!Number.isFinite(Date.parse(occurredAt))) return jsonError(c, 400, 'INVALID_DATE', '账单时间不正确')
  if (categoryName.length > 40) return jsonError(c, 400, 'INVALID_CATEGORY', '分类名称不能超过 40 个字符')

  const userId = c.get('userId')
  let accountId = body.accountId || ''
  if (accountId) {
    const selectedAccount = await c.env.DB.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0').bind(accountId, userId).first<{ id: string }>()
    if (!selectedAccount) return jsonError(c, 400, 'ACCOUNT_NOT_FOUND', '请选择一个有效且已启用的账户')
  } else {
    const defaultAccount = await c.env.DB.prepare('SELECT id FROM accounts WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order, name LIMIT 1').bind(userId).first<{ id: string }>()
    if (!defaultAccount) return jsonError(c, 400, 'ACCOUNT_NOT_FOUND', '请先创建并启用一个账户')
    accountId = defaultAccount.id
  }
  let categoryId = body.categoryId || ''
  if (categoryId) {
    const selected = await c.env.DB.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ? AND type = ?').bind(categoryId, userId, type).first<{ id: string }>()
    if (!selected) return jsonError(c, 400, 'CATEGORY_NOT_FOUND', '请选择当前收支类型下的有效分类')
  } else {
    categoryId = await resolveCategoryId(c.env.DB, userId, categoryName, type)
  }
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO ledger_entries (id, user_id, type, amount_minor, currency, category_id, account_id, note, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, userId, type, amountMinor, currency, categoryId, accountId, title, new Date(occurredAt).toISOString()).run()
  const row = await c.env.DB.prepare(`
    SELECT e.id, e.type, e.amount_minor, e.currency, e.category_id, c.name AS category, e.account_id, a.name AS account, e.note, e.occurred_at, e.created_at, e.updated_at
    FROM ledger_entries e LEFT JOIN categories c ON c.id = e.category_id AND c.user_id = e.user_id
    LEFT JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.id = ? AND e.user_id = ?
  `).bind(id, userId).first<EntryRow>()
  return c.json({ entry: row ? formatEntry(row) : null }, 201)
})

app.patch('/api/entries/:id', async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId')
  const existing = await c.env.DB.prepare('SELECT id, type, amount_minor, note, occurred_at, category_id, account_id FROM ledger_entries WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(id, userId).first<{ id: string; type: LedgerType; amount_minor: number; note: string; occurred_at: string; category_id: string | null; account_id: string | null }>()
  if (!existing) return jsonError(c, 404, 'ENTRY_NOT_FOUND', '账单不存在')
  const body = await c.req.json<{ title?: string; category?: string; categoryId?: string; accountId?: string; amountMinor?: number; type?: LedgerType; occurredAt?: string }>().catch(() => ({} as { title?: string; category?: string; categoryId?: string; accountId?: string; amountMinor?: number; type?: LedgerType; occurredAt?: string }))
  const title = body.title === undefined ? existing.note : typeof body.title === 'string' ? body.title.trim() : ''
  const amountMinor = body.amountMinor === undefined ? existing.amount_minor : body.amountMinor
  const type = body.type || existing.type
  const occurredAt = body.occurredAt === undefined ? existing.occurred_at : typeof body.occurredAt === 'string' ? body.occurredAt : ''
  if (!title || title.length > 200) return jsonError(c, 400, 'INVALID_TITLE', '账单内容不能为空且不能超过 200 个字符')
  if (!Number.isSafeInteger(amountMinor) || !amountMinor || amountMinor < 1 || amountMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_AMOUNT', '金额必须为有效的正整数分')
  if (type !== 'expense' && type !== 'income') return jsonError(c, 400, 'INVALID_TYPE', '账单类型不正确')
  if (!Number.isFinite(Date.parse(occurredAt))) return jsonError(c, 400, 'INVALID_DATE', '账单时间不正确')
  let categoryId = existing.category_id
  let accountId = existing.account_id || ''
  if (body.accountId !== undefined) {
    const selectedAccount = await c.env.DB.prepare('SELECT id, is_archived FROM accounts WHERE id = ? AND user_id = ?').bind(body.accountId, userId).first<{ id: string; is_archived: number }>()
    if (!selectedAccount || (selectedAccount.is_archived === 1 && body.accountId !== existing.account_id)) return jsonError(c, 400, 'ACCOUNT_NOT_FOUND', '请选择一个有效且已启用的账户')
    accountId = selectedAccount.id
  }
  if (body.categoryId !== undefined) {
    const selected = await c.env.DB.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ? AND type = ?').bind(body.categoryId, userId, type).first<{ id: string }>()
    if (!selected) return jsonError(c, 400, 'CATEGORY_NOT_FOUND', '请选择当前收支类型下的有效分类')
    categoryId = selected.id
  } else if (body.category !== undefined || type !== existing.type) {
    const categoryName = (typeof body.category === 'string' ? body.category.trim() : '') || (type === 'income' ? '其他收入' : '其他支出')
    if (categoryName.length > 40) return jsonError(c, 400, 'INVALID_CATEGORY', '分类名称不能超过 40 个字符')
    categoryId = await resolveCategoryId(c.env.DB, userId, categoryName, type)
  }
  await c.env.DB.prepare('UPDATE ledger_entries SET type = ?, amount_minor = ?, category_id = ?, account_id = ?, note = ?, occurred_at = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\') WHERE id = ? AND user_id = ?')
    .bind(type, amountMinor, categoryId, accountId, title, new Date(occurredAt).toISOString(), id, userId).run()
  const row = await c.env.DB.prepare(`
    SELECT e.id, e.type, e.amount_minor, e.currency, e.category_id, c.name AS category, e.account_id, a.name AS account, e.note, e.occurred_at, e.created_at, e.updated_at
    FROM ledger_entries e LEFT JOIN categories c ON c.id = e.category_id AND c.user_id = e.user_id
    LEFT JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.id = ? AND e.user_id = ?
  `).bind(id, userId).first<EntryRow>()
  return c.json({ entry: row ? formatEntry(row) : null })
})

app.delete('/api/entries/:id', async (c) => {
  const result = await c.env.DB.prepare("UPDATE ledger_entries SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
    .bind(c.req.param('id'), c.get('userId')).run()
  if (!result.meta.changes) return jsonError(c, 404, 'ENTRY_NOT_FOUND', '账单不存在')
  return c.json({ ok: true })
})

app.use('/api/budgets', authenticate)
app.use('/api/budgets/*', authenticate)

app.get('/api/budgets', async (c) => {
  const month = c.req.query('month') || ''
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return jsonError(c, 400, 'INVALID_MONTH', '月份格式应为 YYYY-MM')
  const rows = await c.env.DB.prepare(`
    SELECT b.id, b.month, b.category_id, bc.name AS category_name, b.amount_minor,
      COALESCE(SUM(e.amount_minor), 0) AS spent_minor
    FROM budgets b
    LEFT JOIN ledger_entries e ON e.user_id = b.user_id
      AND e.type = 'expense' AND e.deleted_at IS NULL AND substr(e.occurred_at, 1, 7) = b.month
      AND (b.category_id IS NULL OR e.category_id = b.category_id)
    LEFT JOIN categories bc ON bc.id = b.category_id AND bc.user_id = b.user_id
    WHERE b.user_id = ? AND b.month = ?
    GROUP BY b.id
    ORDER BY CASE WHEN b.category_name = '' THEN 0 ELSE 1 END, b.category_name
  `).bind(c.get('userId'), month).all<{ id: string; month: string; category_id: string | null; category_name: string; amount_minor: number; spent_minor: number }>()
  return c.json({ budgets: (rows.results || []).map((row) => ({
    id: row.id, month: row.month, categoryId: row.category_id, category: row.category_name || null,
    amountMinor: row.amount_minor, spentMinor: row.spent_minor,
  })) })
})

app.put('/api/budgets', async (c) => {
  const body = await c.req.json<{ month?: string; category?: string | null; categoryId?: string | null; amountMinor?: number }>().catch(() => ({} as { month?: string; category?: string | null; categoryId?: string | null; amountMinor?: number }))
  const month = typeof body.month === 'string' ? body.month : ''
  let categoryId = typeof body.categoryId === 'string' ? body.categoryId : ''
  let category = typeof body.category === 'string' ? body.category.trim() : ''
  const amountMinor = body.amountMinor
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return jsonError(c, 400, 'INVALID_MONTH', '月份格式应为 YYYY-MM')
  if (category.length > 40) return jsonError(c, 400, 'INVALID_CATEGORY', '分类名称不能超过 40 个字符')
  if (!Number.isSafeInteger(amountMinor) || !amountMinor || amountMinor < 1 || amountMinor > 1_000_000_000_000) return jsonError(c, 400, 'INVALID_AMOUNT', '预算金额必须为有效的正整数分')
  const userId = c.get('userId')
  if (categoryId) {
    const selected = await c.env.DB.prepare("SELECT id, name FROM categories WHERE id = ? AND user_id = ? AND type = 'expense' LIMIT 1")
      .bind(categoryId, userId).first<{ id: string; name: string }>()
    if (!selected) return jsonError(c, 400, 'CATEGORY_NOT_FOUND', '请选择已有的支出分类')
    category = selected.name
  } else if (category) {
    const exists = await c.env.DB.prepare("SELECT id, name FROM categories WHERE user_id = ? AND name = ? AND type = 'expense' LIMIT 1")
      .bind(userId, category).first<{ id: string; name: string }>()
    if (!exists) return jsonError(c, 400, 'CATEGORY_NOT_FOUND', '请选择已有的支出分类')
    categoryId = exists.id
  }
  const id = crypto.randomUUID()
  await c.env.DB.prepare(`
    INSERT INTO budgets (id, user_id, month, category_name, category_id, amount_minor) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, month, category_name) DO UPDATE SET
      category_id = excluded.category_id,
      amount_minor = excluded.amount_minor, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  `).bind(id, userId, month, category, categoryId || null, amountMinor).run()
  const budget = await c.env.DB.prepare('SELECT id, month, category_id, category_name, amount_minor FROM budgets WHERE user_id = ? AND month = ? AND category_name = ?')
    .bind(userId, month, category).first<{ id: string; month: string; category_id: string | null; category_name: string; amount_minor: number }>()
  return c.json({ budget: budget ? { id: budget.id, month: budget.month, categoryId: budget.category_id, category: budget.category_name || null, amountMinor: budget.amount_minor } : null })
})

app.delete('/api/budgets/:id', async (c) => {
  const result = await c.env.DB.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), c.get('userId')).run()
  if (!result.meta.changes) return jsonError(c, 404, 'BUDGET_NOT_FOUND', '预算不存在')
  return c.json({ ok: true })
})

app.notFound((c) => c.json({ code: 'NOT_FOUND', message: '接口不存在' }, 404))
app.onError((error, c) => {
  console.error(JSON.stringify({ event: 'request_failed', path: new URL(c.req.url).pathname, message: error instanceof Error ? error.message : 'unknown', stack: error instanceof Error ? error.stack : undefined }))
  return c.json({ code: 'INTERNAL_ERROR', message: '服务器暂时不可用' }, 500)
})

export default {
  fetch: async (
    request: Request,
    env: Bindings,
    ctx: ExecutionContext,
  ): Promise<Response> => {
    return await app.fetch(request, env, ctx)
  },
}
