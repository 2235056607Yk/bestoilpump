'use strict'

// 用户存储：优先使用 Vercel KV / Upstash Redis（REST），未配置时回退到只读 users.json
// 需要的环境变量：KV_REST_API_URL、KV_REST_API_TOKEN

const crypto = require('crypto')
const db = require('./db')
const repo = require('./repo')

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || ''
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''

const ITER = 120000
const KEYLEN = 32
const DIGEST = 'sha256'

function kvEnabled() {
  return db.enabled() || Boolean(KV_URL && KV_TOKEN)
}

function useNeon() {
  return db.enabled()
}

async function kvCmd(cmd) {
  if (!KV_URL || !KV_TOKEN) throw new Error('KV 未配置')
  const r = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + KV_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
  })
  if (!r.ok) {
    throw new Error('KV ' + r.status + ' ' + (await r.text()).slice(0, 200))
  }
  const j = await r.json()
  return j.result
}

function userKey(username) {
  return 'zjl:user:' + String(username).trim()
}

async function kvGetUser(username) {
  if (db.enabled()) {
    try {
      const u = await repo.getUser(username)
      if (u) return u
    } catch (e) {}
  }
  if (!kvEnabled()) return null
  if (useNeon()) {
    try {
      const raw = await db.kvGet(userKey(username))
      if (raw) {
        try { return typeof raw === 'string' ? JSON.parse(raw) : raw } catch (e) {}
      }
    } catch (e) {}
    // Neon 未命中 -> 回退读 KV（迁移过渡期）
    if (KV_URL && KV_TOKEN) {
      try {
        const raw = await kvCmd(['GET', userKey(username)])
        if (!raw) return null
        try { return typeof raw === 'string' ? JSON.parse(raw) : raw } catch (e) { return null }
      } catch (e) { return null }
    }
    return null
  }
  const raw = await kvCmd(['GET', userKey(username)])
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch (e) {
    return null
  }
}

async function kvSaveUser(user) {
  if (!kvEnabled()) throw new Error('KV 未配置')
  if (useNeon()) {
    // Administrative updates must not restore an old password on a concurrent change.
    await repo.ensureSchema()
    const write = await db.sql(
      'UPDATE users SET role=$2,active=$3,updated_at=now() WHERE username=$1 AND hash=$4 RETURNING username',
      [user.username, user.role, user.active !== false, user.hash])
    if (!write.rows.length) {
      if (!await db.kvGet(userKey(user.username))) throw new Error('用户信息已变化，请刷新后重试')
      const migrated = await repo.createUser(user)
      if (!migrated) throw new Error('用户信息已变化，请刷新后重试')
    }
    return
  }
  await kvCmd(['SET', userKey(user.username), JSON.stringify(user)])
}

async function createUser(user) {
  if (!kvEnabled()) throw new Error('用户存储未配置')
  if (useNeon()) return repo.createUser(user)
  const result = await kvCmd(['SET', userKey(user.username), JSON.stringify(user), 'NX'])
  return result === 'OK'
}

async function listUsers() {
  const byName = new Map()
  function add(user) {
    if (user && typeof user.username === 'string' && !byName.has(user.username)) {
      byName.set(user.username, user)
    }
  }
  if (useNeon()) {
    for (const user of await repo.listUsers()) add(user)
    const keys = await db.kvKeys('zjl:user:')
    for (const key of keys) {
      const raw = await db.kvGet(key)
      if (raw) {
        try { add(typeof raw === 'string' ? JSON.parse(raw) : raw) } catch (e) {}
      }
    }
  }
  if (KV_URL && KV_TOKEN) {
    const keys = await kvCmd(['KEYS', 'zjl:user:*'])
    for (const key of (Array.isArray(keys) ? keys : [])) {
      const raw = await kvCmd(['GET', key])
      if (raw) {
        try { add(typeof raw === 'string' ? JSON.parse(raw) : raw) } catch (e) {}
      }
    }
  }
  return Array.from(byName.values())
}

async function deleteUser(username) {
  if (useNeon()) {
    await repo.deleteUser(username)
    await db.kvDel(userKey(username))
  }
  if (KV_URL && KV_TOKEN) await kvCmd(['DEL', userKey(username)])
}

async function kvUserCount() {
  if (!kvEnabled()) return 0
  try {
    if (useNeon()) return (await db.kvKeys('zjl:user:')).length
    const keys = await kvCmd(['KEYS', 'zjl:user:*'])
    return Array.isArray(keys) ? keys.length : 0
  } catch (e) {
    return 0
  }
}

function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.pbkdf2Sync(String(password), Buffer.from(salt, 'hex'), ITER, KEYLEN, DIGEST).toString('hex')
  return { salt, hash, iterations: ITER, keylen: KEYLEN, digest: DIGEST }
}

function verify(user, password) {
  if (!user || !user.salt || !user.hash) return false
  const derived = crypto.pbkdf2Sync(
    String(password),
    Buffer.from(user.salt, 'hex'),
    user.iterations || ITER,
    user.keylen || KEYLEN,
    user.digest || DIGEST
  )
  const expected = Buffer.from(user.hash, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

module.exports = {
  kvCmd,
  useNeon,
  kvEnabled,
  kvGetUser,
  kvSaveUser,
  createUser,
  listUsers,
  deleteUser,
  kvUserCount,
  makePassword,
  verify,
}
