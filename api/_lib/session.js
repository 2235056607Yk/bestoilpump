'use strict'

// 会话解析：同时支持内置账号（users.json）与 KV 自助注册账号
const crypto = require('crypto')
const { getSession, COOKIE_NAME } = require('./auth')
const store = require('./store')

const SECRET = process.env.AUTH_SECRET || (() => { throw new Error('AUTH_SECRET is required') })()

function parseCookies(header) {
  const out = {}
  if (!header) return out
  String(header).split(';').forEach((part) => {
    const i = part.indexOf('=')
    if (i < 1) return
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  })
  return out
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null
  const dot = token.lastIndexOf('.')
  if (dot < 1) return null
  const body = token.slice(0, dot)
  const mac = token.slice(dot + 1)
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(body)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  const a = Buffer.from(mac)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    let s = body.replace(/-/g, '+').replace(/_/g, '/')
    while (s.length % 4) s += '='
    const data = JSON.parse(Buffer.from(s, 'base64').toString('utf8'))
    if (!data || !data.exp || Date.now() > data.exp) return null
    return data
  } catch (e) {
    return null
  }
}

async function currentUser(req) {
  // 1) 内置账号
  const s = getSession(req)
  if (s && s.user) return s.user
  // 2) KV 注册账号
  try {
    const cookies = parseCookies(req.headers ? req.headers.cookie : '')
    const payload = verifyToken(cookies[COOKIE_NAME])
    if (payload && store.kvEnabled()) {
      const u = await store.kvGetUser(payload.u)
      if (u && u.active !== false) return u
    }
  } catch (e) {
    // ignore
  }
  return null
}

module.exports = { currentUser, verifyToken, parseCookies }
