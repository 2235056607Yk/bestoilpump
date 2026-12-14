'use strict'

const { clearCookie, json } = require('./_lib/auth')

module.exports = function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'Method Not Allowed' })
  }
  clearCookie(res)
  return json(res, 200, { ok: true })
}
