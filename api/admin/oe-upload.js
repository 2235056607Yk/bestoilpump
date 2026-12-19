'use strict'

const {isStaffRole,json,readJson}=require('../_lib/auth')
const {currentUser}=require('../_lib/session')
const repo=require('../_lib/repo')
const db=require('../_lib/db')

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
  if(!db.enabled())return json(res,503,{error:'产品数据库未连接'})
  if(!/^application\/json\b/i.test(req.headers['content-type']||'') || req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'请从后台上传'})
  if(+req.headers['content-length']>4250000)return json(res,413,{error:'文件过大'})
  try{
    const [code,result]=await require('../_lib/model-import').upload(await readJson(req))
    return json(res,code,result)
  }catch{
    return json(res,503,{error:'未能确认写入结果，请刷新核对后重试'})
  }
}
