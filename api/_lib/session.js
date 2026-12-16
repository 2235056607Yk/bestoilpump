'use strict'

const { findUser, verifyToken, parseCookies, credentialStamp, COOKIE_NAME } = require('./auth')
const store = require('./store')

async function currentUser(req) {
  const payload = verifyToken(parseCookies(req.headers && req.headers.cookie)[COOKIE_NAME])
  if (!payload) return null
  const builtin = findUser(payload.u)
  if (builtin) return builtin.active !== false && (!payload.v || payload.v === credentialStamp(builtin)) ? builtin : null
  if (!payload.v || !store.kvEnabled()) return null
  try {
    const user = await store.kvGetUser(payload.u)
    if (user && user.active !== false && payload.v === credentialStamp(user)) return user
  } catch (_) {}
  return null
}

module.exports = { currentUser, verifyToken, parseCookies }
