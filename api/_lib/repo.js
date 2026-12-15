'use strict'

// 结构化数据层（Neon / Postgres over HTTP）
// 表：users / remarks / oe_overrides / oe_records / kv(遗留缓存)

const db = require('./db')

let schemaReady = false
let schemaPromise = null

async function ensureSchema() {
  if (schemaReady) return
  if (!schemaPromise) schemaPromise = bootstrapSchema()
  try {
    await schemaPromise
  } catch (e) {
    schemaPromise = null
    throw e
  }
}

async function bootstrapSchema() {
  // 先做一次极廉价的探测：表都齐全时跳过全部 DDL。
  // 原来每次冷启动都发 7 条 CREATE/DDL，实测 6.3 秒，直接拖慢首字时间，
  // 也是爬虫抓取缓慢的重要原因。
  try {
    const j = await db.sql(`SELECT to_regclass('public.oe_records') AS oer,
                                   to_regclass('public.users') AS usr,
                                   to_regclass('public.oe_overrides') AS ovr,
                                   to_regclass('public.remarks') AS rmk,
                                   to_regclass('public.kv') AS kv`)
    const r = (j.rows || [])[0] || {}
    if (r.oer && r.usr && r.ovr && r.rmk && r.kv) {
      schemaReady = true
      return
    }
  } catch (e) {
    /* 探测失败时按原路径建表 */
  }
  await db.sql(`CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql(`CREATE TABLE IF NOT EXISTS oe_records (
    slug TEXT PRIMARY KEY,
    oe TEXT NOT NULL,
    name TEXT,
    position TEXT,
    models JSONB DEFAULT '[]'::jsonb,
    brand TEXT,
    tr JSONB,
    deleted BOOLEAN NOT NULL DEFAULT false,
    source TEXT DEFAULT 'static',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql(`CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    salt TEXT,
    hash TEXT,
    iterations INT DEFAULT 120000,
    keylen INT DEFAULT 32,
    digest TEXT DEFAULT 'sha256',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql(`CREATE TABLE IF NOT EXISTS remarks (
    username TEXT PRIMARY KEY,
    remark TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql(`CREATE TABLE IF NOT EXISTS oe_overrides (
    slug TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('added', 'deleted')),
    payload JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql('CREATE INDEX IF NOT EXISTS idx_oe_records_oe ON oe_records (oe)')
  await db.sql('CREATE INDEX IF NOT EXISTS idx_oe_records_brand ON oe_records (brand)')
  schemaReady = true
}

// ---------- users ----------
function rowToUser(r) {
  if (!r) return null
  return {
    username: r.username,
    role: r.role,
    active: r.active !== false,
    salt: r.salt || undefined,
    hash: r.hash || undefined,
    iterations: r.iterations || undefined,
    keylen: r.keylen || undefined,
    digest: r.digest || undefined,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    createdBy: r.created_by || undefined,
  }
}

async function getUser(username) {
  await ensureSchema()
  const j = await db.sql('SELECT * FROM users WHERE username = $1', [username])
  return rowToUser(j.rows && j.rows[0])
}

async function saveUser(user) {
  await ensureSchema()
  await db.sql(
    `INSERT INTO users (username, role, active, salt, hash, iterations, keylen, digest, created_at, created_by, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, COALESCE($9, now()), $10, now())
     ON CONFLICT (username) DO UPDATE SET
       role = EXCLUDED.role, active = EXCLUDED.active, salt = EXCLUDED.salt, hash = EXCLUDED.hash,
       iterations = EXCLUDED.iterations, keylen = EXCLUDED.keylen, digest = EXCLUDED.digest,
       updated_at = now()`,
    [user.username, user.role, user.active !== false, user.salt || null, user.hash || null,
     user.iterations || 120000, user.keylen || 32, user.digest || 'sha256',
     user.createdAt || null, user.createdBy || null]
  )
}

async function createUser(user) {
  await ensureSchema()
  const result = await db.sql(
    `INSERT INTO users (username, role, active, salt, hash, iterations, keylen, digest, created_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::timestamptz, now()),$10)
     ON CONFLICT (username) DO NOTHING RETURNING username`,
    [user.username, user.role, user.active !== false, user.salt, user.hash,
     user.iterations, user.keylen, user.digest, user.createdAt || null, user.createdBy || null]
  )
  return Boolean(result.rows && result.rows.length)
}

async function deleteUser(username) {
  await ensureSchema()
  await db.sql('DELETE FROM users WHERE username = $1', [username])
  await db.sql('DELETE FROM remarks WHERE username = $1', [username])
}

async function listUsers() {
  await ensureSchema()
  const j = await db.sql('SELECT * FROM users ORDER BY created_at')
  return (j.rows || []).map(rowToUser)
}

// ---------- remarks ----------
async function getRemarks() {
  await ensureSchema()
  const j = await db.sql('SELECT username, remark FROM remarks')
  const out = {}
  for (const r of (j.rows || [])) if (r.remark) out[r.username] = r.remark
  return out
}

async function setRemark(username, remark) {
  await ensureSchema()
  const text = String(remark || '').trim()
  if (!text) {
    await db.sql('DELETE FROM remarks WHERE username = $1', [username])
    return ''
  }
  await db.sql(
    `INSERT INTO remarks (username, remark, updated_at) VALUES ($1,$2,now())
     ON CONFLICT (username) DO UPDATE SET remark = EXCLUDED.remark, updated_at = now()`,
    [username, text]
  )
  return text
}

// ---------- oe overrides ----------
async function loadOverrides() {
  await ensureSchema()
  const j = await db.sql('SELECT slug, kind, payload FROM oe_overrides')
  const added = []
  const deleted = []
  for (const r of (j.rows || [])) {
    if (r.kind === 'deleted') deleted.push(r.slug)
    else if (r.payload) added.push(r.payload)
  }
  return { added, deleted }
}

async function addRecord(rec) {
  await ensureSchema()
  await db.sql(
    `INSERT INTO oe_overrides (slug, kind, payload, updated_at) VALUES ($1,'added',$2::jsonb, now())
     ON CONFLICT (slug) DO UPDATE SET kind = 'added', payload = EXCLUDED.payload, updated_at = now()`,
    [rec.s, JSON.stringify(rec)]
  )
  await addToRecords(rec)
}

async function addToRecords(rec) {
  await db.sql(
    `INSERT INTO oe_records (slug, oe, name, position, models, brand, tr, source)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,'kv')
     ON CONFLICT (slug) DO UPDATE SET
       oe = EXCLUDED.oe, name = EXCLUDED.name, position = EXCLUDED.position,
       models = EXCLUDED.models, brand = EXCLUDED.brand, tr = EXCLUDED.tr,
       deleted = false, updated_at = now()`,
    [rec.s, rec.oe, rec.n || '', rec.p || '', JSON.stringify(rec.m || []),
     rec.brand || null, rec.tr ? JSON.stringify(rec.tr) : null]
  )
}

async function removeRecord(slug) {
  await ensureSchema()
  await db.sql(
    `INSERT INTO oe_overrides (slug, kind, payload, updated_at) VALUES ($1,'deleted',null, now())
     ON CONFLICT (slug) DO UPDATE SET kind = 'deleted', payload = null, updated_at = now()`,
    [slug]
  )
  await db.sql('UPDATE oe_records SET deleted = true, updated_at = now() WHERE slug = $1', [slug])
}

module.exports = {
  ensureSchema, getUser, saveUser, createUser, deleteUser, listUsers,
  getRemarks, setRemark, loadOverrides, addRecord, removeRecord, addToRecords,
}
