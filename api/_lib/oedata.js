'use strict'

// 统一 OE 数据源：Neon(oe_records) 为主，打包快照（data/oe.json.gz / data/oe.json）为兜底
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const db = require('./db')
const repo = require('./repo')
const store = require('./store')

const TTL = 60 * 1000
let cache = null
let cacheAt = 0

function loadSnapshot() {
  const dir = path.join(__dirname, '../../data')
  // 优先 gzip 快照（体积小）
  try {
    const gz = path.join(dir, 'oe.json.gz')
    if (fs.existsSync(gz)) {
      return JSON.parse(zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8'))
    }
  } catch (e) {}
  try {
    return require('../../data/oe.json')
  } catch (e) {
    return []
  }
}

let snapshotCache = null
function snapshot() {
  if (!snapshotCache) snapshotCache = loadSnapshot()
  return snapshotCache
}

// 覆盖数据（Neon 表优先，回退 kv 表 / Vercel KV）
async function loadOverrides() {
  if (db.enabled()) {
    try {
      const ov = await repo.loadOverrides()
      if (ov && (ov.added.length || ov.deleted.length)) return ov
    } catch (e) {}
    try {
      const raw = await db.kvGet('zjl:oe:overrides')
      if (raw) {
        const o = typeof raw === 'string' ? JSON.parse(raw) : raw
        return { added: o.added || [], deleted: o.deleted || [] }
      }
    } catch (e) {}
  }
  if (store.kvEnabled() && process.env.KV_REST_API_URL) {
    try {
      const r = await fetch(process.env.KV_REST_API_URL, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', 'zjl:oe:overrides']),
      })
      if (r.ok) {
        const j = await r.json()
        const raw = j.result
        if (raw) {
          const o = typeof raw === 'string' ? JSON.parse(raw) : raw
          return { added: o.added || [], deleted: o.deleted || [] }
        }
      }
    } catch (e) {}
  }
  return { added: [], deleted: [] }
}

function fromRow(r) {
  const o = { s: r.slug, oe: r.oe, n: r.name || '', p: r.position || '', m: r.models || [] }
  if (r.brand) o.brand = r.brand
  if (r.tr) o.tr = r.tr
  return o
}

async function fromNeon() {
  if (!db.enabled()) return null
  try {
    await repo.ensureSchema()
    const j = await db.sql(
      'SELECT slug, oe, name, position, models, brand, tr, deleted FROM oe_records ORDER BY slug'
    )
    const rows = j.rows || []
    if (!rows.length) return null
    return rows
  } catch (e) {
    return null
  }
}

async function getData(force) {
  const now = Date.now()
  if (!force && cache && now - cacheAt < TTL) return cache

  const neon = await fromNeon()
  const list = merge(neon,await loadOverrides())
  cache = list
  cacheAt = now
  return cache
}

function merge(neon,ov){
  // Neon 可能只有后台新增的少量行，且表中不含快照的图片、型号和副编码。
  // 按 slug 合并；数据库停用标记和后台覆盖记录均优先于快照。
  const merged = new Map(snapshot().map(d => [d.s, d]))
  for (const row of neon || []) {
    if (row.deleted === true || row.deleted === 't') {
      merged.delete(row.slug)
      continue
    }
    merged.set(row.slug, { ...merged.get(row.slug), ...fromRow(row) })
  }
  for (const d of ov.added || []) if (d.s) merged.set(d.s, { ...merged.get(d.s), ...d })
  for (const slug of ov.deleted || []) merged.delete(slug)
  return Array.from(merged.values())
}

function invalidate() {
  cache = null
  cacheAt = 0
}

module.exports = { merge, getData, invalidate, loadOverrides, snapshot }
