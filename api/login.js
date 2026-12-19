'use strict'

const {
  findUser,
  verifyPassword,
  publicUser,
  createSession,
  setCookie,
  json,
  readJson,
} = require('./_lib/auth')
const store = require('./_lib/store')

const REMEMBER_SECONDS = 30 * 86400

function fail(res, status, code, message) {
  return json(res, status, { error: message, code: code })
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return fail(res, 405, 'method', 'Method Not Allowed')
  }

  if (!require('./_lib/account-limit').allow(req, res, 'login', 25)) {
    return fail(res, 429, 'rate', '请稍后再试')
  }
  const body = await readJson(req) || {}
  const username = String(body.username || '').trim()
  const password = String(body.password || '')
  const remember = Boolean(body.remember)

  if (!username) return fail(res, 400, 'account', '请输入账号')
  if (!password || password.length > 1024) return fail(res, 400, 'password', '请输入密码')

  // 1) 内置账号（users.json）
  let user = findUser(username)
  let ok = Boolean(user && user.active !== false && verifyPassword(user, password))

  // 2) KV 里自助注册的账号
  if (!user) {
    try {
      const kvUser = await store.kvGetUser(username)
      if (kvUser && kvUser.active !== false && store.verify(kvUser, password)) {
        user = kvUser
        ok = true
      }
    } catch (e) {
      // KV 未配置或异常时忽略，不影响内置账号登录
    }
  }

  if (!ok || !user) {
    return fail(res, 401, 'credentials', '账号或密码错误')
  }

  if (body.portal === true && !require('./_lib/auth').isStaffRole(user.role)) return fail(res,403,'forbidden','请使用管理员账号')
  setCookie(res, createSession(user, remember), remember ? REMEMBER_SECONDS : 0)
  return json(res, 200, { ok: true, user: publicUser(user) })
}
