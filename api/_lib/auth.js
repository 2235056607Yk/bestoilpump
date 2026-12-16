'use strict'

const crypto = require('crypto')
const STORE = require('./users.json')

// 角色体系：A1 总控 / A2 总裁 / B1 执行专员 / B2 研发专员 / C1 贵宾
const ROLE_LABEL = {
  console: 'A1总控',
  owner: 'A2总裁',
  b1: 'B1执行专员',
  executor: 'B2研发专员',
  viewer: 'C1贵宾',
}

// 允许用 "A1" / "A1总控" 这类写法指代角色
const ROLE_ALIAS = {
  a1: 'console',
  'a1总控': 'console',
  console: 'console',
  a2: 'owner',
  'a2总裁': 'owner',
  owner: 'owner',
  b1: 'b1',
  'b1执行专员': 'b1',
  b2: 'executor',
  'b2研发专员': 'executor',
  executor: 'executor',
  c1: 'viewer',
  'c1贵宾': 'viewer',
  viewer: 'viewer',
}

const COOKIE_NAME = 'zjl_session'
const SECRET = process.env.AUTH_SECRET || (() => { throw new Error('AUTH_SECRET is required') })()
const SESSION_HOURS = 12
const REMEMBER_DAYS = 30

function users() {
  return Array.isArray(STORE.users) ? STORE.users : []
}

function normalizeRole(role) {
  const key = String(role || '').trim().toLowerCase()
  return ROLE_ALIAS[key] || null
}

function roleLabel(role) {
  return ROLE_LABEL[role] || String(role || '')
}

function isAdminRole(role) {
  return role === 'console' || role === 'owner'
}

// B 级及以上：可进入管理员操作台、增删型号
function isStaffRole(role) {
  return role === 'console' || role === 'owner' || role === 'b1' || role === 'executor'
}

function findUser(username) {
  const name = String(username || '').trim()
  if (!name) return null
  return users().find((u) => u.username === name) || null
}

function verifyPassword(user, password) {
  if (!user || !user.salt || !user.hash) return false
  const derived = crypto.pbkdf2Sync(
    String(password),
    Buffer.from(user.salt, 'hex'),
    user.iterations,
    user.keylen,
    user.digest || 'sha256'
  )
  const expected = Buffer.from(user.hash, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

function publicUser(user) {
  if (!user) return null
  return {
    username: user.username,
    role: user.role,
    roleLabel: roleLabel(user.role),
    admin: isStaffRole(user.role),
  }
}

function toBase64Url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function fromBase64Url(str) {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  return Buffer.from(s, 'base64')
}

function sign(payload) {
  const body = toBase64Url(JSON.stringify(payload))
  const mac = toBase64Url(crypto.createHmac('sha256', SECRET).update(body).digest())
  return body + '.' + mac
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null
  const dot = token.lastIndexOf('.')
  if (dot < 1) return null
  const body = token.slice(0, dot)
  const mac = token.slice(dot + 1)
  const expected = toBase64Url(crypto.createHmac('sha256', SECRET).update(body).digest())
  const a = Buffer.from(mac)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  let data
  try {
    data = JSON.parse(fromBase64Url(body).toString('utf8'))
  } catch (e) {
    return null
  }
  if (!data || !data.exp || Date.now() > data.exp) return null
  return data
}

function parseCookies(header) {
  const out = {}
  if (!header) return out
  String(header)
    .split(';')
    .forEach((part) => {
      const i = part.indexOf('=')
      if (i < 1) return
      const k = part.slice(0, i).trim()
      const v = part.slice(i + 1).trim()
      if (k) { try { out[k] = decodeURIComponent(v) } catch (_) {} }
    })
  return out
}

function credentialStamp(user) {
  return crypto.createHmac('sha256', SECRET).update('session:' + user.salt + ':' + user.hash).digest('base64url')
}

function createSession(user, remember) {
  const ttl = remember ? REMEMBER_DAYS * 86400 * 1000 : SESSION_HOURS * 3600 * 1000
  return sign({ u: user.username, r: user.role, v: credentialStamp(user), exp: Date.now() + ttl })
}

function setCookie(res, value, maxAgeSeconds) {
  const parts = [
    COOKIE_NAME + '=' + value,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Secure',
  ]
  if (maxAgeSeconds) parts.push('Max-Age=' + maxAgeSeconds)
  res.setHeader('Set-Cookie', parts.join('; '))
}

function clearCookie(res) {
  res.setHeader(
    'Set-Cookie',
    COOKIE_NAME + '=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0'
  )
}

function getSession(req) {
  const cookies = parseCookies(req && req.headers ? req.headers.cookie : '')
  const payload = verifyToken(cookies[COOKIE_NAME])
  if (!payload) return null
  const user = findUser(payload.u)
  if (!user || user.active === false) return null
  return { user, payload }
}

function json(res, status, data) {
  const body = JSON.stringify(data)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body)
    } catch (e) {
      return {}
    }
  }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch (e) {
    return {}
  }
}

module.exports = {
  ROLE_LABEL,
  COOKIE_NAME,
  users,
  normalizeRole,
  roleLabel,
  isAdminRole,
  isStaffRole,
  findUser,
  verifyPassword,
  publicUser,
  createSession,
  setCookie,
  clearCookie,
  getSession,
  credentialStamp,
  parseCookies,
  verifyToken,
  json,
  readJson,
}
