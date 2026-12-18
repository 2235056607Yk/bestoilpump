'use strict'

// 企业新闻：标题 + 自由排版内容块（文字/图片，可设对齐与宽度）
const db = require('./db')
const { link } = require('../../languages')

async function ensureTable() {
  await db.sql(`CREATE TABLE IF NOT EXISTS news (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    image TEXT,
    image_type TEXT,
    published BOOLEAN NOT NULL DEFAULT true,
    author TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql('ALTER TABLE news ADD COLUMN IF NOT EXISTS blocks JSONB')
  await db.sql('ALTER TABLE news ADD COLUMN IF NOT EXISTS cover TEXT')
  await db.sql('ALTER TABLE news ADD COLUMN IF NOT EXISTS cover_type TEXT')
}


// 解析图片输入：支持 data:image/...;base64,xxx 或裸 base64
function parseImage(raw) {
  const s = String(raw || '').trim()
  const m = s.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([\s\S]+)$/)
  if (m) return { base64: m[2].replace(/\s+/g, ''), type: m[1] }
  // 裸 base64：简单校验后按 jpeg 处理
  if (/^[A-Za-z0-9+/=\s]{200,}$/.test(s)) {
    return { base64: s.replace(/\s+/g, ''), type: 'image/jpeg' }
  }
  return null
}

const ALIGNS = new Set(['left', 'center', 'right'])
const FLOATS = new Set(['none', 'left', 'right'])

function clampWidth(v, def) {
  const n = Number(v)
  if (!Number.isFinite(n)) return def
  return Math.max(10, Math.min(100, Math.round(n)))
}

function normalizeBlocks(input) {
  const arr = Array.isArray(input) ? input : []
  const out = []
  for (const b of arr.slice(0, 60)) {
    if (!b || typeof b !== 'object') continue
    const align = ALIGNS.has(String(b.align)) ? String(b.align) : 'left'
    const width = clampWidth(b.width, 100)
    const float = FLOATS.has(String(b.float)) ? String(b.float) : 'none'
    if (b.type === 'text') {
      const text = String(b.text || '').trim().slice(0, 5000)
      if (!text) continue
      out.push({ type: 'text', text, align, width })
    } else if (b.type === 'imagetext') {
      // 图文同行：图片浮动在一侧，文字在同块内绕排
      const parsed = parseImage(b.image)
      if (!parsed && !b.imageId) continue
      const text = String(b.text || '').trim().slice(0, 5000)
      out.push({
        type: 'imagetext',
        side: b.side === 'right' ? 'right' : 'left',
        width: Math.max(15, Math.min(70, clampWidth(b.width, 35))),
        image: parsed ? parsed.base64 : null,
        imageType: parsed ? parsed.type : null,
        imageId: b.imageId ? Number(b.imageId) : null,
        caption: String(b.caption || '').slice(0, 200),
        text,
      })
    } else if (b.type === 'image') {
      const parsed2 = parseImage(b.image)
      let img = null
      let imgType = null
      if (parsed2) { imgType = parsed2.type; img = parsed2.base64 }
      else if (b.imageId) { /* 复用已存图片 */ }
      if (!img && !b.imageId) continue
      out.push({
        type: 'image', align, width, float,
        image: img, imageType: imgType,
        imageId: b.imageId ? Number(b.imageId) : null,
        caption: String(b.caption || '').slice(0, 200),
      })
    }
  }
  return out
}

function blocksToText(blocks) {
  const parts = []
  for (const b of blocks) {
    if (b.type === 'text') parts.push(b.text)
    else if (b.type === 'imagetext') { parts.push(b.text || ''); if (b.caption) parts.push(b.caption) }
    else if (b.caption) parts.push(b.caption)
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

function firstImage(blocks) {
  for (const b of blocks) {
    if ((b.type === 'image' || b.type === 'imagetext') && b.image) {
      return { image: b.image, imageType: b.imageType }
    }
  }
  return { image: null, imageType: null }
}

async function addNews(row) {
  await ensureTable()
  const title = String(row.title || '').trim().slice(0, 200)
  if (!title) throw new Error('标题不能为空')

  let blocks = normalizeBlocks(row.blocks)
  // 兼容旧接口：只给 body / image
  if (!blocks.length) {
    const text = String(row.body || '').trim()
    if (text) blocks.push({ type: 'text', text: text.slice(0, 5000), align: 'left', width: 100 })
    const parsed3 = parseImage(row.image)
    if (parsed3) blocks.push({ type: 'image', image: parsed3.base64, imageType: parsed3.type, align: 'center', width: 100, float: 'none', caption: '' })
  }
  if (!blocks.length) throw new Error('正文不能为空')

  const text = blocksToText(blocks)
  const cover = firstImage(blocks)
  if (cover.image && Buffer.byteLength(cover.image, 'base64') > 2 * 1024 * 1024) {
    throw new Error('配图过大（单张上限 2MB）')
  }

  const j = await db.sql(
    `INSERT INTO news (title, body, image, image_type, blocks, author)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING id`,
    [title, text || title, cover.image, cover.imageType, JSON.stringify(blocks), String(row.author || '').slice(0, 60)]
  )
  return j.rows[0]
}

async function listNews(limit) {
  await ensureTable()
  const j = await db.sql(
    `SELECT id, title, body, image_type, blocks, created_at, updated_at, author
       FROM news WHERE published = true ORDER BY created_at DESC, id DESC LIMIT $1`,
    [limit || 50]
  )
  return j.rows || []
}

async function getNews(id) {
  await ensureTable()
  const j = await db.sql('SELECT id, title, body, image, image_type, blocks, created_at, author FROM news WHERE id = $1 AND published = true', [Number(id) || 0])
  return (j.rows && j.rows[0]) || null
}

async function latestNews() {
  await ensureTable()
  const j = await db.sql('SELECT id, title, body, image_type, created_at FROM news WHERE published = true ORDER BY created_at DESC, id DESC LIMIT 1')
  return (j.rows && j.rows[0]) || null
}

async function deleteNews(id) {
  await ensureTable()
  const j = await db.sql('DELETE FROM news WHERE id = $1 RETURNING id', [Number(id) || 0])
  return (j.rows && j.rows[0]) || null
}

// 取新闻里第 n 张图（用于 /news/img-<id>-<n>.jpg）
async function getImage(id, index) {
  const row = await getNews(id)
  if (!row) return null
  const blocks = Array.isArray(row.blocks) ? row.blocks : []
  const imgs = blocks.filter((b) => (b.type === 'image' || b.type === 'imagetext') && b.image)
  if (!imgs.length) {
    if (row.image) return { image: row.image, imageType: row.image_type }
    return null
  }
  const idx = Math.max(0, Math.min(imgs.length - 1, Number(index) || 0))
  const b = imgs[idx]
  return { image: b.image, imageType: b.imageType || 'image/jpeg' }
}

async function getNewsWithIndexedImages(id) {
  const row = await getNews(id)
  if (!row) return null
  const blocks = Array.isArray(row.blocks) ? row.blocks : []
  const v = Math.floor(new Date(row.updated_at || Date.now()).getTime() / 1000)
  let n = 0
  const rendered = blocks.map((b) => {
    if ((b.type === 'image' || b.type === 'imagetext') && b.image) {
      const idx = n++
      return { ...b, src: `/news/img-${row.id}-${idx}.jpg?v=${v}` }
    }
    return b
  })
  return { ...row, blocks: rendered }
}

function plainText(html, n) {
  const t = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

// The generic catalog breadcrumb splits titles on spaces and points at /parts/.
// Article pages need the complete localized headline and the news index.
function articleSchema(row, base, lang) {
  const index = base + link('/news', lang)
  const url = index + '/' + row.id
  return JSON.stringify([
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'BYWOP', item: base + link('/', lang) },
      { '@type': 'ListItem', position: 2, name: lang === 'zh' ? '企业新闻' : 'Company news', item: index },
      { '@type': 'ListItem', position: 3, name: row.title, item: url }
    ] },
    { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: row.title,
      url, datePublished: row.created_at }
  ]).replace(/</g, '\\u003c')
}

module.exports = {
  ensureTable, addNews, listNews, getNews, latestNews, deleteNews,
  getImage, getNewsWithIndexedImages, plainText, normalizeBlocks, blocksToText, articleSchema,
}
