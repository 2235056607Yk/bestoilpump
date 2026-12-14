'use strict'

// 后台：拖入 xlsx 自动导入新 OE（查重后只加库中没有的）
// POST /api/admin/oe-upload  { filename, dataBase64 }
// 返回 { total, added, skipped, addedList:[{oe,name,position,models}], errors:[] }

const { isAdminRole, isStaffRole, json, readJson } = require('../_lib/auth')
const { currentUser } = require('../_lib/session')
const { getData, invalidate } = require('../_lib/oedata')
const store = require('../_lib/store')
const { readXlsx } = require('../_lib/xlsx')
const { translateRecord, saveCache } = require('../_lib/translate')
const { brandOf, assignBrands } = require('../_lib/brand')
const repo = require('../_lib/repo')
const db = require('../_lib/db')

const KV_KEY = 'zjl:oe:overrides'

function norm(s) {
  return String(s || '').replace(/[\s\-/]+/g, '').toUpperCase()
}

function slugify(oe) {
  return String(oe || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'X'
}

function cleanHeader(h) {
  return String(h || '').replace(/\s+/g, '').replace(/[*＊]/g, '').toLowerCase()
}

// 识别表头列
function mapColumns(headerRow) {
  const map = {}
  headerRow.forEach((raw, i) => {
    const h = cleanHeader(raw)
    if (!h) return
    if (!('oe' in map) && (h.includes('oe') || h.includes('配件编码') || h.includes('编码') || h === 'oe码')) map.oe = i
    else if (!('name' in map) && (h.includes('配件名称') || h.includes('名称') || h.includes('品名'))) map.name = i
    else if (!('pos' in map) && (h.includes('安装位置') || h.includes('位置'))) map.pos = i
    else if (!('fit' in map) && (h.includes('适配车型') || h.includes('车型') || h.includes('适配'))) map.fit = i
    else if (!('seq' in map) && (h.includes('序号') || h === 'no' || h === 'id')) map.seq = i
  })
  return map
}

async function kvGet(key) {
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['GET', key]),
  })
  if (!r.ok) return null
  const j = await r.json()
  return j.result
}

async function kvSet(key, value) {
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', key, value]),
  })
  if (!r.ok) throw new Error('KV 写入失败 ' + r.status)
}

async function loadOverrides() {
  if (!store.kvEnabled()) return { added: [], deleted: [] }
  try {
    const raw = await kvGet(KV_KEY)
    if (!raw) return { added: [], deleted: [] }
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { added: o.added || [], deleted: o.deleted || [] }
  } catch (e) {
    return { added: [], deleted: [] }
  }
}

module.exports = async function handler(req, res) {
  // 一次性数据迁移：POST /api/admin/oe-upload?migrate=1  header: x-migrate-token
  if (req.query && String(req.query.migrate) === '1') {
    const token = req.headers['x-migrate-token']
    if (!process.env.MIGRATE_TOKEN || token !== process.env.MIGRATE_TOKEN) {
      return json(res, 403, { error: 'forbidden' })
    }
    const db = require('../_lib/db')
    if (!db.enabled()) return json(res, 503, { error: 'DATABASE_URL 未配置' })
    try {
      await db.ensureTable()
      const KV_URL2 = process.env.KV_REST_API_URL
      const KV_TOKEN2 = process.env.KV_REST_API_TOKEN
      const cmd = async (c) => {
        const r = await fetch(KV_URL2, {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + KV_TOKEN2, 'Content-Type': 'application/json' },
          body: JSON.stringify(c),
        })
        if (!r.ok) throw new Error('KV ' + r.status)
        const j = await r.json()
        return j.result
      }
      const keys = await cmd(['KEYS', 'zjl:*'])
      const list = Array.isArray(keys) ? keys : []
      let copied = 0
      const failed = []
      for (const key of list) {
        try {
          const val = await cmd(['GET', key])
          if (val === null || val === undefined) continue
          await db.kvSet(key, typeof val === 'string' ? val : JSON.stringify(val))
          copied++
        } catch (e) {
          failed.push(key)
        }
      }
      // 额外：把 kv 里的用户/备注/覆盖数据规范化到独立表
      let usersMoved = 0
      let remarksMoved = 0
      let overridesMoved = 0
      try {
        await repo.ensureSchema()
        for (const key of list) {
          const val = await cmd(['GET', key])
          if (val === null || val === undefined) continue
          const text = typeof val === 'string' ? val : JSON.stringify(val)
          if (key === 'zjl:user:remarks') {
            let map = {}
            try { map = typeof val === 'string' ? JSON.parse(val) : val } catch (e) { map = {} }
            for (const [u, r] of Object.entries(map || {})) {
              await repo.setRemark(u, r)
              remarksMoved++
            }
          } else if (key === 'zjl:oe:overrides') {
            let ov = { added: [], deleted: [] }
            try { ov = typeof val === 'string' ? JSON.parse(val) : val } catch (e) {}
            for (const rec of (ov.added || [])) { await repo.addRecord(rec); overridesMoved++ }
            for (const slug of (ov.deleted || [])) { await repo.removeRecord(slug); overridesMoved++ }
          } else if (key.startsWith('zjl:user:')) {
            try {
              const u = JSON.parse(text)
              if (u && u.username && u.role) { await repo.saveUser(u); usersMoved++ }
            } catch (e) {}
          }
        }
      } catch (e) {}
      return json(res, 200, { ok: true, keys: list.length, copied, failed, usersMoved, remarksMoved, overridesMoved })
    } catch (e) {
      return json(res, 500, { error: e.message })
    }
  }

  const me = await currentUser(req)
  if (!me) return json(res, 401, { error: '请先登录' })
  if (!isStaffRole(me.role)) return json(res, 403, { error: '没有管理权限' })

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'Method Not Allowed' })
  }
  if (!store.kvEnabled()) {
    return json(res, 503, { error: '需要先开通 Vercel KV 才能写入新数据' })
  }

  const body = await readJson(req)
  const b64 = String(body.dataBase64 || '')
  if (!b64) return json(res, 400, { error: '没有收到文件内容' })

  let buf
  try {
    buf = Buffer.from(b64, 'base64')
  } catch (e) {
    return json(res, 400, { error: '文件解码失败' })
  }
  if (buf.length > 8 * 1024 * 1024) return json(res, 413, { error: '文件过大（上限 8MB）' })

  let rows
  try {
    rows = readXlsx(buf)
  } catch (e) {
    return json(res, 400, { error: 'xlsx 解析失败：' + e.message })
  }
  if (!rows.length) return json(res, 400, { error: '工作表是空的' })

  // 找表头行（前 5 行内含 OE 关键字）
  let headerIdx = -1, cols = null
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const m = mapColumns(rows[i])
    if ('oe' in m) { headerIdx = i; cols = m; break }
  }
  if (headerIdx < 0 || !cols || !('oe' in cols)) {
    return json(res, 400, { error: '没找到 OE 列，请确认表头包含“配件编码OE码 / OE”等字样' })
  }

  // 现有数据
  const data = await getData(true)
  const existing = new Set(data.map((d) => d.s))
  const existingNorm = new Set(data.map((d) => norm(d.oe)))

  const overrides = await loadOverrides()
  const added = overrides.added || []
  const deleted = new Set(overrides.deleted || [])

  const fresh = []
  const freshNorm = new Set()
  const errors = []
  let total = 0, skipped = 0

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] || []
    const oeRaw = String(r[cols.oe] || '').trim()
    if (!oeRaw) continue
    total++
    const normOe = norm(oeRaw)
    const slug = slugify(oeRaw)

    // 已存在（含被删除的、文件内重复的）都跳过
    if (existing.has(slug) || existingNorm.has(normOe) || freshNorm.has(normOe) || deleted.has(slug)) {
      skipped++
      continue
    }

    const name = cols.name !== undefined ? String(r[cols.name] || '').trim() : ''
    const pos = cols.pos !== undefined ? String(r[cols.pos] || '').trim() : ''
    let fit = cols.fit !== undefined ? String(r[cols.fit] || '').trim() : ''
    fit = fit.replace(/^适配\s*/, '')

    // 车型列可能用 ；/;/、 分隔多个
    const models = fit
      ? fit.split(/[；;、]+/).map((x) => x.trim()).filter(Boolean)
      : []

    if (!name && !pos && !models.length) {
      errors.push('第 ' + (i + 1) + ' 行 ' + oeRaw + ' 缺少内容，已跳过')
      continue
    }

    fresh.push({
      s: slug,
      oe: oeRaw,
      n: name || '机油泵',
      p: pos,
      m: models,
    })
    freshNorm.add(normOe)
  }

  // 同步翻译：新导入的记录 + 历史新增但未翻译的记录（各限量，避免超时）
  const LANGS = ['en', 'es', 'fr', 'de', 'pt', 'ru', 'ja', 'ko', 'it', 'tr', 'vi', 'id', 'ar', 'hi', 'th']
  let translated = 0
  const MAX_TRANSLATE = 1 // 每次导入只同步翻译 1 条（大模型单条约 15-40 秒），其余交给后台排队翻译
  try {
    for (const rec of fresh) {
      if (translated >= MAX_TRANSLATE) break
      if (!rec.tr) {
        rec.tr = await translateRecord(rec, LANGS)
        translated++
      }
    }
    await saveCache()
  } catch (e) {
    // 翻译失败不影响导入
  }
  const pending = fresh.filter((r) => !r.tr).length

  // 自动分类：按车型前几个字归入已有品牌；无匹配则新建品牌
  let brandMatched = 0
  let brandCreated = []
  if (fresh.length) {
    const existingBrands = new Set(data.map((d) => brandOf(d)))
    const res = assignBrands(fresh, existingBrands)
    brandMatched = res.matched
    brandCreated = res.created
  }

  if (fresh.length) {
    try {
      if (db.enabled()) for (const rec of fresh) await repo.addRecord(rec)
    } catch (e) {}
    const merged = { added: added.concat(fresh), deleted: Array.from(deleted) }
    await kvSet(KV_KEY, JSON.stringify(merged))
    invalidate()
  }

  return json(res, 200, {
    ok: true,
    total,
    added: fresh.length,
    translated,
    pending,
    brandMatched,
    brandCreated,
    brands: fresh.map((r) => ({ oe: r.oe, brand: r.brand || '' })).slice(0, 50),
    skipped,
    errors: errors.slice(0, 20),
    addedList: fresh.slice(0, 50).map((x) => ({ oe: x.oe, name: x.n, position: x.p, models: x.m })),
  })
}
