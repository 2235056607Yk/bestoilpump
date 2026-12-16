'use strict'

// 用户与等级（管理员操作台用）
// GET  /api/admin/users               列出账号（含备注；B 级及以上可见备注）
// POST /api/admin/users               { username, level } 改等级（A1）
// POST /api/admin/users               { action:'remark', username, remark } 改备注（A1/A2）
// POST /api/admin/users               { action:'delete', username } 删除注册账号（A1/A2）

const { roleLabel, users, json, readJson } = require('../_lib/auth')
const { currentUser } = require('../_lib/session')
const store = require('../_lib/store')
const repo = require('../_lib/repo')
const db = require('../_lib/db')

const LEVELS = [
  { code: 'A1', role: 'console', label: 'A1 总控', desc: '全部权限，可改所有等级与功能' },
  { code: 'A2', role: 'owner', label: 'A2 总裁', desc: '与 A1 同权限（可调整）' },
  { code: 'B1', role: 'b1', label: 'B1 执行专员', desc: '可添加型号、删除型号、进后台' },
  { code: 'C1', role: 'viewer', label: 'C1 贵宾', desc: '只能前台搜索，无后台' },
]


// 可创建的等级：不超过自己的等级（A1 > A2 > B1 > C1）
const RANK = { console: 4, owner: 3, b1: 2, executor: 2, viewer: 1 }
function creatableLevels(role) {
  const myRank = RANK[role] || 0
  return LEVELS.filter((l) => (RANK[l.role] || 0) <= myRank)
}

const REMARK_KEY = 'zjl:user:remarks'
const A_LEVEL = ['console', 'owner']
const B_UP = ['console', 'owner', 'b1', 'executor']

function label(code) {
  const l = LEVELS.find((x) => x.code === code)
  return l ? l.label : code
}

async function kvCall(cmd) {
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
  })
  if (!r.ok) throw new Error('KV ' + r.status)
  const j = await r.json()
  return j.result
}

async function loadRemarks() {
  if (db.enabled()) {
    try {
      const m = await repo.getRemarks()
      if (m && Object.keys(m).length) return m
    } catch (e) {}
  }
  if (!store.kvEnabled()) return {}
  try {
    const raw = await kvCall(['GET', REMARK_KEY])
    if (!raw) return {}
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw
    return o && typeof o === 'object' ? o : {}
  } catch (e) {
    return {}
  }
}

async function saveRemarks(map) {
  if (db.enabled()) {
    try {
      await repo.ensureSchema()
      const existing = await repo.getRemarks()
      for (const k of Object.keys(existing)) if (!(k in map)) await repo.setRemark(k, '')
      for (const [k, v] of Object.entries(map)) await repo.setRemark(k, v)
      return
    } catch (e) {}
  }
  await kvCall(['SET', REMARK_KEY, JSON.stringify(map)])
}

module.exports = async function handler(req, res) {
  if (req.query && req.query.quotes !== undefined) return require('../_lib/quotes')(req, res)
  const me = await currentUser(req)
  if (!me) return json(res, 401, { error: '请先登录' })

  const role = me.role
  const canSee = B_UP.includes(role)
  const canRemark = A_LEVEL.includes(role)
  const isConsole = role === 'console'

  if (req.method === 'GET') {
    if (!canSee) return json(res, 403, { error: '没有查看权限（B 级及以上）' })

    const remarks = canSee ? await loadRemarks() : {}

    const builtin = users().map((u) => ({
      username: u.username,
      role: u.role,
      roleLabel: roleLabel(u.role),
      active: u.active !== false,
      source: 'builtin',
      createdAt: u.createdAt || null,
      remark: canSee ? (remarks[u.username] || '') : '',
    }))

    let storedUsers = []
    if (store.kvEnabled()) {
      try {
        const builtinNames = new Set(builtin.map((u) => u.username))
        storedUsers = (await store.listUsers())
          .filter((u) => !builtinNames.has(u.username))
          .map((u) => ({
            username: u.username,
            role: u.role,
            roleLabel: roleLabel(u.role),
            active: u.active !== false,
            source: u.createdBy ? 'admin' : 'registered',
            createdAt: u.createdAt || null,
            remark: remarks[u.username] || '',
          }))
      } catch (e) {
        return json(res, 503, { error: '用户列表暂时无法读取，请稍后重试' })
      }
    }

    return json(res, 200, {
      levels: LEVELS,
      kv: store.kvEnabled(),
      canEdit: isConsole,
      canRemark,
      canSeeRemark: canSee,
      canCreate: A_LEVEL.includes(role),
      creatableLevels: creatableLevels(role),
      me: { username: me.username, role, roleLabel: roleLabel(role) },
      users: builtin.concat(storedUsers),
    })
  }

  if (req.method === 'POST') {
    const body = await readJson(req)
    const action = String(body.action || '')


    // 创建账号（A1/A2，等级不能高于自己）
    if (action === 'create') {
      if (!canRemark) return json(res, 403, { error: '只有 A 级可以创建账号' })
      if (!store.kvEnabled()) return json(res, 503, { error: '需要开通 KV 才能创建账号' })
      const username = String(body.username || '').trim()
      const password = String(body.password || '')
      const code = String(body.level || '').trim().toUpperCase()
      if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) {
        return json(res, 400, { error: '账号需 3–32 位，仅字母、数字、下划线' })
      }
      if (password.length < 8) return json(res, 400, { error: '密码至少 8 位' })
      const target = LEVELS.find((x) => x.code === code)
      if (!target) return json(res, 400, { error: '等级不存在' })
      const allowed = creatableLevels(role).map((x) => x.code)
      if (!allowed.includes(target.code)) {
        return json(res, 403, { error: '只能创建不超过自己等级的账号（可选 ' + allowed.join('/') + '）' })
      }
      if (users().some((u) => u.username === username)) {
        return json(res, 409, { error: '该账号已存在（内置账号）' })
      }
      const exists = await store.kvGetUser(username)
      if (exists) return json(res, 409, { error: '该账号已存在' })
      const pw = store.makePassword(password)
      const now = new Date().toISOString()
      const created = await store.createUser({
        username,
        role: target.role,
        active: true,
        createdAt: now,
        createdBy: me.username,
        ...pw,
      })
      if (!created) return json(res, 409, { error: '该账号已存在' })
      return json(res, 200, { ok: true, username, level: target.code, roleLabel: target.label })
    }


    // 停用 / 启用账号（A1/A2）
    if (action === 'setActive') {
      if (!canRemark) return json(res, 403, { error: '只有 A 级可以停用账号' })
      if (!store.kvEnabled()) return json(res, 503, { error: '需要开通 KV 才能停用账号' })
      const username = String(body.username || '').trim()
      if (!username) return json(res, 400, { error: '缺少用户名' })
      if (users().some((u) => u.username === username)) {
        return json(res, 409, { error: '内置账号写在部署文件里，不能在线停用' })
      }
      const active = body.active !== false
      const u = await store.kvGetUser(username)
      if (!u) return json(res, 404, { error: '用户不存在' })
      u.active = active
      await store.kvSaveUser(u)
      return json(res, 200, { ok: true, username, active })
    }

    // 修改备注（A1/A2）
    if (action === 'remark') {
      if (!canRemark) return json(res, 403, { error: '只有 A 级可以修改备注' })
      if (!store.kvEnabled()) return json(res, 503, { error: '需要开通 KV 才能保存备注' })
      const username = String(body.username || '').trim()
      if (!username) return json(res, 400, { error: '缺少用户名' })
      if (username.length > 64) return json(res, 400, { error: '用户名过长' })
      let remark = String(body.remark == null ? '' : body.remark).trim()
      if (remark.length > 100) remark = remark.slice(0, 100)
      try {
        const map = await loadRemarks()
        if (remark) map[username] = remark
        else delete map[username]
        await saveRemarks(map)
        return json(res, 200, { ok: true, username, remark })
      } catch (e) {
        return json(res, 500, { error: '保存失败：' + e.message })
      }
    }

    // 删除注册账号（A1/A2）
    if (action === 'delete') {
      if (!canRemark) return json(res, 403, { error: '没有权限' })
      const delName = String(body.username || '').trim()
      if (!delName) return json(res, 400, { error: '缺少用户名' })
      if (users().some((u) => u.username === delName)) return json(res, 409, { error: '内置账号不能删除' })
      if (!store.kvEnabled()) return json(res, 503, { error: '需要开通 KV 才能删除注册账号' })
      try {
        await store.deleteUser(delName)
        try {
          const map = await loadRemarks()
          if (map[delName]) { delete map[delName]; await saveRemarks(map) }
        } catch (e) {}
        return json(res, 200, { ok: true, deleted: delName })
      } catch (e) {
        return json(res, 500, { error: '删除失败：' + e.message })
      }
    }

    // 修改等级（仅 A1）
    if (!isConsole) return json(res, 403, { error: '只有 A1 总控可以修改用户等级' })
    const username = String(body.username || '').trim()
    const code = String(body.level || '').trim().toUpperCase()
    const target = LEVELS.find((x) => x.code === code)
    if (!username) return json(res, 400, { error: '缺少用户名' })
    if (!target) return json(res, 400, { error: '等级不存在（可选 A1/A2/B1/C1）' })

    if (users().some((u) => u.username === username)) {
      return json(res, 409, {
        error: '内置账号（如 2235056607）的等级写在部署文件里，需在发布时更新；自助注册的账号可在线修改。',
      })
    }
    if (!store.kvEnabled()) {
      return json(res, 503, { error: '在线改等级需要开通 Vercel KV / Upstash Redis（免费额度即可）' })
    }
    const u = await store.kvGetUser(username)
    if (!u) return json(res, 404, { error: '用户不存在' })
    u.role = target.role
    await store.kvSaveUser(u)
    return json(res, 200, { ok: true, username, level: target.code, roleLabel: target.label })
  }

  res.setHeader('Allow', 'GET, POST')
  return json(res, 405, { error: 'Method Not Allowed' })
}
