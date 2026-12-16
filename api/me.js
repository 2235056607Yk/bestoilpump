'use strict'

const { publicUser, json, findUser, readJson, setCookie, createSession } = require('./_lib/auth')
const { currentUser } = require('./_lib/session')
const db = require('./_lib/db')
const member = require('./_lib/member')

module.exports = async function handler(req, res) {
  const user = await currentUser(req)
  if(req.query?.recovery==='1')return require('./_lib/recovery').handle(req,res,user)
  if (req.method === 'GET' && (!user || !req.query || req.query.profile !== '1')) {
    return json(res, 200, { user: publicUser(user) })
  }
  const error = (status, code) => json(res, status, { error: code })
  if (!user) return error(401, 'login')
  if (!db.enabled()) return error(503, 'storage')
  try {
    if (req.method === 'GET') {
      const profile = await member.lists(user)
      profile.recoveryEmail=await require('./_lib/recovery').emailFor(user).catch(()=>null)
      profile.mailReady=require('./_lib/mail').configured()
      return json(res, 200, { user: publicUser(user), ...profile, canChangePassword: !findUser(user.username) })
    }
    if (req.method !== 'POST') return error(405, 'method')
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') ||
        req.headers['sec-fetch-site'] === 'cross-site') return error(403, 'forbidden')
    const { action, model, query, password, currentPassword } = await readJson(req) || {}
    if (action === 'password') {
      if (!require('./_lib/account-limit').allow(req, res, 'password', 10)) return error(429, 'rate')
      if (findUser(user.username)) return error(403, 'builtin')
      if (typeof password !== 'string' || password.length < 8 || password.length > 128 ||
          typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024 ||
          password === currentPassword) return error(400, 'password')
      const changed = await member.changePassword(user, currentPassword, password)
      if (!changed) return error(400, 'credentials')
      setCookie(res, createSession(changed, false), 0)
    } else {
      let value
      if (action === 'favorite' || action === 'remove') {
        if (typeof model !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,63}$/i.test(model)) return error(400, 'model')
        value = model.toUpperCase()
      } else if (action === 'history') {
        if (typeof query !== 'string' || !query.trim() || query.length > 128 || query.includes('\0')) return error(400, 'query')
        value = query.trim()
      } else if (action !== 'clearHistory') return error(400, 'action')
      if (await member.updateList(user, action, value) === false) return error(409, 'full')
    }
    return json(res, 200, { ok: true })
  } catch (_) {
    return error(503, 'storage')
  }
}
