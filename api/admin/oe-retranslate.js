'use strict'

// 后台：给已导入的新增记录补翻译（可重复调用，逐批处理避免超时）
// POST /api/admin/oe-retranslate  { limit?: 5, slug?: 'X' }
// 返回 { checked, updated, remaining }

const { isAdminRole, isStaffRole, json, readJson } = require('../_lib/auth')
const { currentUser } = require('../_lib/session')
const { invalidate } = require('../_lib/oedata')
const store = require('../_lib/store')
const { translateRecord, saveCache, untranslated } = require('../_lib/translate')

const KV_KEY = 'zjl:oe:overrides'
const LANGS = ['en','es','pt']

function hasChinese(s) {
  return /[\u4e00-\u9fa5]/.test(String(s || ''))
}

function needsWork(rec) {
  if (rec && rec.trFinal) return false
  if (!rec.tr) return true
  for (const lang of LANGS) {
    const t = rec.tr[lang]
    if (!t) return true
    if (untranslated(lang, t.n, rec.n)) return true
    if (rec.p && untranslated(lang, t.p, rec.p)) return true
    const src = rec.m || []
    if (!t.m || t.m.length !== src.length) return true
    for (let i = 0; i < t.m.length; i++) {
      if (untranslated(lang, t.m[i], src[i])) return true
    }
  }
  return false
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

module.exports = async function handler(req, res) {
  const me = await currentUser(req)
  if (!me) return json(res, 401, { error: '请先登录' })
  if (!isStaffRole(me.role)) return json(res, 403, { error: '没有管理权限' })
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'Method Not Allowed' })
  }
  if (!store.kvEnabled()) return json(res, 503, { error: '需要开通 KV' })

  const body = await readJson(req)
  const limit = Math.min(Math.max(parseInt(body.limit || '3', 10) || 3, 1), 10)
  const onlySlug = body.slug ? String(body.slug) : ''

  const db=require('../_lib/db')
  let ov
  try {
    const raw = db.enabled()?await require('../_lib/repo').loadOverrides():await kvGet(KV_KEY)
    ov = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : { added: [], deleted: [] }
  } catch (e) {
    return json(res, 500, { error: '读取数据失败' })
  }
  const added = ov.added || []
  const todo = added.filter((r) => (!onlySlug || r.s === onlySlug) && needsWork(r))
  const batch = todo.slice(0, limit)

  let updated = 0
  for (const rec of batch) {
    try {
      const before = JSON.stringify(rec.tr || {})
      rec.tr = {...rec.tr,...await translateRecord(rec, LANGS)}
      updated++
      if (needsWork(rec)) {
        rec.trTry = (rec.trTry || 0) + 1
        if (rec.trTry >= 2) rec.trFinal = true
      } else {
        rec.trTry = 0
        rec.trFinal = false
      }
    } catch (e) {
      rec.trTry = (rec.trTry || 0) + 1
      if (rec.trTry >= 2) rec.trFinal = true
    }
  }
  if (updated) {
    ov.added = added
    if(db.enabled()){
      await db.sql("UPDATE oe_overrides o SET payload=o.payload || jsonb_build_object('tr',r->'tr','trTry',r->'trTry','trFinal',r->'trFinal'),updated_at=now() FROM jsonb_array_elements($1::jsonb) r WHERE kind='added' AND o.slug=r->>'s' AND o.payload->'m'=r->'m' AND o.payload->'n'=r->'n'",[JSON.stringify(batch)])
    }else await kvSet(KV_KEY, JSON.stringify(ov))
    await saveCache()
    await invalidate()
  }

  return json(res, 200, {
    ok: true,
    checked: batch.length,
    updated,
    total: todo.length,
    remaining: todo.length - updated,
  })
}
