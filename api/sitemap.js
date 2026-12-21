// 动态 sitemap：索引文件 + 分片，带真实 lastmod
// 路由（由 vercel.json rewrite）：
//   /sitemap.xml            -> 索引文件（指向下面各分片）
//   /sitemap-pages.xml      -> 首页/总览/品牌入口等核心页
//   /sitemap-brands.xml     -> 品牌分类页
//   /sitemap-oe-1.xml ...   -> OE 详情分片（每片 2000 URL）
const crypto = require('crypto')
const { getData, snapshot } = require('./_lib/oedata')
const { brandOf } = require('./_lib/brand')
const { OE_PAGE_SIZE } = require('./_lib/catalog')
const launch = require('./_lib/launch-news')('zh')
const db = require('./_lib/db')

const BASE = 'https://www.bestoilpump.com'
const CHUNK = 2000
const {markets,link}=require('../languages')
const langs=Object.keys(markets)
function localized(path,lm,freq,priority,only){
  const alternatives=langs.map(k=>'<xhtml:link rel="alternate" hreflang="'+ (markets[k].hreflang||markets[k].tag) +'" href="'+xmlEscape(BASE+link(path,k))+'"/>').join('')
  return (only?[only]:langs).map(k=>urlEntry(BASE+link(path,k),lm,freq,priority,alternatives))
}

function slugOf(key) {
  return 'b' + crypto.createHash('md5').update(key).digest('hex').slice(0, 10)
}

// The OE headings, reference links and catalog entries changed in the
// 2026-12-21 releases through 3ece7120. Only date that published snapshot.
// A new snapshot needs a reviewed date, never a build or request timestamp.
const OE_RELEASE = '2026-12-21'
const released = snapshot()
const knownRelease = crypto.createHash('sha256').update(JSON.stringify(released)).digest('hex') ===
  '8cd39ebfd67f53c465f10a274c9b2879367ff3b69d368df1f6775217b0fb1ce1'
const releasedRows = new Set(knownRelease ? released : [])
function productDate(d, updated) {
  if (!releasedRows.has(d)) return updated || null
  return updated && updated > OE_RELEASE ? updated : OE_RELEASE
}

// Records supplied by the database use their own modification time.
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
    const totalChunks = Math.max(1, Math.ceil((data.length * langs.length) / CHUNK))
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
  const catalogDate = knownRelease && data.length === released.length &&
    data.every((d, i) => d === released[i]) ? OE_RELEASE : null

  // 2) 核心页
  const english = part === 'english'
  if (!english && !['pages','brands','oe'].includes(part)) return res.status(404).send('unknown sitemap part')
  const add = (path, lm, freq, priority, lang) => rows.push(...localized(path, lm, freq, priority, english ? 'en' : lang))
  if (english || part === 'pages') {
    for(const path of ['/','/about','/service','/news','/parts/','/oe/','/batch.html','/privacy.html']){
      add(path,path==='/oe/' ? catalogDate : null,path==='/'?'daily':'weekly',path==='/'?'1.0':'0.8')
    }
    // Match the OE list's page count, including when the catalog grows or shrinks.
    for (let page = 2; page <= Math.ceil(data.length / OE_PAGE_SIZE); page++) {
      add('/oe/page'+page+'/', catalogDate, 'weekly', '0.7')
    }
    // The published launch article is served from a file, even without a database.
    add('/news/'+launch.id, launch.created_at.slice(0,10), 'monthly', '0.6')
    try {
      if (db.enabled && db.enabled()) {
        const nr = await db.sql(
          `SELECT id, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ts
             FROM news WHERE published = true ORDER BY created_at DESC LIMIT 200`
        )
        for (const r of nr.rows || []) {
          if (Number(r.id) !== launch.id) add('/news/'+r.id,r.ts||null,'monthly','0.6')
        }
      }
    } catch (e) {}
  }
  if (english || part === 'brands') {
    const brands = new Set()
    for (const d of data) brands.add(brandOf(d))
    for (const b of brands) {
      add('/parts/'+slugOf(b)+'/',catalogDate,'weekly','0.7')
    }
  }
  if (english || part === 'oe') {
    const all = []
    for (const d of data) {
      for(const lang of english ? ['en'] : langs)all.push({d,lang})
    }
    const start = english ? 0 : (n - 1) * CHUNK
    if (!english && start >= all.length) return res.status(404).send('no such sitemap')
    const slice = english ? all : all.slice(start, start + CHUNK)
    const slugs = Array.from(new Set(slice.map((x) => x.d.s)))
    const lm = await lastmodMap(slugs)
    for (const item of slice) {
      const d = item.d
      add('/oe/'+d.s+'/',productDate(d,lm.get(d.s)),'monthly','0.8',item.lang)
    }
  }

  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    rows.join('\n') + '\n</urlset>'
  return res.status(200).send(body)
}
