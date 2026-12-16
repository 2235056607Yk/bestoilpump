// 动态 sitemap：索引文件 + 分片，带真实 lastmod
// 路由（由 vercel.json rewrite）：
//   /sitemap.xml            -> 索引文件（指向下面各分片）
//   /sitemap-pages.xml      -> 首页/总览/品牌入口等核心页
//   /sitemap-brands.xml     -> 品牌分类页
//   /sitemap-oe-1.xml ...   -> OE 详情分片（每片 2000 URL）
const crypto = require('crypto')
const { getData } = require('./_lib/oedata')
const { brandOf } = require('./_lib/brand')
const db = require('./_lib/db')

const BASE = 'https://www.bestoilpump.com'
const CHUNK = 2000

function slugOf(key) {
  return 'b' + crypto.createHash('md5').update(key).digest('hex').slice(0, 10)
}

// 用数据库的真实更新时间做 lastmod；失败退回数据快照日期
async function lastmodMap(slugs) {
  const map = new Map()
  try {
    if (!db.enabled || !db.enabled()) return map
    const rows = await db.sql(
      `SELECT slug, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ts
         FROM oe_records WHERE deleted = false AND slug = ANY($1)`,
      [slugs]
    )
    for (const r of rows.rows || []) if (r.ts) map.set(r.slug, r.ts)
  } catch (e) {
    /* 忽略，退回默认值 */
  }
  return map
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function urlEntry(loc, lastmod, changefreq, priority, alts) {
  // 只有可信的内容更新时间才输出 lastmod；不伪造“今天”的更新时间。
  const lm = lastmod ? `<lastmod>${lastmod}</lastmod>` : ''
  return `<url><loc>${xmlEscape(loc)}</loc>${lm}` +
    `<changefreq>${changefreq}</changefreq><priority>${priority}</priority>${alts || ''}</url>`
}

module.exports = async function handler(req, res) {
  const part = String((req.query && req.query.part) || 'index')
  const n = Math.max(1, parseInt((req.query && req.query.n) || '1', 10) || 1)

  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800')

  // 1) 索引文件
  if (part === 'index') {
    const data = await getData()
    const totalChunks = Math.max(1, Math.ceil((data.length * 2) / CHUNK))
    const items = [
      `${BASE}/sitemap-pages.xml`,
      `${BASE}/sitemap-brands.xml`,
    ]
    for (let i = 1; i <= totalChunks; i++) items.push(`${BASE}/sitemap-oe-${i}.xml`)
    // sitemap 索引不把生成日期伪装成内容更新时间，避免无效重抓。
    const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      items.map((u) => `<sitemap><loc>${u}</loc></sitemap>`).join('\n') +
      '\n</sitemapindex>'
    return res.status(200).send(body)
  }

  const data = await getData()
  const rows = []

  // 2) 核心页
  if (part === 'pages') {
    let dataTs = null
    try {
      if (db.enabled && db.enabled()) {
        const r = await db.sql(
          `SELECT to_char(max(updated_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ts FROM oe_records WHERE deleted = false`
        )
        dataTs = (r.rows && r.rows[0] && r.rows[0].ts) || null
      }
    } catch (e) {}
    const lm = dataTs || null
    rows.push(urlEntry(`${BASE}/`, lm, 'daily', '1.0',
      `<xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE}/"/>` +
      `<xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/"/>`))
    rows.push(urlEntry(`${BASE}/en/`, lm, 'daily', '1.0',
      `<xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE}/"/><xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/"/>`))
    for(const page of ['parts/', 'about', 'service', 'news']) rows.push(urlEntry(BASE+'/en/'+page, lm, 'weekly', '0.8'))
    rows.push(urlEntry(`${BASE}/parts/`, lm, 'weekly', '0.9'))
    rows.push(urlEntry(`${BASE}/oe/`, lm, 'daily', '0.9',
      `<xhtml:link rel="alternate" hreflang="zh-CN" href="${BASE}/oe/"/>` +
      `<xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/oe/"/>`))
    rows.push(urlEntry(`${BASE}/en/oe/`, lm, 'daily', '0.9',
      `<xhtml:link rel="alternate" hreflang="zh-CN" href="${BASE}/oe/"/>` +
      `<xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/oe/"/>`))
    rows.push(urlEntry(`${BASE}/about`, lm, 'monthly', '0.8'))
  rows.push(urlEntry(`${BASE}/service`, lm, 'monthly', '0.6'))
    rows.push(urlEntry(`${BASE}/news`, lm, 'weekly', '0.7'))
    // 新闻详情
    try {
      if (db.enabled && db.enabled()) {
        const nr = await db.sql(
          `SELECT id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ts
             FROM news WHERE published = true ORDER BY created_at DESC LIMIT 200`
        )
        for (const r of nr.rows || []) {
          rows.push(urlEntry(`${BASE}/news/${r.id}`, r.ts || lm, 'monthly', '0.6'))
        }
      }
    } catch (e) {}
  } else if (part === 'brands') {
    const brands = new Set()
    for (const d of data) brands.add(brandOf(d))
    for (const b of brands) {
      rows.push(urlEntry(BASE+"/en/parts/"+slugOf(b)+"/",null,"weekly","0.7"))
      rows.push(urlEntry(`${BASE}/parts/${slugOf(b)}/`, null, 'weekly', '0.7'))
    }
  } else if (part === 'oe') {
    // 明确构造中英 URL 对，再按 URL 切片；不能通过对象 indexOf 判定语言，
    // 否则重复对象会让英文条目误写成第二个中文 URL。
    const all = []
    for (const d of data) {
      all.push({ d, isEn: false }, { d, isEn: true })
    }
    const start = (n - 1) * CHUNK
    if (start >= all.length) return res.status(404).send('no such sitemap')
    const slice = all.slice(start, start + CHUNK)
    const slugs = Array.from(new Set(slice.map((x) => x.d.s)))
    const lm = await lastmodMap(slugs)
    for (const item of slice) {
      const d = item.d
      const zh = `${BASE}/oe/${d.s}/`
      const en = `${BASE}/en/oe/${d.s}/`
      const alts = `<xhtml:link rel="alternate" hreflang="zh-CN" href="${zh}"/>` +
                   `<xhtml:link rel="alternate" hreflang="en" href="${en}"/>`
      rows.push(urlEntry(item.isEn ? en : zh, lm.get(d.s) || null, 'monthly', '0.8', alts))
    }
  } else {
    return res.status(404).send('unknown sitemap part')
  }

  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    rows.join('\n') + '\n</urlset>'
  return res.status(200).send(body)
}
