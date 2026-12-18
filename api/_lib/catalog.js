'use strict'

const { translateModel, translatePart, translatePos } = require('./i18n')
const { brandOf } = require('./brand')
const cross = require('./cross')

const { applications, displayModel, references: codesOf, checkNote, missingFit, missingOE } = require('./fitment')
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
  const models = applications(d,lang)
  const oes = codesOf(d)
  return {
    oe: d.oe, slug: d.s, model: d.model || '', oes, img: d.img || '',
    cross: false, main: '', brand: translateModel(brandOf(d),lang==='zh'?'zh':'en'),
    name: translatePart(d.n, lang) || tr?.n, position: tr?.p || translatePos(d.p, lang),
    models, displayModel: displayModel(d,lang),
    note: checkNote(d,lang) || (!models.length ? missingFit[lang] : !oes.length ? missingOE[lang] : ''),
  }
}
// Only include cross references backed by the existing OE cross table.
function crossReferences(oes,map) {
  return [...new Set(oes.flatMap(c => map.get(cross.norm(c))?.codes || []))]
}
async function catalogItems(data,lang) {
  const map = await cross.map()
  return data.map(d => {
    const item = product(d,lang)
    if (map.size) {
      item.cross = crossReferences(item.oes,map)
    }
    return item
  })
}
module.exports = { OE_PAGE_SIZE: 200, catalogItems, crossReferences, codesOf, codeCount, product }
