'use strict'

// 翻译服务：优先用大模型 API（OpenAI 兼容），失败/未配置时用词典 + MyMemory 兜底
// 环境变量：TRANSLATE_BASE_URL / TRANSLATE_API_KEY / TRANSLATE_MODEL

const i18n = require('./i18n')

const LANG_MAP = {
  en: 'en', es: 'es', fr: 'fr', de: 'de', pt: 'pt', ru: 'ru', ja: 'ja', ko: 'ko',
  ar: 'ar', hi: 'hi', it: 'it', tr: 'tr', vi: 'vi', th: 'th', id: 'id',
}
const LANG_NAMES = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ru: 'Russian',
  ja: 'Japanese', ko: 'Korean', ar: 'Arabic', hi: 'Hindi', it: 'Italian', tr: 'Turkish',
  vi: 'Vietnamese', th: 'Thai', id: 'Indonesian',
}

const KV_CACHE_KEY = 'zjl:i18n:cache'
let memCache = null

function hasChinese(s) {
  return /[\u4e00-\u9fa5]/.test(String(s || ''))
}

// 某语言的值是否算“未翻译”：日语允许含汉字（只要不是原文照抄）
function untranslated(lang, val, src) {
  const v = String(val || '').trim()
  if (!v) return true
  if (src && v === String(src).trim()) return true
  if (lang === 'ja') return false
  return hasChinese(v)
}

// A model name or engine code already written in Latin characters is valid verbatim.
function modelPending(lang, value, source) {
  if (value && value === source && !hasChinese(value)) return false
  return untranslated(lang, value, source)
}

function baseUrl() {
  return (process.env.TRANSLATE_BASE_URL || 'https://tourmaster.ch/v1').replace(/\/+$/, '')
}
function apiKey() {
  return process.env.TRANSLATE_API_KEY || ''
}
function model() {
  return process.env.TRANSLATE_MODEL || 'gpt-5.6-terra'
}
function llmEnabled() {
  return !!apiKey()
}

async function kvGet(key) {
  if(require('./db').enabled())return require('./db').kvGet(key)
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['GET', key]),
  })
  if (!r.ok) return null
  const j = await r.json()
  return j.result
}

async function kvSet(key, value) {
  if(require('./db').enabled())return require('./db').kvSet(key,value)
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', key, value]),
  })
  if (!r.ok) throw new Error('KV set failed ' + r.status)
}

async function loadCache() {
  if (memCache) return memCache
  try {
    const raw = await kvGet(KV_CACHE_KEY)
    memCache = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {}
  } catch (e) {
    memCache = {}
  }
  return memCache
}

async function saveCache() {
  if (!memCache) return
  try {
    const keys = Object.keys(memCache)
    if (keys.length > 4000) {
      const trimmed = {}
      keys.slice(-4000).forEach((k) => { trimmed[k] = memCache[k] })
      memCache = trimmed
    }
    await kvSet(KV_CACHE_KEY, JSON.stringify(memCache))
  } catch (e) {}
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ])
}

// ---------- 大模型翻译：一次把一条记录翻成多语言 ----------
function buildPrompt(rec, langs) {
  const targetList = langs.map((l) => `"${l}" (${LANG_NAMES[l] || l})`).join(', ')
  const payload = {
    name: String(rec.n || ''),
    position: String(rec.p || ''),
    models: (rec.m || []).map(String),
  }
  const system = [
    'You are a professional automotive aftermarket parts translator.',
    'Translate the given Chinese fields into every requested language.',
    'Keep OE numbers, model names and numbers unchanged. Do not add explanations.',
    'Return ONLY valid JSON: {"<lang>":{"n":"...","p":"...","m":["..."]}}',
    'The "m" array must keep the same length and order as the input "models".',
    'Every value MUST be written in its own target language; never fall back to English for non-English targets.',
  ].join(' ')
  const user = 'Target languages: ' + targetList + '\nInput JSON: ' + JSON.stringify(payload)
  return { system, user }
}

function parseJsonLoose(text) {
  let s = String(text || '').trim()
  s = s.replace(/^```(json)?/i, '').replace(/```$/, '').trim()
  const i = s.indexOf('{')
  const j = s.lastIndexOf('}')
  if (i >= 0 && j > i) s = s.slice(i, j + 1)
  try {
    return JSON.parse(s)
  } catch (e) {
    return null
  }
}

async function llmTranslateRecord(rec, langs) {
  if (!llmEnabled()) return null
  const { system, user } = buildPrompt(rec, langs)
  try {
    const res = await withTimeout(fetch(baseUrl() + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey(),
      },
      body: JSON.stringify({
        model: model(),
        temperature: 0,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    }), 28000)
    if (!res.ok) return null
    const j = await res.json()
    const content = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content
    const parsed = parseJsonLoose(content)
    if (!parsed || typeof parsed !== 'object') return null
    const out = {}
    for (const lang of langs) {
      const t = parsed[lang]
      if (!t) continue
      const n = String(t.n || '').trim()
      const p = String(t.p || '').trim()
      const translated = Array.isArray(t.m) ? t.m.map(x => String(x || '').trim()) : []
      const m = lang === 'ru' ? (rec.m || []).map((source, i) =>
        require('./fitment').reviewedLabel(source, lang) || (hasChinese(source) ? translated[i] || '' : source)
      ) : translated
      if (!n && !p && !m.length) continue
      if (untranslated(lang, n, rec.n) || (rec.p && untranslated(lang, p, rec.p))) continue
      if (m.some((x, i) => modelPending(lang, x, (rec.m || [])[i]))) continue
      out[lang] = { n, p, m: m.length ? m : (rec.m || []) }
    }
    return Object.keys(out).length ? out : null
  } catch (e) {
    return null
  }
}

// ---------- 兜底：MyMemory ----------
async function machine(text, lang) {
  const target = LANG_MAP[lang]
  if (!target) return text
  const q = String(text || '').trim()
  if (!q) return ''
  const cache = await loadCache()
  const key = target + '|' + q
  if (cache[key]) {
    const hit = cache[key]
    if (!(hasChinese(hit) && !hasChinese(q))) return hit
    delete cache[key]
  }
  try {
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q.slice(0, 480)) +
      '&langpair=zh-CN|' + target
    const res = await withTimeout(fetch(url), 6000)
    if (!res.ok) return text
    const j = await res.json()
    let out = j && j.responseData && j.responseData.translatedText
    if (!out) return text
    out = String(out)
    if (/MYMEMORY WARNING|QUOTA|INVALID/i.test(out)) return text
    if (hasChinese(out) && !hasChinese(q)) return text
    cache[key] = out
    return out
  } catch (e) {
    return text
  }
}

async function viaEnglish(text, lang) {
  const en = await machine(text, 'en')
  if (hasChinese(en)) return ''
  return machine(en, lang)
}

// 词典优先 + 机器翻译兜底
async function trText(text, lang, kind) {
  const src = String(text || '')
  if (!src) return ''
  if (lang === 'zh') return src
  let out
  if (kind === 'name') out = i18n.translatePart(src, lang)
  else if (kind === 'pos') out = i18n.translatePos(src, lang)
  else out = i18n.translateModel(src, lang)
  if (!hasChinese(out)) return out
  const mt = await machine(src, lang)
  if (!hasChinese(mt) && mt !== src) return mt
  const piv = await viaEnglish(src, lang)
  if (piv && !hasChinese(piv) && piv !== src) return piv
  return out
}

// 对外：翻译一条记录；LLM 优先（一次补齐缺失语种），必要时才用慢速兜底
async function translateRecord(rec, langs, opts) {
  const targets = langs || Object.keys(require('../../languages').markets).filter(lang=>lang!=='zh')
  const slow = !!(opts && opts.slow)
  let out = {}
  const viaLlm = await llmTranslateRecord(rec, targets)
  if (viaLlm) out = viaLlm

  // 缺失的语种：再给模型一次机会（只请求缺失的部分）
  const enRef = out.en || null
  const sameAsEn = (l, v) => l !== 'en' && enRef && enRef.n && v && String(v).trim() === String(enRef.n).trim()
  const missing = targets.filter((l) => {
    const c = out[l]
    if (!c) return true
    if (untranslated(l, c.n, rec.n)) return true
    if (sameAsEn(l, c.n)) return true
    if (rec.p && untranslated(l, c.p, rec.p)) return true
    if (!c.m || c.m.length !== (rec.m || []).length) return true
    if (c.m.some((x, i) => modelPending(l, x, (rec.m || [])[i]))) return true
    return false
  })
  if (missing.length) {
    const retry = await llmTranslateRecord(rec, missing)
    if (retry) out = Object.assign({}, out, retry)
  }

  for (const lang of targets) {
    const cur = out[lang]
    const needName = !cur || untranslated(lang, cur.n, rec.n)
    const needPos = !cur || (rec.p && untranslated(lang, cur.p, rec.p))
    const needModels = !cur || !cur.m || cur.m.length !== (rec.m || []).length || cur.m.some((x, i) => modelPending(lang, x, (rec.m || [])[i]))
    if (!needName && !needPos && !needModels) continue
    if (!slow) {
      // 快速模式：只用词典，不调用慢速机器翻译
      const n = needName ? i18n.translatePart(rec.n, lang) : cur.n
      const p = needPos ? i18n.translatePos(rec.p, lang) : (cur ? cur.p : '')
      const m = needModels ? (rec.m || []).map((one) => i18n.translateModel(one, lang)) : cur.m
      out[lang] = { n, p, m }
      continue
    }
    const n = needName ? await trText(rec.n, lang, 'name') : cur.n
    const p = needPos ? await trText(rec.p, lang, 'pos') : (cur ? cur.p : '')
    let m = cur && cur.m ? cur.m : []
    if (needModels) {
      m = []
      for (const one of (rec.m || [])) m.push(await trText(one, lang, 'model'))
    }
    out[lang] = { n, p, m }
  }

  // 写缓存（供兜底路径复用）
  const cache = await loadCache()
  for (const lang of targets) {
    const t = out[lang]
    if (!t) continue
    const target = LANG_MAP[lang]
    if (target && t.n && !hasChinese(t.n)) cache[target + '|' + String(rec.n || '')] = t.n
    if (target && t.p && !hasChinese(t.p)) cache[target + '|' + String(rec.p || '')] = t.p
  }
  return out
}

module.exports = {
  translateRecord, modelPending, trText, saveCache, machine, LANG_MAP, KV_CACHE_KEY, untranslated,
  llmEnabled, model, baseUrl,
}
