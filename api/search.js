'use strict'

// OE 站内搜索（JSON）：/api/search?q=xxx&lang=zh
// 支持：OE 码精确/前缀、配件名称、安装位置、车型模糊搜索（按当前语言）

const { getData } = require('./_lib/oedata')
const cross = require('./_lib/cross')
const { norm: normLang, translatePart, translatePos } = require('./_lib/i18n')

const LIMIT = 50
const MODEL_INDEX_TTL = 120 * 1000
const modelIndexCache = new Map() // lang -> { at, rows: [{d, hay}] }

const {codeKey:normOe,referenceInput}=require('../languages')

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[（(]/g, ' ')
    .replace(/[）)]/g, ' ')
    .replace(/[，,、;；:：.!?]/g, ' ')
    .replace(/[\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function lev(a, b) {
  if (a === b) return 0
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let prev = new Array(n + 1)
  let cur = new Array(n + 1)
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    cur[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    const tmp = prev; prev = cur; cur = tmp
  }
  return prev[n]
}


// 二元组 Dice 系数：对中文车型名很有效（比亚迪海鸥 vs 比亚迪 海豚/海鸥）
function bigrams(s) {
  const out = []
  const t = String(s || '').replace(/\s+/g, '')
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2))
  if (t.length === 1) out.push(t)
  return out
}

function diceScore(a, b) {
  const A = bigrams(a)
  const B = bigrams(b)
  if (!A.length || !B.length) return 0
  const map = new Map()
  for (const x of A) map.set(x, (map.get(x) || 0) + 1)
  let hit = 0
  for (const y of B) {
    const c = map.get(y) || 0
    if (c > 0) { hit++; map.set(y, c - 1) }
  }
  return (2 * hit) / (A.length + B.length)
}

// 模糊相似度 0~1
function similarity(q, target) {
  if (!q || !target) return 0
  if (target === q) return 1
  if (target.startsWith(q)) return 0.96
  if (target.includes(q)) return 0.9
  // 词元命中
  const qt = q.split(' ').filter(Boolean)
  const tt = new Set(target.split(' ').filter(Boolean))
  let hit = 0
  for (const t of qt) if (tt.has(t)) hit++
  const tokenScore = qt.length ? (hit / qt.length) * 0.85 : 0
  // 中文二元组相似度（解决“比亚迪海鸥”命中“比亚迪 海豚/海鸥”）
  const dice = diceScore(q, target) * 0.95
  // 长度差过大时跳过编辑距离
  let levScore = 0
  if (Math.abs(q.length - target.length) <= Math.max(4, q.length * 0.6)) {
    const dist = lev(q, target)
    levScore = (1 - dist / Math.max(q.length, target.length)) * 0.88
  }
  return Math.max(tokenScore, levScore, dice)
}

const { codesOf, product, crossReferences } = require('./_lib/catalog')
const { applications } = require('./_lib/fitment')

function buildModelIndex(data, lang) {
  const cached = modelIndexCache.get(lang)
  if (cached && Date.now() - cached.at < MODEL_INDEX_TTL && cached.data === data) return cached.rows
  const MX_LANGS = ['zh', 'en', 'es', 'pt']
  const rows = data.map((d) => {
    const models = applications(d,lang)
    const set = new Set((d.m || []).map(normText).filter(Boolean))
    for (const m of models) {
      const t = normText(m)
      if (t) set.add(t)
    }
    // 各语言的车型写法（品牌名按语言本地化），让任意语言的车型查询都能命中
    for (const l of MX_LANGS) {
      for (const m of applications(d,l)) {
        const t = normText(m)
        if (t) set.add(t)
      }
    }
    if (d.model) {
      const t = normText(d.model)
      if (t) set.add(t)
    }
    return { d, models, norm: Array.from(set) }
  })
  modelIndexCache.set(lang, { at: Date.now(), rows, data })
  return rows
}

function looksLikeOe(q) {
  return /^[a-z0-9][a-z0-9\-\/\.]{3,}$/i.test(q) && /\d/.test(q)
}

module.exports = async function handler(req, res) {
  const ai = req.method==='POST'
  let body
  if(ai){
    if(!/^application\/json\b/i.test(req.headers['content-type']||'') ||
      req.headers['sec-fetch-site']==='cross-site' ||
      (req.headers.origin && !['https://'+req.headers.host,'http://127.0.0.1:'+req.socket.localPort].includes(req.headers.origin)))return res.status(403).send('{}')
    if(+req.headers['content-length']>2048)return res.status(413).send('{}')
    body=await require('./_lib/auth').readJson(req)
    if(body?.ai!==true||typeof body.q!=='string'||body.q.length>120||!body.q.trim())return res.status(400).send('{}')
  }
  const rawQ = ai ? body.q : (req.query && req.query.q) ? String(req.query.q) : ''
  const lang = normLang(ai ? body.lang : req.query && req.query.lang)
  const q = rawQ.trim().slice(0, 120)
  const data = await getData()

  // 同一条记录只保留一次（取最优 rank / score），避免精确命中又出现在其他分类里
  let results = []
  const best = new Map()
  const push = (d, rank, score) => {
    const cur = best.get(d.s)
    if (!cur) { best.set(d.s, { d, rank, score }); return }
    if (rank < cur.rank || (rank === cur.rank && score > cur.score)) {
      cur.rank = rank
      cur.score = score
    }
  }

  const nq = normOe(q)
  const identifiers = data.filter(d => nq && (normOe(d.model) === nq || codesOf(d).some(c => normOe(c) === nq)))
  const tq = normText(q)
  const exactSlugs = new Set()
  const crossHitTitle = new Map()

  const inference = ai && !identifiers.length && await require('./_lib/ai-search').lookup(req,q,data)
  if(inference){
    for(const d of inference.matches||[])push(d,1,1)
  } else if (q) {
    
    if (identifiers.length) {
      for (const d of identifiers) {
        push(d, 0, 1)
        exactSlugs.add(d.s)
      }
    } else {
      const rows = buildModelIndex(data, lang)
      const rowBySlug = new Map(rows.map((r) => [r.d.s, r]))
      // 1) 精准匹配：任一 OE 码、型号完全一致，或某条适配车型完全一致
      for (const d of data) {
        const codes = codesOf(d)
        let exact = false
        if (nq) {
          for (const c of codes) {
            if (normOe(c) === nq) { exact = true; break }
          }
          if (!exact && d.model && normOe(d.model) === nq) exact = true
        }
        if (!exact && tq) {
          const row = rowBySlug.get(d.s)
          if (row && row.norm.includes(tq)) exact = true
        }
        if (exact) { push(d, 0, 1); exactSlugs.add(d.s); continue }
        // 型号 / OE 前缀
        let pref = false
        if (nq && nq.length >= 3) {
          for (const c of codes) {
            if (normOe(c).startsWith(nq)) { pref = true; break }
          }
          if (!pref && d.model && normOe(d.model).startsWith(nq)) pref = true
        }
        if (pref) push(d, 1, 0.99)
      }

      // 1.5) 交叉码命中：查的是替换码时，把对应的主 OE 也带出来
      if (nq.length >= 4) {
        const matches = await cross.matchesOf(referenceInput(q))
        if (matches.length) {
          const byNorm = new Map()
          for (const d of data) {
            for (const c of codesOf(d)) {
              const key = normOe(c)
              if (!byNorm.has(key)) byNorm.set(key, [])
              byNorm.get(key).push(d)
            }
          }
          for (const m of matches) {
            for (const d of byNorm.get(normOe(m.oe)) || []) {
              push(d, 0, 0.98)
              if (!crossHitTitle.has(d.s)) crossHitTitle.set(d.s, m.cross)
            }
          }
        }
      }

      // 完整车型、交叉码和编号前缀命中时不混入相似车型。
      if (exactSlugs.size || crossHitTitle.size) {
        for (const key of best.keys()) if (!exactSlugs.has(key) && !crossHitTitle.has(key)) best.delete(key)
      } else if (!/^by\d+$/i.test(nq) && !/^\d{4,}$/.test(nq)) {
        for (const row of rows) {
          let best = 0
          for (const nm of row.norm) {
            if (!nm) continue
            const s = similarity(tq, nm)
            if (s > best) best = s
            if (best >= 0.999) break
          }
          if (best >= 0.45) {
            // 车型命中排在 OE 命中之后
            push(row.d, 2, best)
          }
        }

        // 3) 配件名称 / 安装位置 兜底
        for (const d of data) {
          const nName = normText(translatePart(d.n, lang))
          const nPos = normText(translatePos(d.p, lang))
          const s1 = nName ? similarity(tq, nName) : 0
          const s2 = nPos ? similarity(tq, nPos) : 0
          const s = Math.max(s1 * 0.9, s2 * 0.75)
          if (s >= 0.62) push(d, 3, s)
        }
      }
    }
  }

  // 若查询更像 OE 码，OE 命中优先；否则严格按相似度从高到低排序
  const oeLike = looksLikeOe(q)
  results = [...best.values()]
  results.sort((a, b) => {
    // 号码完全一致的记录永远排第一
    const ae = exactSlugs.has(a.d.s) ? 0 : 1
    const be = exactSlugs.has(b.d.s) ? 0 : 1
    if (ae !== be) return ae - be
    if (oeLike) {
      // OE 码查询：精确 > 交叉码 > 前缀 > 车型 > 名称
      if (a.rank !== b.rank) return a.rank - b.rank
      if (b.score !== a.score) return b.score - a.score
    } else {
      // 车型 / 名称查询：相似度高的排前面，相似度相同再比命中类型
      if (b.score !== a.score) return b.score - a.score
      if (a.rank !== b.rank) return a.rank - b.rank
    }
    return String(a.d.oe).length - String(b.d.oe).length
  })

  const top = req.query?.suggest === '1' ? results.slice(0,6) : identifiers.length ? results : results.slice(0,LIMIT)
  const crossMap = await cross.map()

  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).send(JSON.stringify({
    ...(ai?{ai:inference?.state||"catalog"}:{}),
    q,
    lang,
    count: top.length,
    total: results.length,
    exact: top.length && exactSlugs.has(top[0].d.s) ? top[0].d.oe : '',
    results: top.map(({ d, score }) => {
      const item = product(d,lang)
      return {
      ...item,
      oe: item.oe || item.oes[0] || '',
      exact: exactSlugs.has(d.s),
      matchedCode: nq ? item.oes.find(c=>normOe(c)===nq) || '' : '',
      matched: exactSlugs.has(d.s) ? '' : (crossHitTitle.get(d.s) || ''),
      cross: crossReferences(item.oes,crossMap),
      score: Math.round(score * 100) / 100,
      url: '/oe/' + d.s + '/',
      url_en: '/en/oe/' + d.s + '/',
      }
    }),
  }))
}
