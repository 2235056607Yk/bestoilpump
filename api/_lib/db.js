'use strict'

// Neon (Postgres) access over HTTP —— 无需安装 pg 驱动
// 环境变量：DATABASE_URL=postgresql://...neon.tech/db?sslmode=require

const RAW = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || ''

let HOST = ''
try {
  if (RAW) HOST = new URL(RAW).hostname
} catch (e) {
  HOST = ''
}

function enabled() {
  return Boolean(RAW && HOST)
}

async function sql(query, params) {
  if (!enabled()) throw new Error('DATABASE_URL 未配置')
  const res = await fetch('https://' + HOST + '/sql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': RAW,
    },
    body: JSON.stringify({ query, params: params || [] }),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch (e) { json = null }
  if (!res.ok) {
    const msg = (json && (json.message || json.code)) || text.slice(0, 200)
    throw new Error('Neon ' + res.status + ': ' + msg)
  }
  return json
}

async function ensureTable() {
  await sql(`CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
}

// ---- 键值封装（与原先 Vercel KV 用法保持一致） ----
async function kvGet(key) {
  const j = await sql('SELECT value FROM kv WHERE key = $1', [key])
  const row = j && j.rows && j.rows[0]
  if (!row) return null
  const v = row.value
  return typeof v === 'string' ? v : JSON.stringify(v)
}

async function kvSet(key, value) {
  await sql(
    `INSERT INTO kv (key, value, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, typeof value === 'string' ? value : JSON.stringify(value)]
  )
}

async function kvDel(key) {
  await sql('DELETE FROM kv WHERE key = $1', [key])
}

async function kvKeys(prefix) {
  const j = await sql("SELECT key FROM kv WHERE key LIKE $1 ORDER BY key", [prefix + '%'])
  return (j && j.rows ? j.rows : []).map((r) => r.key)
}

module.exports = { enabled, sql, ensureTable, kvGet, kvSet, kvDel, kvKeys, HOST }
