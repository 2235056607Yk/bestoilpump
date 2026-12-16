'use strict'

const { translateModel, translatePart, translatePos } = require('./i18n')
const { brandOf } = require('./brand')

function codesOf(d) {
  return Array.from(new Set([d.oe, ...(Array.isArray(d.oes) ? d.oes : [])].filter(Boolean)))
}
function codeCount(data) {
  const codes = new Set()
  for (const d of data) for (const code of codesOf(d)) {
    const key = String(code).replace(/[\s\-–—_/]+/g, '').toUpperCase()
    if (key) codes.add(key)
  }
  return codes.size
}
function product(d, lang) {
  const tr = lang !== 'zh' && d.tr && d.tr[lang]
  return {
    oe: d.oe, slug: d.s, model: d.model || '', oes: codesOf(d), img: d.img || '',
    cross: false, main: '', brand: translateModel(brandOf(d), lang),
    name: tr?.n || translatePart(d.n, lang), position: tr?.p || translatePos(d.p, lang),
    models: tr?.m?.length ? tr.m : (d.m || []).map(m => translateModel(m, lang)),
  }
}
module.exports = { codesOf, codeCount, product }
