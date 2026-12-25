'use strict'

// 全部配件（按品牌粗分类：比亚迪XXX 一律归比亚迪，福特XXX 一律归福特）
// GET /parts                     -> HTML 品牌总览
// GET /parts/:slug               -> HTML 某品牌下全部 OE（分页 200）
// GET /api/parts?json=1          -> JSON 品牌列表
// GET /api/parts?json=1&brand=X  -> JSON 某品牌下 OE 列表

const crypto = require('crypto')
const { getData } = require('./_lib/oedata')
const { codeCount, product, catalogItems, brandLabel } = require('./_lib/catalog')
const buyerSearch = require('./_lib/buyer-search')
const faq = require('./_lib/faq')
const FOOTER = require('./_lib/footer')
const NAV = require('./_lib/siteheader')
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

function head(title, desc, canonical, extraHead, user, ldJson, lang, catalog = false) {
  const en = lang === 'en'
  const path = canonical.slice(BASE.length).replace(/^\/en\//, '/')
  const other = (en ? '' : '/en') + path
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"${catalog && !en ? ' data-catalog-lang="zh"' : ''}><head>
<meta charset="utf-8"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" /><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="shortcut icon" href="/favicon.ico"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="zh-CN" href="${BASE}${esc(path)}">
<link rel="alternate" hreflang="en" href="${BASE}/en${esc(path)}">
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
${FOOTER.CSS}</style><link rel="stylesheet" href="/layout.css"><link rel="stylesheet" href="/site-motion.css"><link rel="stylesheet" href="/catalog.css"><script defer src="/catalog.js"></script><script defer src="/site-motion.js"></script><link rel="stylesheet" href="/factory-gallery.css"><script defer src="/factory-gallery.js"></script></head><body>
${NAV.header(en, (user
  ? `<span class="who">${esc(user.username)} · ${esc(roleLabel(user.role))}</span>
${isStaffRole(user.role) ? '<a class="btn" href="/admin">后台</a>' : ''}
<button class="btn" type="button" onclick="fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){location.href='/login';})">退出</button>`
  : `<a class="btn" href="/login" data-i18n="ab.login">登录</a><a class="btn" href="/register" data-i18n="ab.register">注册</a>`), esc(other))}`
}

// ---------- 企业新闻：列表 / 详情 / 配图 / 发布（B 级以上） ----------
async function newsPage(req, res, q) {
  const launch = require('./_lib/launch-news')('zh')
  const method = String(req.method || 'GET').toUpperCase()
  const user = await currentUser(req).catch(() => null)
  const staff = !!(user && isStaffRole(user.role))

  // 配图输出（支持一条新闻多张图：img-<id>-<n>.jpg）
  if (q.img) {
    const raw = String(q.img)
    const m = raw.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) { res.statusCode = 404; return res.end('no image') }
    if (m[1] === String(launch.id) && (!m[2] || m[2] === '0')) {
      res.setHeader('Location', '/images/factory-v2/panorama-1200.jpg')
      return res.status(302).end()
    }
    const row = await news.getImage(m[1], m[2] || 0)
    if (!row || !row.image) { res.statusCode = 404; return res.end('no image') }
    const buf = Buffer.from(row.image, 'base64')
    res.setHeader('Content-Type', row.imageType || 'image/jpeg')
    res.setHeader('Cache-Control', user ? 'private, no-store' : 'public, max-age=0, s-maxage=45')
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
  // This editorial article is file-based. Keep it out of the database management list.
  if (q.json !== '1' || q.latest === '1') list = launch.includeIn(list)

  // JSON（首页取最新一条 / 后台列表）
  if (q.json === '1') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    let latest = null
    if (q.latest === '1') {
      try { latest = await news.latestNews() } catch (e) { latest = null }
      if (!latest || Date.parse(latest.created_at) < Date.parse(launch.created_at)) latest = launch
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
    try { row = id === launch.id ? launch : await news.getNewsWithIndexedImages(id) } catch (e) { row = null }
    if (!row) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.send(head(`新闻不存在 - ${SITE}`, '该新闻不存在或已删除。', `${BASE}/news`, '', user) +
        `<div class="wrap"><h1>新闻不存在</h1><p class="lead"><a href="/news">← 返回企业新闻</a></p></div>${FOOTER.footer()}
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
    const html = head(`${row.title} - 企业新闻 - ${SITE}`, news.plainText(blocks.find(b => b.text)?.text || row.body, 200), `${BASE}/news/${row.id}`, '', user, news.articleSchema(row, BASE, 'zh')) +
      `<div class="wrap">
<div class="crumb2"><a href="/news">企业新闻</a> › ${esc(row.title)}</div>
<h1>${esc(row.title)}</h1>
<p class="news-meta">${esc(String(row.created_at).slice(0, 10))}${row.author ? ' · ' + esc(row.author) : ''}</p>
<div class="nblocks">${blockHtml}</div>
<p style="margin-top:22px"><a class="btn" href="/news">← 返回企业新闻</a></p>

</div>${FOOTER.footer()}
</body></html>`
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', user ? 'private, no-store' : 'public, max-age=0, s-maxage=45')
    return res.status(200).send(html)
  }

  // 列表
  const cards = list.length
    ? list.map((x) => `<a class="news-item" href="/news/${x.id}">
${x.image_type ? `<span class="ni-thumb"><img src="/news/img-${x.id}-0.jpg" alt="${esc(x === launch ? launch.caption : x.title)}" loading="lazy"></span>` : '<span class="ni-thumb ni-empty">新闻</span>'}
<span class="ni-main"><b>${esc(x.title)}</b><em>${esc(news.plainText(x.body, 110))}</em></span>
<span class="ni-date">${esc(String(x.created_at).slice(0, 10))}</span></a>`).join('')
    : '<p class="lead">暂无新闻，敬请期待。</p>'
  const html = head(`企业新闻 - ${SITE}`, '玉环缤元机械有限公司企业新闻与动态。', `${BASE}/news`, '', user) +
    `<div class="wrap">
<h1>企业新闻</h1>
<p class="lead">缤元机械最新动态。</p>
<div class="news-list">${cards}</div>
${staff ? '<p class="lead" style="margin-top:16px">你已登录（B 级以上），可到 <a href="/admin#news">管理员操作台 → 新闻发布</a> 发布或删除新闻。</p>' : ''}

</div>${FOOTER.footer()}
</body></html>`
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', user ? 'private, no-store' : 'public, max-age=0, s-maxage=45')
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
    '玉环缤元机械有限公司 常见问题：OE 号订购准确性、机油泵适配确认、泵体与泵盖区分、起订量、样品与交期。',
    `${BASE}/service`,
    `<script type="application/ld+json">${faqLd}</script>`,
    user
  ) + `<div class="wrap">
<h1>服务中心</h1>
<h2 class="sec" id="faq">常见问题</h2>
<div class="qa-list">${faqHtml}</div><a href="/about#qualifications" class="qa-cert-link">查看企业资质 →</a>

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
  { n: 'cleaning', key: 'sceneClean', cap: '清洗设备' },
  { n: 'material', key: 'sceneMaterial', cap: '材料检测设备' },
  { n: 'bench', key: 'sceneBench', cap: '检测台' },
  { n: 'cmm', key: 'sceneCmm', cap: '三坐标测量设备' },
]

async function aboutPage(req, res) {
  const user = await currentUser(req).catch(() => null)
  let nCodes = '—'
  let nBrands = '—'
  try {
    const data = await getData()
    nCodes = fmtNum(codeCount(data))
    nBrands = fmtNum(new Set(data.map((d) => brandOf(d))).size)
  } catch (e) { /* 兜底默认值 */ }
  const canonical = `${BASE}/about`
  const CREDIT_CODE = '91331021062007128R'
  const title = '关于缤元 - 玉环缤元机械有限公司'
  const desc = '玉环缤元机械有限公司位于浙江省玉环市坎门街道科技工业园区，成立于 2013 年 1 月 23 日，专注汽车机油泵的研发、制造与销售。厂房面积 6500 平方米，可查看生产设备、检测流程及企业资质文件。'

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
      image: BASE + '/images/factory-v2/panorama-1200.jpg',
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
      knowsAbout: ['机油泵', '机油泵总成', '汽车机油泵', 'oil pump', 'oil pump assembly', 'OE 号适配查询'],
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE, item: BASE + '/' },
        { '@type': 'ListItem', position: 2, name: '关于缤元', item: canonical },
      ],
    },
    { '@context': 'https://schema.org', '@type': 'AboutPage', name: title, url: canonical, inLanguage: 'zh-CN' },
  ])

  const gal = ABOUT_GALLERY.map((g) =>  `<figure data-scene-item>
  <picture>
    <source srcset="/images/factory-v2/${g.n}-640.jpg 640w, /images/factory-v2/${g.n}-1200.jpg 1200w" sizes="(max-width:560px) 100vw, (max-width:900px) 50vw, 340px">
    <img src="/images/factory-v2/${g.n}-640.jpg" alt="${esc(g.cap)}" loading="lazy">
  </picture>
  <figcaption data-i18n="${g.key}">${esc(g.cap)}</figcaption>
</figure> `).join('')

  const page = head(title, desc, canonical, '', user, ld) + `<div class="wrap">
<div class="crumb"><a href="/" data-i18n="ab.home">首页</a> › <span data-i18n="ft.about">关于缤元</span></div>
<h1 data-i18n="ab.h1">关于缤元</h1>
<p class="lead" data-i18n="ab.lead">玉环缤元机械有限公司 · 成立于 2013 年 · 专注汽车机油泵的研发、制造与销售</p>

<figure class="ab-hero" data-scene-gallery data-scene-item>
  <picture>
    <source type="image/jpeg" srcset="/images/factory-v2/panorama-640.jpg 640w, /images/factory-v2/panorama-1200.jpg 1200w" sizes="(max-width:900px) 100vw, 1060px">
    <img src="/images/factory-v2/panorama-1200.jpg" alt="缤元机油泵生产与检验车间实景" width="2000" height="1231">
  </picture>
  <figcaption data-i18n="factoryTitle">生产基地与设备展示</figcaption>
</figure>

<div class="ab-stats">
  <div class="st"><b>2013</b><span data-i18n="st1">成立年份</span></div>
  <div class="st"><b>${nCodes}</b><span data-i18n="st2">在库 OE 号</span></div>
  <div class="st"><b>372</b><span data-i18n="st3">覆盖车型</span></div>
  <div class="st"><b>6500㎡</b><span data-i18n="st4">厂房面积</span></div>
</div>

<h2 class="sec" id="profile" data-i18n="ab.profile">公司简介</h2>
<p class="ab-text" data-i18n="aboutText1">玉环缤元机械有限公司成立于 2013 年，位于浙江省玉环市。公司研发、制造和销售乘用车与轻型商用车机油泵，产品包括机油泵总成、泵体、泵盖和齿轮组件。</p>

<div class="values">
  <div class="value"><div class="vn">01</div><h3 data-i18n="why1T">诚信为本</h3><p data-i18n="why1D">坚持诚信，以诚待客、待员工、待伙伴，构建信任。</p></div>
  <div class="value"><div class="vn">02</div><h3 data-i18n="why2T">创新驱动</h3><p data-i18n="why2D">技术、管理、服务全面创新，引领发展，保持领先。</p></div>
  <div class="value"><div class="vn">03</div><h3 data-i18n="why3T">追求卓越</h3><p data-i18n="why3D">精益求精，超越自我，力求产品、服务、效益最佳。</p></div>
  <div class="value"><div class="vn">04</div><h3 data-i18n="why4T">合作共赢</h3><p data-i18n="why4D">携手客户、伙伴、员工，共创互利，共享发展，共筑未来。</p></div>
</div>

<h2 class="sec" id="ability" data-i18n="ab.ability">我们的优势</h2>
<p class="ab-text" data-i18n="aboutText2">厂房面积为 6,500 平方米。生产环节包括机加工和零件清洗，检验环节包括材料检测和尺寸测量。客户可提供 OE 号、车型和发动机代码，由我们核对适配信息。</p>
<p class="ab-text" data-i18n="ab.ability2">目录收录了 ${nCodes} 个 OE 号，分为 ${nBrands} 个产品类别。您可以按 OE 号、车型或配件名称查询，再与我们核对适配信息。</p>

${require('./_lib/certificate').certificate(false,true)}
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
<p class="ab-text" data-i18n="ab.planText">我们将继续补充机油泵型号与 OE 号对照资料，便于国内外客户按车型和发动机信息核对产品。</p>

<h2 class="sec" id="workshop" data-i18n="ab.workshop">车间实景</h2>
<p class="lead" data-i18n="factorySub">清洗、材料检测与精密测量设备展示。</p>
<div class="gal" data-scene-gallery>${gal}</div>

</div>
${FOOTER.footer()}



</body></html>`

  // 语言下拉放进头部导航；body 标记标题词条
  let out = page
    .replace('<body>', '<body data-title-key="page.title.about">')

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('Vary', 'Cookie')
  res.status(200).send(out)
  return true
}

module.exports = async function handler(req, res) {
  if(req.query?.view==='admin')return require('./_lib/admin-page')(req,res)
  if ((req.method === "GET" || req.method === "HEAD") && require("./_lib/public-page").prepare(req,res)) return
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
  if (req.method === 'GET' && q0.lang === 'en' && !q0.json && !q0.img && ['about','service','news'].includes(q0.page)) return require('./_lib/english')(req,res,head,BASE)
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
  const grouped = groupAll(data)
  const en = q.lang === 'en'
  const lang = en ? 'en' : 'zh'
  const prefix = en ? '/en' : ''

  // ---------- JSON 模式（首页内嵌用） ----------
  if (q.json === '1' || q.json === '') {
    const lang = normLang(q.lang)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')

    if (q.catalog === '1') {
      return res.status(200).send(JSON.stringify({ items: await catalogItems(data,lang) }))
    }
    if (q.brand) {
      const items = grouped.get(String(q.brand)) || []
      return res.status(200).send(JSON.stringify({
        brand: q.brand,
        label: brandLabel(String(q.brand),lang),
        count: items.length,
        items: await catalogItems(items,lang),
      }))
    }

    return res.status(200).send(JSON.stringify({
      total: data.length,
      models: data.length,
      codes: codeCount(data),
      brandCount: grouped.size,
      brands: Array.from(grouped.entries()).map(([key, items]) => ({
        brand: key, label: brandLabel(key,req.publicLang || lang), slug: slugOf(key), count: items.length,
      })),
    }))
  }

  const viewer = await currentUser(req).catch(() => null)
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
        res.setHeader('Location',require('../languages').link('/parts/'+targetSlug+'/'+(page===1?'':'page'+page+'/'),req.publicLang))
        res.setHeader('Cache-Control', 'public, max-age=3600')
        return res.end(`Redirecting to /parts/${targetSlug}/`)
      }
      // 既不是现有品牌，也不是可归并的旧分类 -> 404（避免软 404 浪费 Google 抓取预算）
      if (!found) {
        res.statusCode = 404
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        return catalogError(res,en,'This category is unavailable.','该品牌分类不存在或已合并。')
      }
      key = found
    }
    const items = grouped.get(key) || []
    const page = Math.max(1, parseInt(q.page || '1', 10) || 1)
    const pages = Math.max(1, Math.ceil(items.length / PER))
    // 超出范围的页码返回 404，避免被 Google 判定为“软 404”。
    if (page > pages) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45')
      return catalogError(res,en,'No such catalog page.','该分页不存在。')
    }
    const slug = slugOf(key)
    const label = brandLabel(key,req.publicLang || lang)
    const base = prefix + '/parts/' + slug + '/'
    const href = i => base + (i === 1 ? '' : 'page' + i + '/')
    const pager = Array.from({ length: pages }, (_, i) => i + 1 === page ? '<span class="cur">' + page + '</span>' : '<a href="' + href(i+1) + '">' + (i+1) + '</a>').join('')
    let hasReviewedApplication = false
    const rows = items.slice((page - 1) * PER, page * PER).map(d => {
      const item = product(d, req.publicLang || lang)
      const focus = buyerSearch.application(d, item, req.publicLang || lang)
      if (focus) hasReviewedApplication = true
      return `<a class="sku" href="${prefix}/oe/${encodeURIComponent(item.slug)}/">
        ${item.img ? `<img loading="lazy" alt="" src="${esc(item.img)}">` : ''}
        <strong translate="no">${buyerSearch.primary(d) ? esc(d.oe)+" · " : ""}${esc(item.displayModel || item.oe)}</strong>${focus ? ' <span translate="no">' + esc(focus.phrase) + '</span>' : ''}
        <span translate="no" title="${esc(item.oes.join(' · '))}">${buyerSearch.primary(d)?'OE ':''}${esc(item.oes.slice(0,3).join(' · '))}</span>
        <small translate="no" title="${esc(item.models.join(' · '))}">${esc(item.models.slice(0,2).join(' · '))}</small>${item.note ? '<small translate="no">'+esc(item.note)+'</small>' : ''}</a>`
    }).join('')
    const title = req.publicLang==='ru' ? (key==='印尼市场' ? 'Масляные насосы для рынка Индонезии' : 'Масляные насосы · '+label) : en ? label + ' oil pumps' : label + '机油泵'
    const desc = en ? items.length + ' models · Check OE references and vehicle applications' : '共 ' + items.length + ' 个产品型号 · 可核对 OE 号和适配车型'
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'private, no-store')
    return res.status(200).send(head(title + ' | BYWOP', desc, BASE + href(page), '', viewer, null, lang, hasReviewedApplication) +
      `<main class="wrap catalog-wrap"><a href="${prefix}/parts/">← ${en ? 'All brands' : '全部品牌'}</a><h1>${esc(title)}</h1><p class="lead">${desc}</p>
      ${filterForm(en, key)}<div id="catalogDefault"><div class="sku-grid">${rows}</div><div class="pager">${pager}</div></div></main>${FOOTER.footer(lang)}</body></html>`)
  }

  const title = en ? 'Oil pumps by brand' : '按品牌选购机油泵'
  const desc = en ? `${data.length} product models · ${fmtNum(codeCount(data))} OE numbers · ${grouped.size} categories` :
    `${data.length} 个产品型号 · ${fmtNum(codeCount(data))} 个独立 OE 号 · ${grouped.size} 个分类`
  const groups = Array.from(grouped, ([key, items]) => ({
    url: prefix + '/parts/' + slugOf(key) + '/', label: brandLabel(key,req.publicLang || lang), count: items.length
  }))
  const cards = groups.map(g => `<a class="brand-card" href="${g.url}"><strong>${esc(g.label)}</strong><span>${g.count} ${en ? 'models' : '款'} ↗</span></a>`).join('')
  const listLd = JSON.stringify({
    '@context':'https://schema.org', '@type':'ItemList', name:title, numberOfItems: groups.length,
    itemListElement:groups.map((g,i) => ({'@type':'ListItem',position:i+1,name:g.label,url:BASE+g.url}))
  }).replace(/</g, '\\u003c')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'private, no-store')
  return res.status(200).send(head(title+' | BYWOP',desc,BASE+prefix+'/parts/',`<script type="application/ld+json">${listLd}</script>`,viewer,null,lang,true) +
    `<main class="wrap catalog-wrap"><h1>${title}</h1><p class="lead">${desc}</p>
    ${filterForm(en,'')}<div id="catalogDefault" class="brand-grid">${cards}</div></main>${FOOTER.footer(lang)}</body></html>`)
}

function catalogError(res,en,message,cn) {
  const lang=en?'en':'zh', title=en?'Page not found':'页面不存在'
  const body=en?message:cn,href=(en?'/en':'')+'/parts/'
  return res.status(404).send(head(title+' | BYWOP',body,BASE+href,'<meta name="robots" content="noindex,follow">',null,null,lang)+
    '<main class="wrap"><h1>'+title+'</h1><p class="lead">'+body+'</p><a href="'+href+'">← '+(en?'All brands':'全部品牌')+'</a></main>'+FOOTER.footer(lang)+'</body></html>')
}

function filterForm(en, key) {
  const examples = en ? ['OE number or BYWOP model','Vehicle, e.g. Astra','Engine code, year or displacement'] : ['OE 号或 BYWOP 型号','车型，如 Astra','发动机代号、年款或排量']
  return `<form class="catalog-filter" data-brand="${esc(key)}" role="search">
    ${examples.map((s,i) => `<input type="search" name="f${i}" placeholder="${s}" aria-label="${s}" maxlength="80">`).join('')}
    <button type="reset">${en ? 'Clear' : '重置'}</button></form>
    <div class="catalog-tools"><a href="/batch.html?lang=${en?'en':'zh'}">${en?'Batch OE lookup':'批量 OE 查询'} ↗</a>
    <a href="/quote.html?lang=${en?'en':'zh'}">${en?'Quote list':'询价清单'} →</a></div>
    <p id="catalogStatus" aria-live="polite"></p><div class="sku-grid" id="catalogResults"></div>`
}
