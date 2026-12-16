'use strict'

const crypto = require('crypto')
const db = require('./db')
const repo = require('./repo')
const store = require('./store')
const { findUser } = require('./auth')

// Keep new registrations separate even when an account name is reused.
function keyFor(user, field) {
  const id = crypto.createHash('sha256').update(JSON.stringify([user.username, user.createdAt, !!findUser(user.username)])).digest('hex')
  return 'bywop:member:' + id + ':' + field
}

async function lists(user) {
  await repo.ensureSchema()
  const keys = ['favorites', 'history'].map(field => keyFor(user, field))
  const result = await db.sql('SELECT key, value FROM kv WHERE key IN ($1,$2)', keys)
  function list(index) {
    const row = result.rows.find(r => r.key === keys[index])
    if (!row) return []
    return typeof row.value === 'string' ? JSON.parse(row.value) : row.value
  }
  return { favorites: list(0), history: list(1) }
}

// One atomic update per list. Repeating a search moves it to the front.
async function updateList(user, action, value) {
  const history = action === 'history' || action === 'clearHistory'
  const key = keyFor(user, history ? 'history' : 'favorites')
  await repo.ensureSchema()
  if (action === 'clearHistory') return db.kvDel(key)
  if (action === 'remove') {
    return db.sql('UPDATE kv SET value = value - $2::text, updated_at = now() WHERE key = $1', [key, value])
  }
  const result = await db.sql(`INSERT INTO kv (key, value) VALUES ($1, jsonb_build_array($2::text))
    ON CONFLICT (key) DO UPDATE SET
      value = jsonb_build_array($2::text) || COALESCE(
        (SELECT jsonb_agg(item ORDER BY n)
           FROM jsonb_array_elements(kv.value - $2::text) WITH ORDINALITY AS list(item, n)
           WHERE n < $3::integer), '[]'::jsonb), updated_at = now()
    WHERE $4::boolean OR jsonb_array_length(kv.value - $2::text) < $3::integer
    RETURNING key`, [key, value, history ? 30 : 200, history])
  return result.rows.length > 0
}

async function changePassword(user, currentPassword, password) {
  if (!store.verify(user, currentPassword)) return null
  const pw = store.makePassword(password)
  // Never update permissions, revive a disabled user or overwrite a concurrent change.
  const result = await db.sql(`UPDATE users SET salt=$3, hash=$4, iterations=$5, keylen=$6, digest=$7,
    updated_at=now() WHERE username=$1 AND hash=$2 AND active RETURNING username`,
    [user.username, user.hash, pw.salt, pw.hash, pw.iterations, pw.keylen, pw.digest])
  return result.rows.length ? { ...user, ...pw } : null
}

module.exports = { lists, updateList, changePassword }
