'use strict'
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { markets, key } = require('../../languages')
const { currentUser } = require('./session')
const { isStaffRole } = require('./auth')

module.exports = async function adminPage(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'Cookie')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }
  const viewer = await currentUser(req)
  if (!viewer || !isStaffRole(viewer.role)) {
    const market = markets[key(req.query.lang || 'zh')]
    const query = new URLSearchParams({ next: '/admin?lang='+market.tag })
    if (!market.prefix) query.set('lang', market.tag)
    res.setHeader('Location', market.prefix + '/login?' + query)
    return res.status(303).end()
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  if (req.method === 'HEAD') return res.status(200).end()
  const template = readFileSync(path.join(__dirname, 'views', 'admin.html'), 'utf8')
  const russian = key(req.query.lang) === 'ru'
  res.status(200).end(russian ? require('./admin-ru').render(template) : template)
}
