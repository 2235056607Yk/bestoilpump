'use strict'

// OE 数据管理（管理员操作台用）
// GET  /api/admin/oe?q=&page=     查询/分页
// POST /api/admin/oe              新增一条 {oe_code, part_name, position, fitment}
// DELETE /api/admin/oe?slug=xxx   删除一条

const { getData: getAllOe } = require('../_lib/oedata')
let data = []
const { isAdminRole, isStaffRole, json, readJson } = require('../_lib/auth')
const { currentUser } = require('../_lib/session')
const store = require('../_lib/store')
const { invalidate } = require('../_lib/oedata')
const repo = require('../_lib/repo')
const indexqueue = require('../_lib/indexqueue')
const db = require('../_lib/db')

const KV_KEY = 'zjl:oe:overrides'
const PER = 50

const ROLE_CAN = {
  console: true,   // A1 总控
  owner: true,     // A2 总裁
  b1: true,        // B1 执行专员（可加、可删）
  executor: true,  // B2 研发专员（同 B1 数据权限）
  viewer: false,   // C1
}

function canManage(role) {
  return Boolean(ROLE_CAN[role])
}

async function loadOverrides() {
  if (!store.kvEnabled()) return { added: [], deleted: [] }
  try {
    const raw = await (async () => {
      const r = await fetch(process.env.KV_REST_API_URL, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', KV_KEY]),
      })
      if (!r.ok) return null
      const j = await r.json()
      return j.result
    })()
    if (!raw) return { added: [], deleted: [] }
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { added: o.added || [], deleted: o.deleted || [] }
  } catch (e) {
    return { added: [], deleted: [] }
  }
}

async function saveOverrides(obj) {
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', KV_KEY, JSON.stringify(obj)]),
  })
  if (!r.ok) throw new Error('KV 写入失败')
  return true
}

function slugify(oe) {
  return String(oe || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'X'
}

module.exports = async function handler(req, res) {
  if(req.query?.daily==='google')return require('../_lib/daily-report')(req,res)
  const sessionUser = await currentUser(req)
  if (!sessionUser) return json(res, 401, { error: '请先登录' })
  if (!isStaffRole(sessionUser.role)) return json(res, 403, { error: '没有管理权限' })


  if(req.query?.usage==='deepseek'){
    res.setHeader('Cache-Control','private, no-store')
    if(sessionUser.role!=='console')return json(res,403,{error:'仅限 A1'})
    if(req.method!=='GET')return json(res,405,{error:'GET only'})
    try{
      const report=await require('../_lib/ai-usage').report(req.query.month)
      return report?json(res,200,report):json(res,400,{error:'月份格式错误'})
    }catch{return json(res,503,{error:'用量记录暂时无法读取'})}
  }
  data = await getAllOe()
  // 索引提交队列（仅 A 级）
  if (req.query && String(req.query.queue) === '1') {
    if (!isAdminRole(sessionUser.role)) return json(res, 403, { error: '只有 A 级可以查看索引队列' })
    try {
      if (req.method === 'POST') {
        const body = await readJson(req)
        const slug = String(body.slug || '').trim()
        if (!slug) return json(res, 400, { error: '缺少 slug' })
        const row = await indexqueue.markDone(slug, body.done !== false, body.auto === true)
        return json(res, 200, { ok: true, item: row })
      }
      const kind = String(req.query.kind || 'google')
      if (kind === 'bing') {
        const gen = await indexqueue.ensureBingBatch(100)
        const batches = await indexqueue.listBingQueue(30)
        const st = await indexqueue.bingStats()
        return json(res, 200, { ok: true, kind, today: gen, batches, stats: st })
      }
      if (kind === 'google-crawled') {
        const rows = await indexqueue.listGoogleCrawlSuccess(500)
        return json(res, 200, { ok: true, kind, rows })
      }
      if (kind === 'google-inspection') {
        const rows = await indexqueue.listGoogleInspections(500)
        const stats = await indexqueue.googleInspectionStats()
        return json(res, 200, { ok: true, kind, rows, stats })
      }
      if (kind === 'bing-indexed') {
        // 使用用户 Bing 账号 API 的 GetUrlInfo.LastCrawledDate，只返回 Bing 真实抓取过的页面
        const rows = await indexqueue.listBingCrawled(500)
        const st = await indexqueue.bingCrawledStats()
        return json(res, 200, { ok: true, kind, rows, stats: st })
      }
      if (kind === 'bing-notified') {
        const rows = await indexqueue.listBingSuccess(500)
        return json(res, 200, { ok: true, kind, rows })
      }
      const gen = await indexqueue.ensureDailyBatch(200)
      const batches = await indexqueue.listQueue(30)
      const st = await indexqueue.stats()
      return json(res, 200, { ok: true, kind: 'google', today: gen, batches, stats: st })
    } catch (e) {
      return json(res, 500, { error: '队列读取失败：' + e.message })
    }
  }

  const overrides = await loadOverrides()
  const deleted = new Set(overrides.deleted || [])
  const all = data.filter((d) => !deleted.has(d.s)).concat(overrides.added || [])

  if (req.method === 'GET') {
    const q = String((req.query && req.query.q) || '').trim().toLowerCase()
    const page = Math.max(1, parseInt((req.query && req.query.page) || '1', 10) || 1)
    let list = all
    if (q) {
      const nq = q.replace(/[\s\-/]+/g, '')
      list = all.filter((d) => {
        const oe = String(d.oe || '').toLowerCase();
        const n = oe.replace(/[\s\-/]+/g, '')
        return String(d.model||"").toLowerCase().includes(q) || (d.oes||[]).some(c=>c.toLowerCase().includes(q)) || n === nq || n.indexOf(nq) === 0 || oe.indexOf(q) >= 0 ||
          String(d.n || '').toLowerCase().indexOf(q) >= 0 ||
          String(d.p || '').toLowerCase().indexOf(q) >= 0 ||
          (d.m || []).join(' ').toLowerCase().indexOf(q) >= 0
      })
    }
    const total = list.length
    const start = (page - 1) * PER
    const items = list.slice(start, start + PER).map((d) => ({
      slug: d.s, model:d.model, oe: d.oe, name: d.n, position: d.p, models: d.m || [],
    }))
    return json(res, 200, {
      total, page, per: PER, pages: Math.max(1, Math.ceil(total / PER)),
      kv: store.kvEnabled(), canEdit: canManage(sessionUser.role), items,
    })
  }

  if (req.method === 'POST' || req.method === 'DELETE') {
    if (!canManage(sessionUser.role)) return json(res, 403, { error: '没有修改数据的权限' })
    if (!store.kvEnabled()) {
      return json(res, 503, {
        error: '写操作需要先开通 Vercel KV / Upstash Redis（免费额度即可），配置 KV_REST_API_URL 与 KV_REST_API_TOKEN 后可用。',
        kv: false,
      })
    }

    if (req.method === 'POST') {
      const body = await readJson(req)
      const oe = String(body.oe_code || '').trim()
      if (!oe) return json(res, 400, { error: 'OE 码不能为空' })
      const slug = slugify(oe)
      if (all.some((d) => d.s === slug)) return json(res, 409, { error: '该 OE 码已存在' })
      let fit = String(body.fitment || '').trim()
      if (fit && fit.indexOf('适配') !== 0) fit = '适配' + fit
      const item = {
        s: slug,
        oe,
        n: String(body.part_name || '').trim() || '机油泵',
        p: String(body.position || '').trim(),
        m: fit ? [fit.replace(/^适配/, '')] : [],
      }
      const ov = await loadOverrides()
      ov.added = (ov.added || []).concat([item])
      await saveOverrides(ov)
      try { if (db.enabled()) await repo.addRecord(item) } catch (e) {}
      invalidate()
      return json(res, 200, { ok: true, item })
    }

    // DELETE
    const slug = String((req.query && req.query.slug) || '').trim()
    if (!slug) return json(res, 400, { error: '缺少 slug' })
    const ov = await loadOverrides()
    const added = (ov.added || [])
    const idx = added.findIndex((x) => x.s === slug)
    if (idx >= 0) {
      added.splice(idx, 1)
      ov.added = added
    } else {
      ov.deleted = Array.from(new Set((ov.deleted || []).concat([slug])))
    }
    await saveOverrides(ov)
    try { if (db.enabled()) await repo.removeRecord(slug) } catch (e) {}
    invalidate()
    return json(res, 200, { ok: true, slug })
  }

  res.setHeader('Allow', 'GET, POST, DELETE')
  return json(res, 405, { error: 'Method Not Allowed' })
}
