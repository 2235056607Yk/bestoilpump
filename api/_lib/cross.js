'use strict'

// 交叉码（可替换 OE）数据源：Neon 表 oe_cross
// 主 OE -> 替换码列表；替换码 -> 主 OE 列表（用于搜索命中同组）
const db = require('./db')

const TTL = 5 * 60 * 1000
let byMain = null
let byCross = null
let at = 0

const norm = (v) => String(v || '').replace(/[\s\-–—_]/g, '').toUpperCase()

async function load() {
  const now = Date.now()
  if (byMain && now - at < TTL) return
  byMain = new Map()
  byCross = new Map()
  at = now
  if (!db.enabled()) return
  try {
    const j = await db.sql('SELECT oe, cross_oe, norm_oe, norm_cross FROM oe_cross ORDER BY oe, cross_oe')
    for (const r of j.rows || []) {
      if (!byMain.has(r.norm_oe)) byMain.set(r.norm_oe, { oe: r.oe, codes: [], seen: new Set() })
      const bucket = byMain.get(r.norm_oe)
      // 同一归一化编码只保留一次（避免带横线/不带横线的主 OE 互相串入重复交叉码）
      if (!bucket.seen.has(r.norm_cross)) {
        bucket.seen.add(r.norm_cross)
        bucket.codes.push(r.cross_oe)
      }
      if (!byCross.has(r.norm_cross)) byCross.set(r.norm_cross, [])
      byCross.get(r.norm_cross).push({ oe: r.oe, cross: r.cross_oe })
    }
  } catch (e) {
    byMain = new Map()
    byCross = new Map()
  }
}

// 某个 OE 的交叉码
async function crossOf(oe) {
  await load()
  const g = byMain.get(norm(oe))
  return g ? g.codes.slice() : []
}

// 某个交叉码命中的主 OE 列表（带该交叉码的原始写法）
async function matchesOf(code) {
  await load()
  return (byCross.get(norm(code)) || []).slice()
}

// 某个交叉码对应的主 OE（仅编号）
async function mainsOf(code) {
  return (await matchesOf(code)).map((x) => x.oe)
}

// OE -> 交叉码 映射（归一化键）
async function map() {
  await load()
  return byMain
}

module.exports = { crossOf, mainsOf, matchesOf, map, norm }
