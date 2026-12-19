'use strict'

// Short-lived guard for bursts on one running instance. Don't retain client IPs in logs.
const crypto = require('crypto')
const buckets = new Map()
const secret = crypto.randomBytes(32)
function allow(req, res, action, limit) {
  const headers = req.headers || {}
  if (headers['sec-fetch-site'] === 'cross-site') return false
  const ip = headers['x-vercel-forwarded-for'] || headers['x-real-ip'] || (req.socket && req.socket.remoteAddress)
  if (!ip) return true
  const key = crypto.createHmac('sha256', secret).update(action + ':' + ip).digest('hex')
  const now = Date.now()
  let bucket = buckets.get(key)
  if (!bucket || now >= bucket.until) {
    if (buckets.size >= 4096) buckets.delete(buckets.keys().next().value)
    bucket = { count: 0, until: now + 60000 }
    buckets.set(key, bucket)
  }
  if (++bucket.count <= limit) return true
  res?.setHeader('Retry-After', String(Math.ceil((bucket.until - now) / 1000)))
  return false
}
module.exports = { allow }
