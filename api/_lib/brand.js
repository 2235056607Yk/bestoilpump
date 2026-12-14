'use strict'

// 品牌归类：优先用记录里已存的 brand 字段；否则从适配车型前几个字推断
// 上传新数据时会用 matchBrand 自动归入已有品牌，匹配不到则新建品牌

const CJK = /^[\u4e00-\u9fa5]+/
const LATIN = /^[A-Za-z]+/

// 从一条“适配车型”文本里取出品牌前缀
function brandPrefix(text) {
  const m = String(text || '').trim()
  if (!m) return ''
  const first = m.split(/[\s（(，,、\/]+/)[0] || ''
  const cjk = first.match(CJK)
  if (cjk) return cjk[0]
  const latin = first.match(LATIN)
  if (latin) return latin[0]
  return first
}

const ALIAS = {
  瑞虎: '奇瑞', 艾瑞泽: '奇瑞', 星途: '奇瑞', 捷途: '奇瑞',
  唐: '比亚迪', 汉: '比亚迪', 宋: '比亚迪', 秦: '比亚迪', 元: '比亚迪',
  海鸥: '比亚迪', 海豚: '比亚迪', 海豹: '比亚迪', 海狮: '比亚迪',
  驱逐舰: '比亚迪', 护卫舰: '比亚迪', 三菱扶桑: '三菱',
}

// 品牌归并：把“车型/合资前缀”收敛到品牌本身
// 例如 长安福特锐界 / 福特蒙迪欧 / 福特领界 / 长安福特翼虎 / 福特嘉年华 -> 福特
// 顺序有意义：先匹配到的先归并，长前缀放前面避免被短词抢占
const BRAND_GROUPS = [
  { brand: '福特', keys: ['长安福特', '江铃福特', '福特'] },
  { brand: '东风', keys: ['东风风行', '东风风神', '东风'] },
  { brand: '奇瑞', keys: ['奇瑞新能源', '奇瑞'] },
  { brand: '马自达', keys: ['一汽马自达', '长安马自达', '马自达'] },
  { brand: '江铃', keys: ['江铃域虎', '江铃凯锐', '江铃'] },
  { brand: '道奇', keys: ['dodge', '道奇'] },
  { brand: '欧宝', keys: ['欧宝', '通用'] },
  { brand: '三菱', keys: ['三菱'] },
]

function groupBrand(name) {
  const s = String(name || '').trim()
  if (!s) return ''
  const low = s.toLowerCase()
  for (const g of BRAND_GROUPS) {
    for (const k of g.keys) {
      if (low.includes(k.toLowerCase())) return g.brand
    }
  }
  return ''
}

function normalizeBrand(name) {
  const b = String(name || '').trim()
  if (!b) return ''
  if (ALIAS[b]) return ALIAS[b]
  const grouped = groupBrand(b)
  if (grouped) return grouped
  return b
}

// 运行时：一条记录属于哪个品牌（已存储的 brand 也会做一次归并）
function brandOf(rec) {
  if (rec && rec.brand) return normalizeBrand(rec.brand) || '未标注品牌'
  const first = (rec && rec.m && rec.m[0]) ? String(rec.m[0]) : ''
  if (!first) return '未标注品牌'
  return normalizeBrand(brandPrefix(first)) || '未标注品牌'
}

// 把候选前缀匹配到已有品牌：优先最长前缀匹配，其次包含关系
function matchBrand(candidate, existingBrands) {
  const c = String(candidate || '').trim()
  if (!c) return ''
  const list = Array.from(existingBrands || []).filter(Boolean)
  // 1) 完全相等
  if (list.includes(c)) return c
  // 2) 候选以已有品牌开头（长品牌优先）：长安福特锐界 -> 长安福特
  const sorted = list.slice().sort((a, b) => b.length - a.length)
  for (const b of sorted) {
    if (c.startsWith(b) && b.length >= 2) return b
  }
  // 3) 已有品牌以候选开头（候选更短）：福特 -> 福特蒙迪欧
  for (const b of sorted) {
    if (b.startsWith(c) && c.length >= 2) return b
  }
  // 4) 共享前两个字（同品牌不同写法）
  if (c.length >= 2) {
    const head = c.slice(0, 2)
    for (const b of sorted) {
      if (b.slice(0, 2) === head) return b
    }
  }
  return ''
}

// 给一批新记录分配品牌，返回 { records, matched, created }
function assignBrands(records, existingBrands) {
  const known = new Set(existingBrands || [])
  let matched = 0
  const created = []
  for (const rec of records || []) {
    const first = (rec.m && rec.m[0]) ? String(rec.m[0]) : ''
    const cand = normalizeBrand(brandPrefix(first))
    if (!cand) {
      rec.brand = '未标注品牌'
      continue
    }
    const hit = matchBrand(cand, known)
    if (hit) {
      rec.brand = hit
      matched++
    } else {
      // 新品牌：用候选前缀（>=2 字）新建分类
      const brand = cand.length >= 2 ? cand : '未标注品牌'
      rec.brand = brand
      known.add(brand)
      created.push(brand)
    }
  }
  return { records, matched, created: Array.from(new Set(created)) }
}

module.exports = { brandOf, brandPrefix, matchBrand, assignBrands, normalizeBrand }
