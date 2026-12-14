'use strict'

// 全部配件（按品牌粗分类：比亚迪XXX 一律归比亚迪，福特XXX 一律归福特）
// GET /parts                     -> HTML 品牌总览
// GET /parts/:slug               -> HTML 某品牌下全部 OE（分页 200）
// GET /api/parts?json=1          -> JSON 品牌列表
// GET /api/parts?json=1&brand=X  -> JSON 某品牌下 OE 列表

const crypto = require('crypto')
const { getData } = require('./_lib/oedata')
const crossLib = require('./_lib/cross')
const faq = require('./_lib/faq')
const FOOTER = require('./_lib/footer')
const news = require('./_lib/news')
const { currentUser } = require('./_lib/session')
const { readJson, json, isStaffRole, roleLabel } = require('./_lib/auth')
const { brandOf, normalizeBrand } = require('./_lib/brand')
const { norm: normLang, translatePart, translatePos, translateModel } = require('./_lib/i18n')

const BASE = 'https://www.bestoilpump.com'
const SITE = '玉环缤元机械有限公司'
const PER = 200

// 归并前的旧品牌分类（车型/合资前缀），用于把旧链接 301 到归并后的品牌页
const LEGACY_BRANDS = [
  '长安福特锐界', '福特蒙迪欧', '福特领界', '长安福特翼虎', '福特嘉年华',
  '东风风行', '东风风神', '奇瑞新能源', '一汽马自达', '江铃域虎', '江铃凯锐',
  'Dodge', '通用',
]

function fmtNum(n) {
  return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ))
}


function slugOf(key) {
  return 'b' + crypto.createHash('md5').update(key).digest('hex').slice(0, 10)
}

// 旧分类 slug -> 归并后的品牌 slug（同 slug 表示无需跳转）
const LEGACY_SLUG_MAP = (() => {
  const map = new Map()
  for (const oldName of LEGACY_BRANDS) {
    const target = normalizeBrand(oldName)
    if (!target || target === oldName) continue
    map.set(slugOf(oldName), slugOf(target))
  }
  return map
})()

function groupAll(data) {
  const map = new Map()
  const seenBrand = new Map()
  for (const d of data) {
    const k = brandOf(d)
    if (!seenBrand.has(k)) seenBrand.set(k, new Set())
    const set = seenBrand.get(k)
    const code = String(d.oe || '').replace(/[\s\-–—_]/g, '').toUpperCase()
    // 编码 + 主件 + 位置 + 车型 完全相同的才算重复；同一码对应不同主件/车型要分别列出
    const sig = String(d.s || '') + '|' + code + '|' + String(d.main || '') + '|' + String(d.p || '') + '|' + (Array.isArray(d.m) ? d.m.join('~') : String(d.m || ''))
    if (set.has(sig)) continue
    set.add(sig)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(d)
  }
  return new Map(
    Array.from(map.entries())
      .map(([key, items]) => [key, items])
      .sort((a, b) => b[1].length - a[1].length)
  )
}

// 把交叉码也展开成可浏览条目（归到其主 OE 的品牌下）；总数按「条目数」统计
let catalogCache = null
let catalogAt = 0
let catalogSize = -1
const CATALOG_TTL = 5 * 60 * 1000

async function buildCatalog(data) {
  const now = Date.now()
  if (catalogCache && now - catalogAt < CATALOG_TTL && catalogSize === data.length) return catalogCache
  const cm = await crossLib.map()
  const list = []
  for (const d of data) {
    list.push(d)
    const g = cm.get(crossLib.norm(d.oe))
    if (!g || !g.codes.length) continue
    for (const c of g.codes) {
      // 交叉码条目：编码换成交叉码，链接指向主 OE 详情页，保留该主件的车型信息
      list.push({ s: d.s, oe: c, n: d.n, p: d.p, m: d.m, brand: d.brand, tr: d.tr, cross: true, main: d.oe })
    }
  }
  catalogCache = { list, totalCodes: list.length }
  catalogAt = now
  catalogSize = data.length
  return catalogCache
}

const CSS = `body{margin:0;background:#0b0b0c;color:#f2f2f3;font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;line-height:1.7}
a{color:#ff7183;text-decoration:none}
header{display:flex;align-items:center;gap:12px;padding:12px 20px;background:linear-gradient(180deg,#141416,#101012);border-bottom:1px solid #2a2a30;flex-wrap:wrap}
header h1{font-size:16px;margin:0}
.spacer{flex:1}
.btn{display:inline-flex;align-items:center;height:34px;padding:0 14px;border-radius:8px;border:1px solid #33333a;background:#1e1e22;color:#f2f2f3;font-size:13px}
.btn:hover{background:#2a2a30}
.wrap{max-width:1100px;margin:0 auto;padding:22px 18px 70px}
h1{font-size:22px;margin:6px 0 14px}
.lead{color:#9d9da6;font-size:14px;margin:0 0 18px}
.groups{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.g{background:#141416;border:1px solid #2a2a30;border-radius:10px;padding:12px 14px}
.g a{font-size:15px;color:#f2f2f3}
.g .n{color:#9d9da6;font-size:12px;margin-left:6px}
table{width:100%;border-collapse:collapse;font-size:14px;background:#141416;border:1px solid #2a2a30;border-radius:10px;overflow:hidden}
th,td{padding:9px 11px;border-bottom:1px solid #2a2a30;text-align:left;vertical-align:top}
th{background:#101012;color:#b9b9c2}
td.fit{color:#f2f2f3}
.xtag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:5px;background:#16321f;border:1px solid #2c6b3f;color:#9be8b3;font-size:11px;vertical-align:middle}
.mmain{font-size:11.5px;color:#9d9da6;margin-top:2px}
.pager{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.pager a,.pager span{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:8px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:13px}
.pager span.cur{background:#e11d48;border-color:#e11d48;color:#fff}
.tbl{overflow-x:auto;-webkit-overflow-scrolling:touch}
@media (max-width:700px){header{padding:9px 12px;gap:8px}.btn{height:30px;padding:0 10px;font-size:12.5px}header h1{font-size:14px}.wrap{padding:16px 12px 60px}h1{font-size:19px}.lead{font-size:13px}.tbl table{min-width:520px}
  td{vertical-align:top}
  .wrap{padding-left:12px;padding-right:12px}
.tbl table{min-width:0 !important;width:100%}
.tbl thead{display:none}
.tbl tbody,.tbl tr{display:block}
.tbl tr{border-bottom:1px solid #2a2a30;padding:9px 2px}
.tbl td{display:block;border:0;padding:2px 8px;font-size:13px}
.tbl td:nth-child(1){font-size:14px;font-weight:600;padding-bottom:4px}
.tbl td:nth-child(2),.tbl td:nth-child(3){display:inline-block;width:auto;color:#b9b9c2}
.tbl td:nth-child(2)::after{content:" · ";color:#8b8b94}
.tbl td:nth-child(4){color:#b9b9c2;font-size:12.5px;line-height:1.55;padding-top:5px;max-height:none;overflow:visible}
th,td{padding:7px 8px;font-size:12.5px;word-break:break-word}.groups{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.g{padding:10px 12px}.contact-card{max-width:200px}}
.site-footer{border-top:1px solid #2a2a30;margin-top:36px;padding:20px 0 30px;text-align:center;color:#9d9da6;font-size:12.5px;line-height:1.9}
.site-footer strong{color:#d5d5dd;font-size:13.5px;display:block;margin-bottom:4px}
.site-footer a{color:#ff7183;text-decoration:none}
.site-name{font-size:16px;font-weight:700;color:#f2f2f3;white-space:nowrap}
.who{color:#b9b9c2;font-size:13px;margin-right:8px;white-space:nowrap}
.qops{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}
.qops .delBtn{background:#5a2230;border:1px solid #7a2b3d;color:#ffd5dd;height:28px;padding:0 12px;border-radius:8px;font-size:12.5px;cursor:pointer}
.qops .editBox{display:inline-block}
.qops summary{cursor:pointer;color:#ff7183;font-size:12.5px;padding:4px 0}
.qops textarea{width:100%;min-width:260px;margin-top:6px;padding:8px 10px;border-radius:8px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:13px;font-family:inherit}
.qops button[type=submit]{margin-top:6px;height:28px;padding:0 12px;border-radius:8px;border:0;background:#e11d48;color:#fff;font-size:12.5px;cursor:pointer}
.nblocks{margin-top:14px;max-width:860px}
.nblocks::after{content:'';display:block;clear:both}
.nb{margin:0 0 14px}
.nb-text{color:#d5d5dd;font-size:15px;line-height:1.9;word-break:break-word}
.nb-img{margin:0 0 16px}
.nb-img figcaption{margin-top:6px;color:#8b8b94;font-size:12.5px;text-align:center}
.nb-it{margin:0 0 16px;overflow:visible}
.nb-it-fig{margin:0;max-width:100%}
.nb-it-cap{margin-top:6px;color:#8b8b94;font-size:12.5px;line-height:1.5}
.nb-it-text{color:#d5d5dd;font-size:15px;line-height:1.9;word-break:break-word}
.nb-float-left,.nb-float-right{margin-top:2px}
@media (max-width:700px){
  .nb-text{font-size:14px}
  .nb{max-width:100% !important}
  .nb-float-left,.nb-float-right{float:none !important;width:100% !important;max-width:100% !important;margin:0 auto 14px !important}
  .nb-it-fig{float:none !important;width:100% !important;max-width:100% !important;margin:0 0 10px !important}
}
.news-list{display:flex;flex-direction:column;gap:10px}
.news-item{display:flex;gap:14px;align-items:center;background:#141416;border:1px solid #2a2a30;border-radius:10px;padding:12px 14px;text-decoration:none;color:inherit}
.news-item:hover{border-color:#e11d48}
.ni-thumb{flex:0 0 96px;width:96px;height:72px;border-radius:8px;overflow:hidden;background:#101012;display:flex;align-items:center;justify-content:center}
.ni-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.ni-thumb.ni-empty{color:#8b8b94;font-size:12px}
.ni-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.ni-main b{color:#f2f2f3;font-size:15px;font-weight:600;line-height:1.5}
.ni-main em{color:#9d9da6;font-size:12.5px;font-style:normal;line-height:1.6;overflow:hidden}
.ni-date{flex:0 0 auto;color:#8b8b94;font-size:12.5px}
.news-cover{margin:14px 0;border-radius:12px;overflow:hidden;border:1px solid #2a2a30;max-width:820px}
.news-cover img{display:block;width:100%;height:auto}
.news-body{color:#d5d5dd;font-size:15px;line-height:1.9;margin-top:12px;max-width:820px;word-break:break-word}
.news-meta{color:#8b8b94;font-size:12.5px;margin:6px 0 0}
.crumb2{color:#8b8b94;font-size:13px;margin:2px 0 10px}
.crumb2 a{color:#ff7183;text-decoration:none}
@media (max-width:700px){.news-item{gap:10px;padding:10px}.ni-thumb{flex-basis:74px;width:74px;height:58px}.ni-date{display:none}}
.sec{margin:26px 0 10px;font-size:18px}
.qa-list{display:flex;flex-direction:column;gap:10px}
.qa{background:#141416;border:1px solid #2a2a30;border-radius:10px;padding:14px 16px}
.qa h3{margin:0 0 8px;font-size:15px;color:#f2f2f3;font-weight:600;line-height:1.6}
.qa .a{margin:0;color:#b9b9c2;font-size:14px;line-height:1.75}
.qa .meta{margin:0 0 8px;color:#8b8b94;font-size:12.5px}
.qa.pending{border-color:#4a2027;background:#141416}
.qa textarea{width:100%;margin-top:8px;padding:9px 11px;border-radius:8px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:14px;font-family:inherit}
.qa button{margin-top:8px;height:32px;padding:0 16px;border-radius:8px;border:0;background:#e11d48;color:#fff;font-size:13px;cursor:pointer}
.ask-box{background:#141416;border:1px solid #2a2a30;border-radius:10px;padding:16px}
.ask-box .row{display:flex;gap:10px;margin-bottom:10px;flex-wrap:wrap}
.ask-box input,.ask-box textarea{width:100%;padding:9px 11px;border-radius:8px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:14px;font-family:inherit}
.ask-box .row input{flex:1;min-width:180px}
.ask-box button{margin-top:10px;height:36px;padding:0 20px;border-radius:8px;border:0;background:#e11d48;color:#fff;font-size:14px;cursor:pointer}
.ask-box .msg{margin-left:10px;font-size:13px;color:#ff7183}
@media (max-width:700px){.qa{padding:12px}.qa h3{font-size:14px}.ask-box{padding:12px}}
.contact-card{background:#141416;border:1px solid #2a2a30;border-radius:14px;padding:14px 14px 12px;text-align:center;max-width:230px;margin:30px auto 6px}
.contact-card .cc-title{font-size:14px;font-weight:700;color:#f2f2f3;margin-bottom:2px}
.contact-card .cc-label{font-size:12px;color:#9d9da6;margin-bottom:6px}
.contact-card .cc-phone{display:block;font-size:13px;font-weight:600;color:#ff7183;text-decoration:none;margin-bottom:10px;white-space:nowrap}
.contact-card .cc-phone:hover{text-decoration:underline}
.contact-card .cc-qr{display:inline-block;border-radius:10px;overflow:hidden;background:#fff;padding:4px;line-height:0}
.contact-card .cc-qr img{width:132px;height:132px;display:block;border-radius:6px}
.contact-card .cc-hint{font-size:11px;color:#8b8b94;margin-top:8px}
.contact-card .cc-qrs{display:flex;gap:8px;justify-content:center;margin-top:8px}
.contact-card .cc-qrs .cc-qr img{width:84px;height:84px}
.crumb{color:#8b8b94;font-size:13px;margin:6px 0 6px}
.crumb a{color:#ff7183}
h2.sec{font-size:19px;margin:32px 0 12px;padding-left:11px;border-left:3px solid #e11d48;line-height:1.35}
.ab-hero{margin:0 0 16px;border-radius:14px;overflow:hidden;border:1px solid #2a2a30;background:#141416}
.ab-hero img{width:100%;height:auto;display:block}
.ab-hero figcaption{padding:9px 12px;font-size:12.5px;color:#9d9da6;border-top:1px solid #2a2a30}
.ab-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 8px}
.ab-stats .st{background:#141416;border:1px solid #2a2a30;border-radius:12px;padding:14px 10px;text-align:center}
.ab-stats b{display:block;font-size:23px;line-height:1.25;color:#ff7183;font-weight:700}
.ab-stats span{font-size:12.5px;color:#9d9da6}
.ab-text{color:#d5d5dd;font-size:15px;line-height:1.95;margin:0 0 14px}
.values{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0 6px}
.value{background:#141416;border:1px solid #2a2a30;border-radius:12px;padding:14px}
.value .vn{font-size:12px;color:#8b8b94;font-weight:700;letter-spacing:1px}
.value h3{margin:2px 0 6px;font-size:15px;color:#f2f2f3}
.value p{margin:0;font-size:12.8px;color:#b9b9c2;line-height:1.7}
.gal{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0 8px}
.gal figure{margin:0;background:#141416;border:1px solid #2a2a30;border-radius:12px;overflow:hidden}
.gal img{width:100%;height:186px;object-fit:cover;display:block}
.gal figcaption{padding:8px 10px;font-size:12.5px;color:#b9b9c2}
.cta-band{margin:28px 0 4px;padding:22px 18px;border-radius:14px;background:linear-gradient(135deg,#17171a,#101012);border:1px solid #33333a;text-align:center}
.cta-band h3{margin:0 0 6px;font-size:18px;color:#f2f2f3}
.cta-band p{margin:0 0 16px;color:#9d9da6;font-size:13.5px}
.cta-band .btn-cta{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 26px;border-radius:10px;background:#e11d48;color:#fff;font-weight:700;font-size:15px;margin:5px 6px;text-decoration:none}
.cta-band .btn-cta:hover{background:#a10d25;color:#fff}
.cta-band .btn-cta.wa{background:#c8102e}
.cta-band .btn-cta.wa:hover{background:#a10d25}
.bd-table{width:100%;border-collapse:collapse;background:#141416;border:1px solid #2a2a30;border-radius:12px;overflow:hidden;font-size:14px;margin:10px 0 4px}
.bd-table th,.bd-table td{padding:11px 14px;border-bottom:1px solid #2a2a30;text-align:left;vertical-align:top;line-height:1.75}
.bd-table th{width:158px;color:#b9b9c2;font-weight:600;background:#101012;white-space:nowrap}
.bd-table td{color:#f2f2f3}
.bd-table tr:last-child th,.bd-table tr:last-child td{border-bottom:0}
.bd-table .code{font-family:ui-monospace,Consolas,monospace;letter-spacing:.4px;color:#ff7183;font-weight:600}
.bd-note{color:#8b8b94;font-size:12.5px;line-height:1.9;margin:10px 0 0}
.bd-note a{color:#ff7183}
.lang-select{position:relative;flex-shrink:0}
.lang-toggle{display:inline-flex;align-items:center;gap:7px;max-width:190px;padding:6px 10px;border:1px solid #33333a;border-radius:8px;background:#1e1e22;color:#f2f2f3;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1.2;cursor:pointer}
.lang-toggle:hover{border-color:#e11d48;color:#fff}
.flag{display:block;width:20px;height:15px;object-fit:cover;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.2);flex-shrink:0}
.lang-current{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lang-caret{font-size:10px;color:#9d9da6}
.lang-menu{position:absolute;top:calc(100% + 6px);inset-inline-end:0;z-index:60;min-width:218px;max-height:326px;overflow-y:auto;margin:0;padding:6px;list-style:none;background:#141416;border:1px solid #33333a;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
.lang-menu[hidden]{display:none}
.lang-option{display:flex;align-items:center;gap:9px;width:100%;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:#f2f2f3;font-family:inherit;font-size:13px;text-align:start;cursor:pointer}
.lang-option:hover,.lang-option.active{background:#1e1e22;color:#fff}
.lang-name{flex:1}
.lang-tick{opacity:0;color:#e11d48;font-size:12px}
.lang-option.active .lang-tick{opacity:1}
.ab-langbox{margin-left:auto;display:flex;align-items:center;gap:8px}
.ab-lang{float:right;font-size:13px;color:#ff7183;border:1px solid #33333a;border-radius:8px;padding:3px 10px;text-decoration:none}
.ab-lang:hover{background:#1e1e22}
@media (max-width:700px){
  .bd-table th,.bd-table td{display:block;width:auto;border:0;padding:1px 13px}
  .bd-table tr{display:block;border-bottom:1px solid #2a2a30;padding:9px 0}
  .bd-table th{background:transparent;padding-bottom:3px;font-size:12.5px;white-space:normal}
  .bd-table td{padding-bottom:3px}
  .bd-table tr:last-child{border-bottom:0}
}
@media (max-width:900px){.ab-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.values{grid-template-columns:repeat(2,minmax(0,1fr))}.gal{grid-template-columns:repeat(2,minmax(0,1fr))}.gal img{height:150px}}
@media (max-width:560px){.gal{grid-template-columns:1fr}.gal img{height:200px}h2.sec{font-size:17px;margin:26px 0 10px}}`



function siteFooter(lang) {
  return `${FOOTER.footer(lang)}`;
}

function contactCard() {
  return `<aside class="contact-card" aria-label="联系我们">
  <div class="cc-title" data-i18n="ab.contactTitle">联系我们</div>
  <div class="cc-label">外贸经理</div>
  <a class="cc-phone" href="tel:+8613656694057">+86 136 5669 4057</a>
  <div class="cc-label">业务经理</div>
  <a class="cc-phone" href="tel:+8613656576669">+86 136 5657 6669</a>
  <a class="cc-phone" href="mailto:camilla@bywop.cn">邮箱：camilla@bywop.cn</a>
  <div class="cc-qrs">
    <a class="cc-qr" href="/whatsapp-qr.png" target="_blank" rel="noopener" title="WhatsApp"><img src="/whatsapp-qr.png" alt="WhatsApp QR" width="84" height="84" loading="lazy"></a>
    <a class="cc-qr" href="/wechat-qr.png" target="_blank" rel="noopener" title="WeChat"><img src="/wechat-qr.png" alt="WeChat QR" width="84" height="84" loading="lazy"></a>
  </div>
</aside>`;
}

function head(title, desc, canonical, extraHead, user, ldJson, lang) {
  const en = lang === 'en'
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" /><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="shortcut icon" href="/favicon.ico"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
${extraHead || ''}
<script type="application/ld+json">${ldJson || JSON.stringify([
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: SITE, item: BASE + '/' },
    { '@type': 'ListItem', position: 2, name: '全部配件', item: BASE + '/parts/' },
    { '@type': 'ListItem', position: 3, name: title.split(' ')[0], item: canonical },
  ] },
  { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: canonical },
])}</script>
<style>${CSS}
${FOOTER.CSS}</style></head><body>
<header><span class="site-name" data-i18n="brand.name">${esc(SITE)}</span>
<a class="btn" href="/app.html" data-i18n="ft.oeSearch">OE 查询</a>
<a class="btn" href="/parts" data-i18n="ab.navParts">全部配件</a>
<a class="btn" href="/about" data-i18n="ft.about">关于缤元</a>
<a class="btn" href="/service" data-i18n="ft.service">服务中心</a>
<div class="spacer"></div>
${user
  ? `<span class="who">${esc(user.username)} · ${esc(roleLabel(user.role))}</span>
${isStaffRole(user.role) ? '<a class="btn" href="/admin">后台</a>' : ''}
<button class="btn" type="button" onclick="fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){location.href='/login';})">退出</button>`
  : `<a class="btn" href="/login" data-i18n="ab.login">登录</a><a class="btn" href="/register" data-i18n="ab.register">注册</a>`}</header>`
}

// ---------- 企业新闻：列表 / 详情 / 配图 / 发布（B 级以上） ----------
async function newsPage(req, res, q) {
  const method = String(req.method || 'GET').toUpperCase()
  const user = await currentUser(req).catch(() => null)
  const staff = !!(user && isStaffRole(user.role))

  // 配图输出（支持一条新闻多张图：img-<id>-<n>.jpg）
  if (q.img) {
    const raw = String(q.img)
    const m = raw.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) { res.statusCode = 404; return res.end('no image') }
    const row = await news.getImage(m[1], m[2] || 0)
    if (!row || !row.image) { res.statusCode = 404; return res.end('no image') }
    const buf = Buffer.from(row.image, 'base64')
    res.setHeader('Content-Type', row.imageType || 'image/jpeg')
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, immutable')
    res.statusCode = 200
    return res.end(buf)
  }

  // 发布（B 级以上）
  if (method === 'POST' && !q.delete) {
    if (!staff) { res.status(403).send(JSON.stringify({ ok: false, error: '需要 B 级及以上权限' })); return true }
    try {
      const body = await readJson(req)
      const row = await news.addNews({ ...body, author: user.username })
      res.status(200).send(JSON.stringify({ ok: true, id: row.id }))
    } catch (e) {
      res.status(400).send(JSON.stringify({ ok: false, error: e.message }))
    }
    return true
  }

  // 删除（B 级以上）
  if (method === 'POST' && q.delete) {
    if (!staff) { res.status(403).send(JSON.stringify({ ok: false, error: '需要 B 级及以上权限' })); return true }
    try {
      const body = await readJson(req)
      const row = await news.deleteNews(body.id)
      res.status(200).send(JSON.stringify({ ok: true, deleted: row ? row.id : null }))
    } catch (e) {
      res.status(400).send(JSON.stringify({ ok: false, error: e.message }))
    }
    return true
  }

  // 未配置数据库时不让整页 500：新闻为空列表，页面仍可访问
  let list = []
  try { list = await news.listNews(60, false) } catch (e) { list = [] }

  // JSON（首页取最新一条 / 后台列表）
  if (q.json === '1') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    let latest = null
    if (q.latest === '1') {
      try { latest = await news.latestNews() } catch (e) { latest = null }
    }
    return res.status(200).send(JSON.stringify({
      ok: true,
      latest: latest ? {
        id: latest.id, title: latest.title, summary: news.plainText(latest.body, 90),
        url: `${BASE}/news/${latest.id}`, hasImage: !!latest.image_type,
        imageUrl: latest.image_type ? `${BASE}/news/img-${latest.id}-0.jpg?v=${Math.floor(new Date(latest.updated_at || latest.created_at).getTime() / 1000)}` : null,
        created: latest.created_at,
      } : null,
      items: list.map((x) => ({
        id: x.id, title: x.title, summary: news.plainText(x.body, 80),
        url: `${BASE}/news/${x.id}`, hasImage: !!x.image_type,
        imageUrl: x.image_type ? `${BASE}/news/img-${x.id}-0.jpg?v=${Math.floor(new Date(x.updated_at || x.created_at).getTime() / 1000)}` : null,
        created: x.created_at, author: x.author || '',
      })),
      staff,
    }))
  }

  // 详情
  const id = parseInt(q.id || '0', 10) || 0
  if (id) {
    let row = null
    try { row = await news.getNewsWithIndexedImages(id) } catch (e) { row = null }
    if (!row) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(head(`新闻不存在 - ${SITE}`, '该新闻不存在或已删除。', `${BASE}/news`, '', user) +
        `<div class="wrap"><h1>新闻不存在</h1><p class="lead"><a href="/news">← 返回企业新闻</a></p>${contactCard()}</div>${FOOTER.footer()}
</body></html>`)
    }
    const blocks = Array.isArray(row.blocks) && row.blocks.length
      ? row.blocks
      : [{ type: 'text', text: row.body, align: 'left', width: 100 }]
    const blockHtml = blocks.map((b) => {
      // 图文同行块
      if (b.type === 'imagetext') {
        const side = b.side === 'right' ? 'right' : 'left'
        const w = Math.max(15, Math.min(70, Number(b.width) || 35))
        const src = b.src || `/news/img-${row.id}-0.jpg`
        const imgStyle = `float:${side};width:${w}%;max-width:${w}%;margin:${side === 'left' ? '0 18px 10px 0' : '0 0 10px 18px'};`
        const capHtml = b.caption ? `<div class="nb-it-cap">${esc(b.caption)}</div>` : ''
        const txt = String(b.text || '').replace(/\n/g, '<br>')
        return `<div class="nb nb-it"><figure class="nb-it-fig" style="${imgStyle}">` +
          `<img src="${esc(src)}" alt="${esc(b.caption || row.title)}" loading="lazy" style="width:100%;display:block;border-radius:10px">` +
          capHtml + '</figure>' +
          `<div class="nb-it-text">${txt}</div>` +
          '<div style="clear:both"></div></div>'
      }
      const al = ['left', 'center', 'right'].indexOf(b.align) >= 0 ? b.align : 'left'
      const w = Math.max(10, Math.min(100, Number(b.width) || 100))
      const fl = ['left', 'right'].indexOf(b.float) >= 0 ? b.float : 'none'
      if (b.type === 'image' && (b.src || b.image)) {
        const src = b.src || `/news/img-${row.id}-0.jpg`
        // 浮动：图片与后文同处一行；非浮动：按对齐与宽度独占一行
        const style = fl === 'none'
          ? `text-align:${al};max-width:${w}%;` + (al === 'center' ? 'margin:0 auto 16px;' : (al === 'right' ? 'margin-left:auto;' : ''))
          : `float:${fl};width:${w}%;max-width:${w}%;margin:${fl === 'left' ? '0 18px 12px 0' : '0 0 12px 18px'};`
        return `<figure class="nb nb-img nb-float-${fl}" style="${style}">` +
          `<img src="${esc(src)}" alt="${esc(b.caption || row.title)}" loading="lazy" style="width:100%;display:block;border-radius:10px">` +
          (b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : '') + '</figure>'
      }
      const style2 = `text-align:${al};max-width:${w}%;` + (al === 'center' ? 'margin:0 auto 14px;' : (al === 'right' ? 'margin-left:auto;' : ''))
      const txt = String(b.text || '').replace(/\n/g, '<br>')
      return `<div class="nb nb-text" style="${style2}">${txt}</div>`
    }).join('\n')
    const html = head(`${row.title} - 企业新闻 - ${SITE}`, news.plainText(row.body, 150), `${BASE}/news/${row.id}`, '', user) +
      `<div class="wrap">
<div class="crumb2"><a href="/news">企业新闻</a> › ${esc(row.title)}</div>
<h1>${esc(row.title)}</h1>
<p class="news-meta">${esc(String(row.created_at).slice(0, 10))}${row.author ? ' · ' + esc(row.author) : ''}</p>
<div class="nblocks">${blockHtml}</div>
<p style="margin-top:22px"><a class="btn" href="/news">← 返回企业新闻</a></p>
${contactCard()}
</div>${FOOTER.footer()}
</body></html>`
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600')
    return res.status(200).send(html)
  }

  // 列表
  const cards = list.length
    ? list.map((x) => `<a class="news-item" href="/news/${x.id}">
${x.image_type ? `<span class="ni-thumb"><img src="/news/img-${x.id}-0.jpg" alt="${esc(x.title)}" loading="lazy"></span>` : '<span class="ni-thumb ni-empty">新闻</span>'}
<span class="ni-main"><b>${esc(x.title)}</b><em>${esc(news.plainText(x.body, 110))}</em></span>
<span class="ni-date">${esc(String(x.created_at).slice(0, 10))}</span></a>`).join('')
    : '<p class="lead">暂无新闻，敬请期待。</p>'
  const html = head(`企业新闻 - ${SITE}`, '玉环缤元机械有限公司 企业新闻与动态：新品发布、产能与产线、认证与展会信息。', `${BASE}/news`, '', user) +
    `<div class="wrap">
<h1>企业新闻</h1>
<p class="lead">公司动态、新品与产线信息。</p>
<div class="news-list">${cards}</div>
${staff ? '<p class="lead" style="margin-top:16px">你已登录（B 级以上），可到 <a href="/admin#news">管理员操作台 → 新闻发布</a> 发布或删除新闻。</p>' : ''}
${contactCard()}
</div>${FOOTER.footer()}
</body></html>`
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300')
  return res.status(200).send(html)
}

// ---------- 服务中心：常见问题 + 用户提问 + B 级以上回答 ----------
async function servicePage(req, res, q) {
  const method = String(req.method || 'GET').toUpperCase()
  const user = await currentUser(req).catch(() => null)
  const staff = !!(user && isStaffRole(user.role))

  // 提交用户问题（所有访客可提交）
  if (method === 'POST' && !q.answer && !q.delete) {
    try {
      const body = await readJson(req)
      await faq.addQuestion(body)
      res.status(200).send(JSON.stringify({ ok: true }))
    } catch (e) {
      res.status(400).send(JSON.stringify({ ok: false, error: e.message }))
    }
    return true
  }

  // 删除提问（B 级及以上）
  if (method === 'POST' && q.delete) {
    if (!staff) {
      res.status(403).send(JSON.stringify({ ok: false, error: '需要 B 级及以上权限' }))
      return true
    }
    try {
      const body = await readJson(req)
      const row = await faq.deleteQuestion(body.id)
      res.status(200).send(JSON.stringify({ ok: true, deleted: row ? row.id : null }))
    } catch (e) {
      res.status(400).send(JSON.stringify({ ok: false, error: e.message }))
    }
    return true
  }

  // 员工回答问题（B 级及以上）
  if (method === 'POST' && q.answer) {
    if (!staff) {
      res.status(403).send(JSON.stringify({ ok: false, error: '需要 B 级及以上权限' }))
      return true
    }
    try {
      const body = await readJson(req)
      await faq.answerQuestion(body.id, body.answer, user.username)
      res.status(200).send(JSON.stringify({ ok: true }))
    } catch (e) {
      res.status(400).send(JSON.stringify({ ok: false, error: e.message }))
    }
    return true
  }

  // JSON 接口
  if (q.json === '1') {
    const [list, answered, pending] = await Promise.all([
      faq.listFaq(),
      faq.listAnswered(),
      staff ? faq.listPending(200) : Promise.resolve([]),
    ])
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).send(JSON.stringify({ ok: true, faq: list, answered, pending, staff, me: user ? user.username : null }))
    return true
  }

  // HTML
  const [list, answered, pending] = await Promise.all([
    faq.listFaq(),
    faq.listAnswered(),
    staff ? faq.listPending(200) : Promise.resolve([]),
  ])
  const esc2 = esc
  const item = (qq, aa, extra) => `<div class="qa">
<h3>问：${esc2(qq)}</h3>
<p class="a">答：${esc2(aa)}</p>${extra || ''}</div>`

  const faqHtml = list.map((x) => item(x.question, x.answer)).join('')
  const answeredHtml = answered.length
    ? answered.map((x) => item(x.question, x.answer,
      staff ? `<div class="qops">
  <details class="editBox"><summary>修改回复</summary>
    <form class="ansForm" data-id="${x.id}">
      <textarea name="answer" rows="2">${esc2(x.answer || '')}</textarea>
      <button type="submit">保存回复</button>
    </form>
  </details>
  <button class="delBtn" type="button" data-id="${x.id}">删除</button>
</div>` : '')).join('')
    : '<p class="lead">暂无其他用户提问。</p>'
  const pendingHtml = staff
    ? (pending.length
      ? pending.map((x) => `<div class="qa pending">
<h3>问：${esc2(x.question)}</h3>
<p class="meta">${esc2(x.name || '匿名')} · ${esc2(x.contact || '无联系方式')} · ${esc2(String(x.created_at).slice(0, 16).replace('T', ' '))}</p>
<form class="ansForm" data-id="${x.id}">
  <textarea name="answer" rows="3" placeholder="输入回答后提交（提交即公开显示）"></textarea>
  <button type="submit">提交回答</button>
</form></div>`).join('')
      : '<p class="lead">暂无待回答的问题。</p>')
    : ''

  const faqLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: list.slice(0, 12).map((x) => ({
      '@type': 'Question',
      name: x.question,
      acceptedAnswer: { '@type': 'Answer', text: x.answer },
    })),
  })
  const page = head(
    `服务中心 · 常见问题 - ${SITE}`,
    '玉环缤元机械有限公司 常见问题：OE 码订购准确性、机油泵适配确认、泵体与泵盖区分、起订量、样品与交期。',
    `${BASE}/service`,
    `<script type="application/ld+json">${faqLd}</script>`,
    user
  ) + `<div class="wrap">
<h1>服务中心</h1>
<h2 class="sec" id="faq">常见问题</h2>
<div class="qa-list">${faqHtml}</div>

<h2 class="sec" id="ask">留下你的问题</h2>
<div class="ask-box">
  <p class="lead">填写后由我方人员回复，回答会显示在本页。</p>
  <form id="askForm">
    <div class="row"><input name="name" maxlength="60" placeholder="称呼（选填）"><input name="contact" maxlength="120" placeholder="电话/微信/邮箱（选填）"></div>
    <textarea name="question" rows="4" maxlength="1000" placeholder="请输入你的问题，例如：我没有搜索到XXXX型号，你们是否有生产？"></textarea>
    <button type="submit">提交问题</button>
    <span id="askMsg" class="msg"></span>
  </form>
</div>

<h2 class="sec" id="answered">用户提问与回复</h2>
<div class="qa-list">${answeredHtml}</div>
${staff ? `<h2 class="sec">待回答（仅 B 级及以上可见）</h2><div class="qa-list">${pendingHtml}</div>` : ''}
${contactCard()}
</div>
<script>
(function(){
  var f=document.getElementById('askForm'); var m=document.getElementById('askMsg');
  if(f){f.addEventListener('submit',function(e){e.preventDefault();
    var fd=new FormData(f); var payload={name:fd.get('name'),contact:fd.get('contact'),question:fd.get('question')};
    m.textContent='提交中…';
    fetch('/service',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      .then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});})
      .then(function(x){ if(x.ok&&x.d.ok){m.textContent='已提交，我们会尽快回复。';f.reset();}
        else{m.textContent=x.d.error||'提交失败';} })
      .catch(function(){m.textContent='网络错误';});
  });}
  Array.prototype.forEach.call(document.querySelectorAll('.ansForm'),function(fm){
    fm.addEventListener('submit',function(e){e.preventDefault();
      var id=fm.getAttribute('data-id'); var ta=fm.querySelector('textarea');
      if(!ta.value.trim()){ alert('回答不能为空'); return; }
      fetch('/service?answer=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,answer:ta.value})})
        .then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});})
        .then(function(x){ if(x.ok&&x.d.ok){ location.reload(); } else { alert(x.d.error||'提交失败'); } })
        .catch(function(){ alert('网络错误'); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.delBtn'),function(btn){
    btn.addEventListener('click',function(){
      var id=btn.getAttribute('data-id');
      if(!confirm('确定删除这条提问与回复？删除后不可恢复。')) return;
      btn.disabled=true;
      fetch('/service?delete=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
        .then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});})
        .then(function(x){ if(x.ok&&x.d.ok){ location.reload(); } else { btn.disabled=false; alert(x.d.error||'删除失败'); } })
        .catch(function(){ btn.disabled=false; alert('网络错误'); });
    });
  });
})();
</script>
${FOOTER.footer()}
</body></html>`
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  // 页面含登录态，禁止 CDN/浏览器缓存，避免把匿名版本发给已登录用户
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('Vary', 'Cookie')
  res.status(200).send(page)
  return true
}


// ---------- 关于缤元（公司介绍 / 车间实景 / 联系方式） ----------
const ABOUT_GALLERY = [
  { n: 'line', s: [500, 800, 1200], w: 800, h: 721, cap: '数控加工中心' },
  { n: 'cell', s: [500, 800, 1200], w: 800, h: 709, cap: '加工单元' },
  { n: 'plant', s: [500, 800, 1200], w: 800, h: 709, cap: '机加工工位' },
  { n: 'cmm', s: [420, 600, 900], w: 600, h: 539, cap: '三坐标测量' },
  { n: 'rack', s: [420, 600, 900], w: 600, h: 286, cap: '样品展厅' },
  { n: 'inventory', s: [500, 800, 1200, 1600], w: 800, h: 709, cap: '洁净装配工位' },
]

function aboutGalleryHtml() {
  return ABOUT_GALLERY.map((g) => `<figure>
  <picture>
    <source type="image/webp" srcset="${g.s.map((w) => `/images/factory/${g.n}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width:560px) 100vw, (max-width:900px) 50vw, 340px">
    <img src="/images/factory/${g.n}-${g.s[Math.min(1, g.s.length - 1)]}.jpg" alt="缤元${g.cap}" loading="lazy" width="${g.w}" height="${g.h}">
  </picture>
  <figcaption>${g.cap}</figcaption>
</figure>`).join('')
}

async function aboutPage(req, res) {
  const user = await currentUser(req).catch(() => null)
  let nCodes = '230'
  let nBrands = '17'
  try {
    const data = await getData()
    const catalog = await buildCatalog(data)
    nCodes = fmtNum(catalog.totalCodes)
    nBrands = fmtNum(new Set(catalog.list.map((d) => brandOf(d))).size)
  } catch (e) { /* 兜底默认值 */ }
  const canonical = `${BASE}/about`
  const CREDIT_CODE = '91331021062007128R'
  const title = '关于缤元 - 玉环缤元机械有限公司'
  const desc = '玉环缤元机械有限公司位于浙江省玉环市坎门街道科技工业园区，成立于 2013 年 1 月 23 日，专注汽车机油泵的研发、制造与销售。厂区 1800 平方米，员工 78 人以上，已通过 IATF 16949:2016 汽车行业质量管理体系认证，2024 年产品型号 230 个。'

  const ld = JSON.stringify([
    {
      '@context': 'https://schema.org',
      '@type': ['Organization', 'AutoPartsStore'],
      '@id': BASE + '/#organization',
      name: '玉环缤元机械有限公司',
      legalName: '玉环缤元机械有限公司',
      alternateName: ['玉环缤元机械有限公司', 'BYWOP', 'Yuhuan Binyuan Machinery Co., Ltd.'],
      url: BASE + '/',
      logo: BASE + '/logo-512.png',
      image: BASE + '/images/factory/panorama-1200.jpg',
      foundingDate: '2013-01-23',
      founder: { '@type': 'Person', name: '梁远斌', jobTitle: '法定代表人' },
      identifier: { '@type': 'PropertyValue', propertyID: '统一社会信用代码', value: CREDIT_CODE },
      taxID: CREDIT_CODE,
      vatID: CREDIT_CODE,
      email: 'camilla@bywop.cn',
      telephone: '+86-136-5669-4057',
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'CN',
        addressRegion: '浙江省',
        addressLocality: '玉环市',
        streetAddress: '玉环市坎门街道科技工业园区',
        postalCode: '317600',
      },
      contactPoint: [
        {
          '@type': 'ContactPoint',
          email: 'camilla@bywop.cn',
          telephone: '+86-136-5669-4057',
          contactType: 'sales',
          availableLanguage: ['zh-CN', 'en'],
          areaServed: 'Worldwide',
        },
        {
          '@type': 'ContactPoint',
          telephone: '+86-136-5657-6669',
          contactType: 'sales',
          availableLanguage: ['zh-CN', 'en'],
          areaServed: 'Worldwide',
        },
      ],
      knowsAbout: ['机油泵', '机油泵总成', '汽车机油泵', 'oil pump', 'oil pump assembly', 'OE 码适配查询'],
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE, item: BASE + '/' },
        { '@type': 'ListItem', position: 2, name: '关于缤元', item: canonical },
      ],
    },
    { '@context': 'https://schema.org', '@type': 'AboutPage', name: title, url: canonical, inLanguage: 'zh-CN' },
  ])

  const gal = ABOUT_GALLERY.map((g) => {
    const keyMap = { line: 'fLine', cell: 'fCell', plant: 'fPlant', cmm: 'fCmm',
      rack: 'fRack', inventory: 'fInv' }
    const key = keyMap[g.n] || 'fPlant'
    return `<figure>
  <picture>
    <source type="image/webp" srcset="${g.s.map((w) => `/images/factory/${g.n}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width:560px) 100vw, (max-width:900px) 50vw, 340px">
    <img src="/images/factory/${g.n}-${g.s[Math.min(1, g.s.length - 1)]}.jpg" alt="${esc(g.cap)}" loading="lazy" width="${g.w}" height="${g.h}">
  </picture>
  <figcaption data-i18n="${key}">${esc(g.cap)}</figcaption>
</figure>`
  }).join('')

  const page = head(title, desc, canonical, '', user, ld) + `<div class="wrap">
<div class="crumb"><a href="/" data-i18n="ab.home">首页</a> › <span data-i18n="ft.about">关于缤元</span></div>
<h1 data-i18n="ab.h1">关于缤元</h1>
<p class="lead" data-i18n="ab.lead">玉环缤元机械有限公司 · 成立于 2013 年 · 专注汽车机油泵的研发、制造与销售</p>

<figure class="ab-hero">
  <picture>
    <source type="image/webp" srcset="/images/factory/panorama-700.webp 700w, /images/factory/panorama-1200.webp 1200w, /images/factory/panorama-2000.webp 2000w" sizes="(max-width:900px) 100vw, 1060px">
    <img src="/images/factory/panorama-1200.jpg" alt="缤元机油泵生产与检验车间实景" width="2000" height="1231">
  </picture>
  <figcaption data-i18n="factoryTitle">实地场景 · 生产车间与质量检测</figcaption>
</figure>

<div class="ab-stats">
  <div class="st"><b>2013</b><span data-i18n="st1">成立年份</span></div>
  <div class="st"><b>${nCodes}</b><span data-i18n="st2">在库 OE 编码</span></div>
  <div class="st"><b>${nBrands}</b><span data-i18n="st3">覆盖汽车品牌</span></div>
  <div class="st"><b>1800㎡</b><span data-i18n="st4">厂区占地面积</span></div>
</div>

<h2 class="sec" id="profile" data-i18n="ab.profile">公司简介</h2>
<p class="ab-text" data-i18n="aboutText1">玉环缤元机械有限公司坐落于浙江省玉环市，是一家专注机油泵生产的企业。公司集科研、设计、开发、生产、销售、服务于一体，拥有完整的产业链布局，凭借先进的科学技术、先进的生产与检测设备、科学的管理方法以及完善的售后服务，打造出一系列高品质机油泵产品。</p>

<div class="values">
  <div class="value"><div class="vn">01</div><h3 data-i18n="why1T">诚信为本</h3><p data-i18n="why1D">坚持诚信，以诚待客、待员工、待伙伴，构建信任。</p></div>
  <div class="value"><div class="vn">02</div><h3 data-i18n="why2T">创新驱动</h3><p data-i18n="why2D">技术、管理、服务全面创新，引领发展，保持领先。</p></div>
  <div class="value"><div class="vn">03</div><h3 data-i18n="why3T">追求卓越</h3><p data-i18n="why3D">精益求精，超越自我，力求产品、服务、效益最佳。</p></div>
  <div class="value"><div class="vn">04</div><h3 data-i18n="why4T">合作共赢</h3><p data-i18n="why4D">携手客户、伙伴、员工，共创互利，共享发展，共筑未来。</p></div>
</div>

<h2 class="sec" id="ability" data-i18n="ab.ability">我们的优势</h2>
<p class="ab-text" data-i18n="aboutText2">厂区占地 1800 平方米，员工 78 人以上，其中硕士 2 人、本科 10 人，10 年以上工程经验 13 人。公司已通过 IATF 16949:2016 汽车行业质量管理体系认证，从铸件入厂外观全检、零件尺寸检测、半成品与总成 100% 检验，到实验室油压、流量与容积效率测试，形成完整的质量控制链条。</p>
<p class="ab-text" data-i18n="ab.ability2">在数据一侧，我们把 {n} 个 OE 编码与 {b} 个汽车品牌的适配关系整理成可检索的在线数据库，支持按 OE 码、车型、配件名称模糊查询，并提供 16 种语言界面，方便海外客户自助核对型号。</p>

<h2 class="sec" id="business" data-i18n="ab.business">工商登记信息</h2>
<table class="bd-table">
  <tbody>
    <tr><th data-i18n="ab.bd1">公司全称</th><td data-i18n="ab.v_name">玉环缤元机械有限公司</td></tr>
    <tr><th data-i18n="ab.bd2">统一社会信用代码</th><td class="code">91331021062007128R</td></tr>
    <tr><th data-i18n="ab.bd3">法定代表人</th><td data-i18n="ab.v_rep">梁远斌</td></tr>
    <tr><th data-i18n="ab.bd4">企业类型</th><td data-i18n="ab.v_type">有限责任公司（自然人投资或控股）</td></tr>
    <tr><th data-i18n="ab.bd_org">组织机构代码</th><td class="code">06200712-8</td></tr>
    <tr><th data-i18n="ab.bd_regno">工商注册号</th><td class="code">331021000136176</td></tr>
    <tr><th data-i18n="ab.bd_tin">纳税人识别号</th><td class="code">91331021062007128R</td></tr>
    <tr><th data-i18n="ab.bd6">成立日期</th><td>2013-01-23</td></tr>
    <tr><th data-i18n="ab.bd7">营业期限</th><td>2013-01-23 至 2033-01-22</td></tr>
    <tr><th data-i18n="ab.bd8">经营状态</th><td data-i18n="ab.v_status">开业</td></tr>
    <tr><th data-i18n="ab.bd9">登记机关</th><td data-i18n="ab.v_auth">玉环市市场监督管理局</td></tr>
    <tr><th data-i18n="ab.bd_region">行政区划</th><td data-i18n="ab.v_region">浙江省台州市玉环市</td></tr>
    <tr><th data-i18n="ab.bd11">注册地址</th><td data-i18n="ft.addr">玉环市坎门街道科技工业园区</td></tr>
    <tr><th data-i18n="ab.bd12">经营范围</th><td data-i18n="ab.v_scope">汽车配件、摩托车配件、橡胶制品、塑料制品制造，货物进出口、技术进出口。</td></tr>
    <tr><th data-i18n="ab.bd13">所属行业</th><td data-i18n="ab.v_industry">汽车制造业</td></tr>
  </tbody>
</table>
<p class="bd-note"><span data-i18n="ab.note1">以上信息依据国家企业信用信息公示系统公开数据整理，可对照核查：</span><a href="https://www.gsxt.gov.cn/" target="_blank" rel="noopener nofollow" data-i18n="ab.link.gsxt">国家企业信用信息公示系统</a><span data-i18n="ab.note2">。如登记信息发生变更，以登记机关最新公示为准。</span></p>

<h2 class="sec" id="plan" data-i18n="ab.plan">下一步规划</h2>
<p class="ab-text" data-i18n="ab.planText">公司将积极拓展海外市场，逐步引入更多产品型号并使用 OE 码核对准确。产品型号会更齐全，库存数量更合理规范，随时满足客户需求，让客户满意！</p>

<h2 class="sec" id="workshop" data-i18n="ab.workshop">车间实景</h2>
<p class="lead" data-i18n="factorySub">生产线、加工与检测环节，全部为实地拍摄。</p>
<div class="gal">${gal}</div>

</div>
${FOOTER.footer()}
<script>window.ZJL_COUNTS={n:'${nCodes}',b:'${nBrands}'};</script>
<script src="/i18n.js?v=20261213c"></script>
<script src="/ui-i18n.js?v=20261213c"></script>
</body></html>`

  // 语言下拉放进头部导航；body 标记标题词条
  let out = page
    .replace('</header>', '<div class="ab-langbox"><div data-lang-select></div></div></header>')
    .replace('<body>', '<body data-title-key="page.title.about">')

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('Vary', 'Cookie')
  res.status(200).send(out)
  return true
}

module.exports = async function handler(req, res) {
  const q0 = req.query || {}
  // 百度站长平台验证文件：/baidu_verify_XXXX.html，内容即文件名中的 XXXX
  if (q0.page === 'baidu') {
    let code = String(q0.code || '').replace(/\.html?$/i, '')
    if (code.startsWith('_')) code = code.slice(1)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.status(200).send(code)
    return
  }
  if (q0.page === 'about') {
    const handled = await aboutPage(req, res)
    if (handled) return
  }
  if (q0.page === 'news') {
    const handled = await newsPage(req, res, q0)
    if (handled) return
  }
  if (q0.page === 'service') {
    const handled = await servicePage(req, res, q0)
    if (handled) return
  }
  // ---------- 登录态查询（供边缘缓存的 OE 页面前端补全头部） ----------
  if (req.query && req.query.who === '1') {
    const u = await currentUser(req).catch(() => null)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Vary', 'Cookie')
    return res.status(200).send(JSON.stringify(u
      ? { username: u.username, role: u.role, roleLabel: roleLabel(u.role), staff: isStaffRole(u.role) }
      : {}))
  }

  const data = await getData()
  const q = req.query || {}
  const catalog = await buildCatalog(data)
  const grouped = groupAll(catalog.list)
  // 总条目数 = 各品牌条目之和（保证与品牌列表数字一致）
  let totalCodes = 0
  for (const items of grouped.values()) totalCodes += items.length
  // 独立 OE 编码数（去掉空格/横线/斜线后去重），首页"在库 OE 编码"统计用
  const oeSet = new Set()
  for (const d of data) {
    const codes = (Array.isArray(d.oes) && d.oes.length) ? d.oes : (d.oe ? [d.oe] : [])
    for (const c of codes) {
      const k = String(c || '').replace(/[\s\-–—_/]+/g, '').toUpperCase()
      if (k) oeSet.add(k)
    }
  }
  // 页面头部要显示登录态，先解析当前用户
  const viewer = await currentUser(req).catch(() => null)

  // ---------- JSON 模式（首页内嵌用） ----------
  if (q.json === '1' || q.json === '') {
    const lang = normLang(q.lang)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')

    if (q.brand) {
      const items = grouped.get(String(q.brand)) || []
      return res.status(200).send(JSON.stringify({
        brand: q.brand,
        label: translateModel(String(q.brand), lang),
        count: items.length,
        items: items.map((d) => ({
          oe: d.oe, slug: d.s,
          model: d.model || '',
          oes: (Array.isArray(d.oes) && d.oes.length) ? d.oes : (d.oe ? [d.oe] : []),
          img: d.img || '',
          cross: !!d.cross,
          main: d.main || '',
          name: (lang !== 'zh' && d.tr && d.tr[lang] && d.tr[lang].n) || translatePart(d.n, lang),
          position: (lang !== 'zh' && d.tr && d.tr[lang] && d.tr[lang].p) || translatePos(d.p, lang),
          models: ((lang !== 'zh' && d.tr && d.tr[lang] && d.tr[lang].m && d.tr[lang].m.length)
            ? d.tr[lang].m
            : (d.m || []).map((m) => translateModel(m, lang))),
        })),
      }))
    }

    return res.status(200).send(JSON.stringify({
      total: totalCodes,
      models: data.length,
      codes: oeSet.size,
      brandCount: grouped.size,
      brands: Array.from(grouped.entries()).map(([key, items]) => ({
        brand: key, label: translateModel(key, lang), slug: slugOf(key), count: items.length,
      })),
    }))
  }

  // ---------- HTML：某品牌详情 ----------
  if (q.slug || q.brand) {
    let key = String(q.brand || '')
    if (q.slug) {
      const wanted = String(q.slug)
      const found = Array.from(grouped.keys()).find((k) => slugOf(k) === wanted)
      // 旧分类链接（归并前）301 到合并后的品牌页，保留已有收录与权重
      if (!found && LEGACY_SLUG_MAP.has(wanted)) {
        const targetSlug = LEGACY_SLUG_MAP.get(wanted)
        const page = Math.max(1, parseInt(q.page || '1', 10) || 1)
        res.statusCode = 301
        res.setHeader('Location', `${BASE}/parts/${targetSlug}/` + (page === 1 ? '' : `page${page}/`))
        res.setHeader('Cache-Control', 'public, max-age=3600')
        return res.end(`Redirecting to /parts/${targetSlug}/`)
      }
      // 既不是现有品牌，也不是可归并的旧分类 -> 404（避免软 404 浪费 Google 抓取预算）
      if (!found) {
        res.statusCode = 404
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        return res.end(head(
          `分类不存在 - ${SITE}`,
          '该品牌分类不存在或已合并，请从品牌总览重新选择。',
          `${BASE}/parts/`
        ) + `<div class="wrap"><h1>分类不存在</h1>
<p class="lead">该品牌分类不存在或已合并。<a href="/parts">← 返回品牌列表</a></p>${contactCard()}${siteFooter()}</div>${FOOTER.footer()}
</body></html>`)
      }
      key = found
    }
    const items = grouped.get(key) || []
    const page = Math.max(1, parseInt(q.page || '1', 10) || 1)
    const pages = Math.max(1, Math.ceil(items.length / PER))
    // 超出范围的页码返回 404，避免被 Google 判定为“软 404”。
    if (page > pages) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400')
      return res.status(404).send(head(
        `页面不存在 - ${SITE}`, '该分页不存在。', `${BASE}/parts/${esc(q.slug || '')}/`, '', viewer
      ) + `<div class="wrap"><p class="lead">该分页不存在。<a href="/parts/${esc(q.slug || '')}/">← 返回品牌分类</a></p>${contactCard()}${siteFooter()}</div>${FOOTER.footer()}\n</body></html>`)
    }
    const p = page
    const slice = items.slice((p - 1) * PER, p * PER)
    const rows = slice.map((d) => {
      const oes = (Array.isArray(d.oes) && d.oes.length) ? d.oes : (d.oe ? [d.oe] : []);
      return `<tr>
<td><a href="/oe/${esc(d.s)}/">${esc(d.model || d.oe || d.s)}</a>${d.cross ? ` <span class="xtag" title="主 OE：${esc(d.main || '')}">交叉</span>` : ''}${d.cross && d.main ? `<div class="mmain">主件 ${esc(d.main)}</div>` : ''}</td>
<td>${esc(oes.join(' / '))}</td>
<td class="fit">${(d.m || []).map((m) => esc('适配' + m)).join('；')}</td></tr>`;
    }).join('')
    let pager = ''
    for (let i = 1; i <= pages; i++) {
      const href = `/parts/${esc(q.slug || '')}/` + (i === 1 ? '' : `page${i}/`)
      pager += i === p ? `<span class="cur">${i}</span>` : `<a href="${href}">${i}</a>`
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    // 含登录态：按 Cookie 区分，禁止公共缓存
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate')
    res.setHeader('Vary', 'Cookie')
    return res.status(200).send(head(
      `${key} 适配配件 ${items.length} 款 - 型号与 OE 码查询 - ${SITE}`,
      `${key} 相关型号共 ${items.length} 个，含 OE 编码、产品图片与适配车型。`,
      `${BASE}/parts/${esc(q.slug || '')}/`,
      '',
      viewer
    ) + `<div class="wrap">
<h1>${esc(key)}</h1>
<p class="lead">共 <b>${items.length}</b> 个型号 · 第 ${p}/${pages} 页 · <a href="/parts">← 返回品牌列表</a></p>
<div class="tbl"><table><thead><tr><th style="width:150px">型号</th><th style="width:330px">OE 码</th><th>适配车型</th></tr></thead>
<tbody>${rows}</tbody></table></div>
<div class="pager">${pager}</div>${contactCard()}${siteFooter()}</div>${FOOTER.footer()}
</body></html>`)
  }

  // ---------- HTML：品牌总览 ----------
  const cards = Array.from(grouped.entries()).map(([key, items]) =>
    `<div class="g"><a href="/parts/${slugOf(key)}/">${esc(key)}</a><span class="n">${items.length}</span></div>`
  ).join('')
  const listLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '按品牌浏览全部配件',
    numberOfItems: grouped.size,
    itemListElement: Array.from(grouped.entries()).slice(0, 50).map(([key, items], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: `${key}（${items.length} 个 OE 编码）`,
      url: `${BASE}/parts/${slugOf(key)}/`,
    })),
  })
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate')
  res.setHeader('Vary', 'Cookie')
  return res.status(200).send(head(
    `全部配件 · 按品牌分类（${grouped.size} 个品牌 / ${fmtNum(totalCodes)} 个 OE） - ${SITE}`,
    `按品牌浏览全部收录的 OE 编码：共 ${grouped.size} 个品牌、${fmtNum(totalCodes)} 个编码（含交叉码），含安装位置与适配车型。`,
    `${BASE}/parts/`,
    `<script type="application/ld+json">${listLd}</script>`,
    viewer
  ) + `<div class="wrap">
<h1>全部配件 · 按品牌分类</h1>
<p class="lead">共 <b>${fmtNum(totalCodes)}</b> 个 OE 编码（含交叉码），分布在 <b>${fmtNum(grouped.size)}</b> 个品牌。点击品牌查看该品牌下全部 OE。</p>
<div class="groups">${cards}</div>${contactCard()}${siteFooter()}</div>${FOOTER.footer()}
</body></html>`)
}


