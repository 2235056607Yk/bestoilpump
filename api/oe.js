// OE 详情页 / 列表页（服务端渲染，供 Google 抓取）
// /oe/:slug           -> ?slug=xxx&lang=zh
// /en/oe/:slug        -> ?slug=xxx&lang=en
// /oe/、/oe/page2/    -> ?list=1&lang=zh&page=2
const { getData } = require('./_lib/oedata');
const { codeCount, product, codesOf, crossReferences, OE_PAGE_SIZE: PER } = require('./_lib/catalog');
const crossLib = require('./_lib/cross');
const { codeKey, refId } = require('../languages');
const buyerSearch = require('./_lib/buyer-search');
const FOOTER = require('./_lib/footer');
const NAV = require('./_lib/siteheader');
const { translatePart, translatePos, translateModel, norm: normLang } = require('./_lib/i18n');
let data = [];
let index = new Map();
let byKey = new Map();
let byOeNorm = new Map();
let dataAt = 0;
const DATA_TTL = 120 * 1000; // 新录入的 OE 最长 2 分钟内就能打开自己的详情页

const BASE = 'https://www.bestoilpump.com';
const SITE = '玉环缤元机械有限公司';
const SITE_EN = 'BYWOP';
const { applications, displayModel, missingFit, missingOE, checkNote } = require('./_lib/fitment');



function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const CSS = `*{box-sizing:border-box}
body{font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;max-width:880px;margin:0 auto;padding:0 16px 60px;color:#f2f2f3;line-height:1.75;background:#0b0b0c}
a{color:#ff7183;text-decoration:none}
header{padding:14px 0 12px;border-bottom:1px solid #2a2a30;margin-bottom:20px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
header a{color:#f2f2f3;text-decoration:none;font-size:14px}
header a:hover{color:#fff}
.navauth{margin-left:auto;display:inline-flex;align-items:center;gap:8px}
.navauth .who{color:#b9b9c2;font-size:13px;white-space:nowrap}
.navauth .nbtn{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:8px;border:1px solid #33333a;background:#1e1e22;color:#f2f2f3;font-size:13px;cursor:pointer;text-decoration:none;font-family:inherit}
.navauth .nbtn:hover{background:#2a2a30;color:#fff}
h1{font-size:23px;margin:16px 0 12px;line-height:1.45;color:#f2f2f3}
.oe-media{background:#fff;border-radius:12px;padding:16px;margin:0 0 14px;height:clamp(280px, 36vw, 460px);display:flex;align-items:center;justify-content:center;overflow:hidden}
.oe-media img{display:block;width:100%;height:100%;object-fit:contain;margin:0 auto;border-radius:8px}
.crumb{font-size:13px;color:#9d9da6}.crumb a{color:#ff7183;text-decoration:none}
.card{background:#141416;border:1px solid #2a2a30;border-radius:12px;padding:16px 18px;margin:16px 0}
table{border-collapse:collapse;width:100%;font-size:15px}
th,td{border-bottom:1px solid #2a2a30;padding:9px 8px;text-align:left;vertical-align:top;color:#f2f2f3}
th{width:120px;color:#b9b9c2;font-weight:600;background:#101012}
ul.fit{margin:6px 0 0;padding-left:20px}ul.fit li{margin:3px 0;color:#e6e6ea}
.note{font-size:13px;color:#9d9da6;margin-top:10px}
h2{font-size:17px;margin:22px 0 8px;color:#d5d5dd}
a.oelink{color:#ff7183;text-decoration:none;margin-right:6px}
.cross-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.cross-count{font-size:13px;color:#9d9da6}
.cross-toggle{height:30px;padding:0 12px;border-radius:7px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:12.5px;cursor:pointer;font-family:inherit}
.cross-toggle:hover{border-color:#e11d48;color:#fff}
.cross-list{display:flex;flex-wrap:wrap;gap:6px}
.cross-extra{display:flex;flex-wrap:wrap;gap:6px;width:100%}
.cross-extra[hidden]{display:none !important}
.cross-code{font-size:13px;padding:4px 9px;border-radius:7px;background:#101012;border:1px solid #2a2a30;color:#f2f2f3;text-decoration:none;white-space:nowrap}
.ref-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;scroll-margin-top:110px}
.ref-row:target .cross-code{background:#ffe7a2;color:#291e05;border-color:#e5bb42;outline:2px solid #f5c955}
.ref-row small{color:#cecfd7;font-size:12px}
.ref-links a{display:inline-block;white-space:nowrap;padding:3px 0;text-decoration:underline;text-underline-offset:3px}
.ref-links a:hover,.ref-links a:focus{color:#fff}
a.cross-code:hover{border-color:#e11d48;color:#fff;background:#1a1a1e}
input[type=search]{padding:9px 12px;border:1px solid #d5d5dd;border-radius:8px;min-width:240px}
button{padding:9px 16px;border:0;border-radius:8px;background:#e11d48;color:#fff;cursor:pointer}
.list{width:100%;border-collapse:collapse;background:#141416;border:1px solid #2a2a30;font-size:14px}
.list th,.list td{padding:8px 10px;border-bottom:1px solid #2a2a30;text-align:left;color:#f2f2f3}
.list th{background:#101012;color:#b9b9c2}
.list td a{color:#ff7183;text-decoration:none}
.pager{margin-top:16px;display:flex;gap:6px;flex-wrap:wrap;font-size:14px}
.pager a,.pager span{padding:6px 11px;border:1px solid #33333a;border-radius:7px;text-decoration:none;color:#f2f2f3;background:#101012}
.pager span.cur{background:#e11d48;border-color:#e11d48;color:#fff}
.tbl{overflow-x:auto;-webkit-overflow-scrolling:touch}
.oe-tools{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 18px}
.tool-btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;border-radius:9px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:13.5px;cursor:pointer;text-decoration:none}
.tool-btn:hover{background:#1a1a1e;border-color:#e11d48}
.tool-btn.primary{background:#e11d48;border-color:#e11d48;color:#fff}
.tool-btn.wa{background:#16321f;border-color:#2c6b3f;color:#9be8b3}
.tool-btn.wa:hover{background:#1c4028;border-color:#3c8f55}
.copy-toast{position:fixed;left:50%;bottom:36px;transform:translateX(-50%) translateY(20px);
  background:#1a1a1e;border:1px solid #e11d48;color:#f2f2f3;font-size:13.5px;padding:10px 20px;border-radius:10px;
  opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:99;box-shadow:0 10px 26px rgba(0,0,0,.45)}
.copy-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}@media (max-width:700px){header{padding:10px 12px;gap:10px}header a{font-size:13px}body{padding:0 12px 60px}h1{font-size:20px}
.tbl table{min-width:0 !important;width:100%}
.tbl thead{display:none}
.tbl tbody,.tbl tr{display:block}
.tbl tr{border-bottom:1px solid #2a2a30;padding:9px 2px}
.tbl td{display:block;border:0;padding:2px 8px;font-size:13px}
.tbl td:nth-child(1){font-size:14px;font-weight:600;padding-bottom:4px}
.tbl td:nth-child(2),.tbl td:nth-child(3){display:inline-block;width:auto;color:#b9b9c2}
.tbl td:nth-child(2)::after{content:" · ";color:#8b8b94}
.tbl td:nth-child(4){color:#b9b9c2;font-size:12.5px;line-height:1.55;padding-top:5px;max-height:none;overflow:visible}
th,td{padding:7px 8px;font-size:12.5px;word-break:break-word}th{width:88px}.contact-card{max-width:200px;margin:22px auto 4px}}
.contact-card{background:#141416;border:1px solid #2a2a30;border-radius:14px;padding:14px 14px 12px;text-align:center;max-width:230px;margin:26px auto 4px}
.contact-card .cc-title{font-size:14px;font-weight:700;color:#f2f2f3;margin-bottom:2px}
.contact-card .cc-label{font-size:12px;color:#9d9da6;margin-bottom:6px}
.contact-card .cc-phone{display:block;font-size:13px;font-weight:600;color:#ff7183;text-decoration:none;margin-bottom:10px;white-space:nowrap}
.contact-card .cc-phone:hover{text-decoration:underline}
.contact-card .cc-qr{display:inline-block;border-radius:10px;overflow:hidden;background:#fff;padding:4px;line-height:0}
.contact-card .cc-qr img{width:132px;height:132px;display:block;border-radius:6px}
.contact-card .cc-hint{font-size:11px;color:#8b8b94;margin-top:8px}
.contact-card .cc-qrs{display:flex;gap:8px;justify-content:center;margin-top:8px}
.contact-card .cc-qrs .cc-qr img{width:84px;height:84px}
.site-footer{border-top:1px solid #2a2a30;margin-top:36px;padding:20px 0 30px;text-align:center;color:#9d9da6;font-size:12.5px;line-height:1.9}
.site-footer strong{color:#d5d5dd;font-size:13.5px;display:block;margin-bottom:4px}
.site-footer a{color:#ff7183;text-decoration:none}
@media (max-width:700px){
  .oe-tools{gap:8px}
  .tool-btn{height:44px;flex:1 0 46%;justify-content:center}
  .note{color:#9d9da6}
  .list{border-color:#2a2a30}
}
/* 页尾铺满视口宽度（与首页页尾一致） */
footer.zlf{margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw)}
`;


// 联系卡片（外贸经理 / 业务经理 / 邮箱 / WhatsApp + 微信二维码），服务端渲染，所有 OE 记录自动包含
function contactCard(en) {
  const title = en ? 'Contact us' : '联系我们';
  const lblExport = en ? 'Export Manager' : '外贸经理';
  const lblSales = en ? 'Sales Manager' : '业务经理';
  const mail = 'camilla@bywop.cn';
  return `<aside class="contact-card" aria-label="${title}">
  <div class="cc-title">${title}</div>
  <div class="cc-label">${lblExport}</div>
  <a class="cc-phone" href="tel:+8613656694057">+86 136 5669 4057</a>
  <div class="cc-label">${lblSales}</div>
  <a class="cc-phone" href="tel:+8613656576669">+86 136 5657 6669</a>
  <a class="cc-phone" href="mailto:${mail}">${en ? 'Email: ' : '邮箱：'}${mail}</a>
  <div class="cc-qrs">
    <a class="cc-qr" href="/whatsapp-qr.png" target="_blank" rel="noopener" title="WhatsApp"><img src="/whatsapp-qr.png" alt="WhatsApp QR" width="84" height="84" loading="lazy"></a>
    <a class="cc-qr" href="/wechat-qr.png" target="_blank" rel="noopener" title="WeChat"><img src="/wechat-qr.png" alt="WeChat QR" width="84" height="84" loading="lazy"></a>
  </div>
  <div class="cc-hint">WhatsApp / WeChat</div>
</aside>`;
}


// 与首页一致的深色 404 页面
function notFoundHtml(slug, lang) {
  const en = lang === 'en';
  const siteName = en ? SITE_EN : SITE;
  // 热门品牌（按记录数取前 8）
  const counts = new Map();
  for (const d of data) {
    const k = (d.m && d.m[0]) ? String(d.m[0]).trim() : '';
    const key = (k.match(/^[\u4e00-\u9fa5]+/) || k.match(/^[A-Za-z]+/) || [k])[0];
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const brandLinks = top.map(([b]) => `<a class="nf-brand" href="/parts/">${esc(b)}</a>`).join('');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
<title>${esc(en ? 'Page not found' : '页面不存在')} - ${esc(siteName)}</title>
<meta name="robots" content="noindex,follow">
<style>${NOTFOUND_CSS}</style></head><body>
${NAV.header(en)}
<main class="nf-wrap">
  <div class="nf-code">404</div>
  <h1>${esc(en ? 'This OE number or page was not found' : '没有找到该 OE 号或页面')}</h1>
  <p class="nf-sub">${esc(slug ? (en ? 'Requested: ' : '你访问的是：') + '/' + slug : (en ? 'The link may be broken or the part has been merged.' : '链接可能已失效，或该编码已被合并。'))}</p>

  <form class="nf-search" action="/" method="get" role="search">
    <input type="search" name="q" placeholder="${esc(en ? 'Search by OE number, model or part name' : '搜索 OE 号 / 车型 / 机油泵')}" aria-label="search">
    <button type="submit">${esc(en ? 'Search' : '搜索')}</button>
  </form>

  <div class="nf-brands">
    <div class="nf-brands-t">${esc(en ? 'Browse by brand' : '按品牌浏览')}</div>
    <div class="nf-brand-list">${brandLinks}</div>
  </div>
</main>
${siteFooter(en)}
<script>
(function(){
  var box = document.getElementById('navAuth');
  if (!box || !window.fetch) return;
  fetch('/api/parts?who=1', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (u) {
      if (!u || !u.username) return;
      var h = '<span class="who">' + u.username + ' \u00b7 ' + (u.roleLabel || u.role) + '</span>';
      if (u.staff) h += '<a class="nbtn" href="/admin">\u540e\u53f0</a>';
      h += '<button class="nbtn" type="button" id="navLogout">\u9000\u51fa</button>';
      box.innerHTML = h;
      var b = document.getElementById('navLogout');
      if (b) b.addEventListener('click', function () {
        b.disabled = true;
        fetch('/api/logout', { method: 'POST', credentials: 'same-origin' })
          .then(function () { location.reload(); }, function () { b.disabled = false; });
      });
    })
    .catch(function () {});
})();
</script>
</body></html>`;
}

const NOTFOUND_CSS = `*{box-sizing:border-box}
body{margin:0;background:#0b0b0c;color:#f2f2f3;font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;line-height:1.75}
a{color:#ff7183;text-decoration:none}
.nf-head{display:flex;align-items:center;gap:16px;padding:12px 20px;background:linear-gradient(180deg,#141416,#101012);border-bottom:1px solid #2a2a30;flex-wrap:wrap}
.nf-logo{display:flex;align-items:center;gap:8px;color:#f2f2f3;font-weight:700;font-size:15px}
.nf-logo img{border-radius:7px;display:block}
.nf-link{font-size:13.5px;color:#f2f2f3}
.nf-wrap{max-width:760px;margin:0 auto;padding:44px 18px 70px;text-align:center}
.nf-code{font-size:76px;font-weight:800;letter-spacing:4px;color:#2a2a30;line-height:1}
h1{font-size:22px;margin:14px 0 8px}
.nf-sub{color:#9d9da6;font-size:14px;margin:0 0 22px;word-break:break-all}
.nf-search{display:flex;gap:8px;max-width:520px;margin:0 auto 26px}
.nf-search input{flex:1;min-width:0;height:44px;padding:0 14px;border-radius:10px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:15px}
.nf-search button{height:44px;padding:0 22px;border:0;border-radius:10px;background:#e11d48;color:#fff;font-size:15px;cursor:pointer}
.nf-brands{background:#141416;border:1px solid #2a2a30;border-radius:12px;padding:14px 16px;margin:0 auto 24px;text-align:left}
.nf-brands-t{font-size:13px;color:#9d9da6;margin-bottom:8px}
.nf-brand-list{display:flex;flex-wrap:wrap;gap:8px}
.nf-brand{padding:7px 14px;border-radius:8px;border:1px solid #33333a;background:#101012;color:#f2f2f3;font-size:13.5px}
.contact-card{background:#141416;border:1px solid #2a2a30;border-radius:14px;padding:14px 14px 12px;text-align:center;max-width:230px;margin:0 auto}
.contact-card .cc-title{font-size:14px;font-weight:700;color:#f2f2f3;margin-bottom:2px}
.contact-card .cc-label{font-size:12px;color:#9d9da6;margin-bottom:6px}
.contact-card .cc-phone{display:block;font-size:13px;font-weight:600;color:#ff7183;margin-bottom:10px;white-space:nowrap}
.contact-card .cc-qr{display:inline-block;border-radius:10px;overflow:hidden;background:#fff;padding:4px;line-height:0}
.contact-card .cc-qr img{width:132px;height:132px;display:block;border-radius:6px}
.contact-card .cc-hint{font-size:11px;color:#8b8b94;margin-top:8px}
.contact-card .cc-qrs{display:flex;gap:8px;justify-content:center;margin-top:8px}
.contact-card .cc-qrs .cc-qr img{width:84px;height:84px}
@media (max-width:560px){.nf-code{font-size:60px}h1{font-size:19px}.nf-search{flex-direction:column}.nf-search button{width:100%}}
.site-footer{border-top:1px solid #2a2a30;margin-top:40px;padding:20px 0 30px;text-align:center;color:#9d9da6;font-size:12.5px;line-height:1.9;max-width:760px;margin-left:auto;margin-right:auto}
.site-footer strong{color:#d5d5dd;font-size:13.5px;display:block;margin-bottom:4px}
.site-footer a{color:#ff7183;text-decoration:none}`;

// 统一页脚（公司信息）
function siteFooter(en) {
  return FOOTER.footer(en ? 'en' : 'zh');
}

function detailHtml(d, lang, crossCodesIn, market) {
  const en = lang === 'en';
  const id = d.model || d.oe || d.s;
  const model = displayModel(d,market) || id;
  const item = product(d, market);
  const oes = item.oes;
  const oe = d.oe || oes[0] || '';
  const name = item.name || (en ? 'Oil pump' : '机油泵');
  const pos = item.position;
  const models = item.models;
  const warning = d.model==='BY-1030' && d.m?.includes('SUPER 1.0 EFI/ GL 1.4 EFI//')
    ? { zh:'请提供 VIN 核对 SUPER 1.0 EFI 和 GL 1.4 EFI 的具体适配范围。',
        en:'Please provide the VIN to verify fitment for SUPER 1.0 EFI and GL 1.4 EFI.',
        es:'Indique el VIN para confirmar la compatibilidad con SUPER 1.0 EFI y GL 1.4 EFI.',
        ru:'Пришлите VIN, чтобы уточнить применяемость для версий Супер 1,0 EFI и GL 1,4 EFI.' }[market]
    : item.note;
  const images = [...new Set([item.img, ...(Array.isArray(d.imgs) ? d.imgs : [])].filter(src => typeof src === 'string' && src))];
  const img = images[0] || '';
  const quote = '/quote.html?' + new URLSearchParams({model:id, oe, lang});
  const favorite = '/account.html?' + new URLSearchParams({favorite:id, lang});
  const focus = buyerSearch.application(d, item, market);
  const pair = focus && buyerSearch.sharedGear(d, byOeNorm.get(codeKey(oe)) || [], market);
  const primary = buyerSearch.primary(d);
  const part = market === 'en' && name === 'Oil pump' ? 'Oil Pump' : name;
  const heading = [primary, part, pos].filter(Boolean).join(' ');
  const h1 = heading + ' · ' + model;
  const title = heading + ' | ' + model + ' | BYWOP';
  const labels = {
    zh:['型号','OE 号','适配车型'], en:['Model','OE numbers','Vehicle applications'],
    es:['Modelo','Números OE','Aplicaciones'], ru:['Модель','Номера OE','Применяемость']
  }[market];
  const pending = {zh:'主 OE 号待核实，请提供原件照片。',en:'Primary OE number unverified. Please send a photo of the original part.',es:'Número OE principal sin verificar. Envíe una foto de la pieza original.',ru:'Основной номер OE требует уточнения. Пришлите фотографию оригинальной детали.'}[market];
  const shared = primary && (byOeNorm.get(codeKey(primary)) || []).length > 1;
  const caution = shared ? {zh:'多款产品共用此编号，请核对车型、发动机和原件。',en:'Several models share this reference. Check the vehicle, engine and original pump.',es:'Varios modelos comparten esta referencia. Compare el vehículo, el motor y la bomba original.',ru:'Этому номеру соответствуют несколько моделей. Сверьте автомобиль, двигатель и оригинальный насос.'}[market] : '';
  const intro = [primary ? 'OE ' + primary : (oes.length ? pending : missingOE[market]), focus?.summary || [part, model, models.length ? labels[2] + ' · ' + models.slice(0,2).join(' / ') : missingFit[market]].join(' · '), caution].filter(Boolean).join(' — ');
  const desc = intro;
  const refLabel = {zh:'OE 与目录参考号',en:'OE & catalog references',es:'Números OE y referencias',ru:'Номера OE и каталожные номера'}[market];
  const greeting = {zh:'您好，请为以下型号报价',en:'Please quote the following model',es:'Solicito una cotización para el modelo',ru:'Прошу сообщить цену на модель'};
  const waText = (greeting[market]||greeting.en)+' '+model+(oes.length?' · OE '+oes.join(', '):'');
  const waHref = `https://wa.me/8613656694057?text=${encodeURIComponent(waText)}`;
  const url = `${BASE}/${en ? 'en/' : ''}oe/${d.s}/`;
  const alt = `${BASE}/${en ? '' : 'en/'}oe/${d.s}/`;
  const imageUrl = img ? (/^https?:/.test(img) ? img : BASE + img) : '';
  // 本站是配件资料展示与询盘联系站，不提供在线报价、交易或用户评价。
  // 用 WebPage + Thing 描述资料页，避免 Google Product rich result 要求 offers/review 的无效内容。
  const ld = {
    '@context': 'https://schema.org', '@type': 'WebPage',
    name: h1,
    description: desc,
    url: url,
    ...(imageUrl ? { primaryImageOfPage: imageUrl } : {}),
    isPartOf: { '@type': 'WebSite', name: en ? SITE_EN : SITE, url: BASE + '/' },
    mainEntity: {
      '@type': 'Thing',
      name: h1,
      identifier: primary ? [id, { '@type': 'PropertyValue', propertyID: 'OE', value: primary }] : id,
      ...(imageUrl ? { image: imageUrl } : {}),
      ...(oes.length ? { alternateName: oes } : {}),
      description: desc,
      additionalProperty: models.map((m) => ({ '@type': 'PropertyValue', name: en ? 'Fits' : '适配车型', value: m })),
    },
  };
  const related = d.brand ? data.filter(x => x.s !== d.s && x.brand === d.brand && x.img).slice(0, 3) : [];
  // 交叉码（可替换 OE）：本站有记录的可点击，没有的显示为纯文本
  const crossCodes = Array.isArray(crossCodesIn) ? crossCodesIn : [];
  const crossItems = crossCodes.map((c) => {
    const hits = byOeNorm.get(codeKey(c)) || [];
    if (hits.length > 1) return `<a class="cross-code" href="/?q=${encodeURIComponent(c)}">${esc(c)}</a>`;
    const hitRec = hits[0];
    return hitRec
      ? `<a class="cross-code" href="/${en ? 'en/' : ''}oe/${esc(hitRec.s)}/?ref=${encodeURIComponent(c)}">${esc(c)}</a>`
      : `<span class="cross-code">${esc(c)}</span>`;
  });
  const CROSS_SHOW = 12;
  const crossFirst = crossItems.slice(0, CROSS_SHOW).join('');
  const crossRest = crossItems.slice(CROSS_SHOW).join('');
  const crossBox = crossCodes.length
    ? `<div class="cross-head">
    <span class="cross-count">${en ? 'OE cross-references (' + crossCodes.length + ')' : '交叉参考编号（' + crossCodes.length + '）'}</span>
    ${crossRest ? `<button type="button" class="cross-toggle" id="crossToggle" aria-expanded="false">${en ? 'Show all' : '展开全部'} ▾</button>` : ''}
  </div>
  <div class="cross-list" id="crossList">${crossFirst}${crossRest ? `<div class="cross-extra" id="crossExtra" hidden>${crossRest}</div>` : ''}</div>`
    : '';
  const compare = {zh:'同号型号，需核对适配',en:'Also listed for · check fitment',es:'Otros modelos · verifique la aplicación',ru:'Другие модели с тем же номером — проверьте применяемость'}[market];
  const oeChips = oes.map(c => {
    const others = (byOeNorm.get(codeKey(c)) || []).filter(x => x.s !== d.s);
    const links = others.map(x => {
      const original = codesOf(x).find(code => codeKey(code) === codeKey(c));
      return `<a href="/oe/${esc(x.s)}/#${refId(original)}">${esc(displayModel(x,market) || x.s)}</a>`;
    }).join(' · ');
    const compact = codeKey(c);
    const variant = /[. -]/.test(c) && /^[A-Z0-9]+$/.test(compact) ? '<small>(' + esc(compact) + ')</small>' : '';
    return `<span class="ref-row" translate="no" id="${refId(c)}"><span class="cross-code">${esc(c)}</span>${variant}${links ? "<small>" + esc(compare) + " " + links + "</small>" : ""}</span>`;
  }).join('');
  const fitList = models.length ? '<ul class="fit">'+models.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>' : esc(missingFit[market]);
  const rows = en
    ? `<tr><th>Model</th><td><strong translate="no">${esc(model)}</strong></td></tr>
<tr><th>Fits</th><td>${fitList}</td></tr>
<tr><th>${esc(refLabel)}</th><td><div class="cross-list">${oeChips || esc(missingOE[market])}</div></td></tr>
<tr><th>Part Name</th><td>${esc(name)}</td></tr>
${pos ? `<tr><th>Position</th><td>${esc(pos)}</td></tr>` : ''}
`
    : `<tr><th>型号</th><td><strong>${esc(model)}</strong></td></tr>
<tr><th>适配车型</th><td>${fitList}</td></tr>
<tr><th>${esc(refLabel)}</th><td><div class="cross-list">${oeChips || esc(missingOE[market])}</div></td></tr>
<tr><th>配件名称</th><td>${esc(name)}</td></tr>
${pos ? `<tr><th>安装位置</th><td>${esc(pos)}</td></tr>` : ''}
`;
  const note = {
    zh:'适配信息仅供参考。下单前请用实车 VIN 或原厂电子零件目录（EPC）复核。',
    en:'Before ordering, confirm fitment using the VIN or the manufacturer’s electronic parts catalog (EPC).',
    es:'Antes de hacer el pedido, confirme la compatibilidad con el VIN o el catálogo electrónico de piezas del fabricante (EPC).',
    ru:'Перед заказом проверьте применяемость по VIN или электронному каталогу запчастей производителя автомобиля (EPC).'
  }[market];
  return `<!doctype html>
<html lang="${en ? 'en' : 'zh-CN'}"${!en ? ' data-catalog-lang="zh"' : ''}><head>
<meta charset="utf-8"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" /><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<link rel="alternate" hreflang="zh-CN" href="${esc(en ? alt : url)}">
<link rel="alternate" hreflang="en" href="${esc(en ? url : alt)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(h1)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: en ? SITE_EN : SITE, item: BASE + '/' },
        { '@type': 'ListItem', position: 2, name: en ? 'Models & OE numbers' : '型号与 OE 号总览', item: BASE + (en ? '/en/oe/' : '/oe/') },
        { '@type': 'ListItem', position: 3, name: h1, item: url },
      ],
    })}</script>
<style>${CSS}
${FOOTER.CSS}</style><link rel="stylesheet" href="/layout.css"><link rel="stylesheet" href="/site-motion.css"><link rel="stylesheet" href="/catalog.css"><script defer src="/catalog.js"></script><script defer src="/site-motion.js"></script></head><body class="detail-layout">
${NAV.header(en, '<span class="navauth" id="navAuth"><a href="/login">' + (en ? 'Log in' : '登录') + '</a><a href="/register">' + (en ? 'Sign up' : '注册') + '</a></span>', '/' + (en ? '' : 'en/') + 'oe/' + esc(d.s) + '/')}
<div class="crumb"><a href="/${en ? 'en/' : ''}oe/">${esc(en ? 'Models & OE numbers' : '型号与 OE 号总览')}</a> › ${esc(model)}</div>
<h1 translate="no">${market==='ru'?esc(heading)+' · <span class="ru-model">'+esc(model)+'</span>':esc(h1)}</h1>
${`<p class="application-summary" translate="no">${esc(intro)}${pair ? ' ' + esc(pair.text) + ' <a href="/oe/' + esc(pair.slug) + '/">' + esc(pair.linkLabel) + '</a>' + pair.end : ''}</p>`}
<div class="detail-wrap"><div class="card oe-card">
${img ? `<div class="gallery"><button type="button" class="oe-media" id="zoomPump" aria-label="${en?'Enlarge image':'放大产品图片'}"><img class="oe-img" src="${esc(img)}" alt="${esc(h1)}" fetchpriority="high"><span>⤢</span></button>
${images.length > 1 ? '<div class="angles">' + images.map((src,i) => `<button type="button" data-angle="${esc(src)}" aria-pressed="${i===0}"><img alt="${esc(model)} · ${i+1}" src="${esc(src)}"></button>`).join('')+'</div>' : ''}
<dialog id="pumpPhoto"><form method="dialog"><button aria-label="${en?'Close':'关闭'}">×</button></form><img alt="${esc(model)}"></dialog></div>` : ''}
<div class="oe-info"><div class="oe-tools">
  <a class="tool-btn primary-quote" href="${esc(quote)}">${en?'Add to quote':'加入询价单'}</a>
  <a class="tool-btn" href="${esc(favorite)}">${en?'Save product':'收藏产品'}</a>
  <button type="button" class="tool-btn" id="printSheet">${en?'Print / Save PDF':'打印 / 保存 PDF'}</button>
  <button type="button" class="tool-btn" data-copy-model data-copy="${esc(id)}">${esc(en ? 'Copy model' : '复制型号')}</button>
  ${oe ? `<button type="button" class="tool-btn" data-copy="${esc(oe)}">${esc(en ? 'Copy OE number' : '复制 OE 号')}</button>` : ""}
  <a class="tool-btn wa" href="${esc(waHref)}" target="_blank" rel="noopener">${esc(en ? 'Ask price on WhatsApp' : 'WhatsApp 询价')}</a>
</div>
<table>${rows}</table>${models.length && oes.length && warning ? '<p class="note" translate="no"><strong>'+esc(warning)+'</strong></p>' : ''}<div class="note" translate="no">${note}</div></div></div></div>
${crossCodes.length ? `<h2>${esc(en ? 'Cross-reference OE numbers' : 'OE 交叉参考号')}</h2><div class="card">${crossBox}</div>` : ''}
<div class="print-contact">BYWOP · camilla@bywop.cn · ${esc(url)}</div>
${related.length ? `<section class="related"><h2>${en?'More models in this category':'同分类其他产品'}</h2><div class="sku-grid">${related.map(x => `<a class="sku" href="/${en?'en/':''}oe/${encodeURIComponent(x.s)}/"><img alt="" loading="lazy" src="${esc(x.img)}"><strong>${esc(displayModel(x,market) || x.oe)}</strong><span>${buyerSearch.primary(x) ? 'OE '+esc(x.oe) : esc(x.oe)}</span></a>`).join('')}</div></section>` : ''}
${siteFooter(en)}
<div class="copy-toast" id="cpToast">${esc(en ? 'OE number copied' : '已复制 OE 号')}</div>
<script>
(function () {
  var toast = document.getElementById('cpToast');
  var timer = null;
  function show(msg) {
    if (!toast) return;
    if (msg) toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove('on'); }, 1800);
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy') || '';
      var done = function () { show(btn.hasAttribute('data-copy-model') ? window.bywopLabel('已复制型号','Model copied') : window.bywopLabel('已复制 OE 号','OE number copied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallback(text); });
      } else { fallback(text); }
      function fallback(t) {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { window.prompt(window.bywopLabel('复制','Copy'), t); }
        document.body.removeChild(ta);
      }
    });
  });
})();
</script>
<script>
(function(){
  // 交叉码展开 / 收起
  var btn = document.getElementById('crossToggle');
  var extra = document.getElementById('crossExtra');
  if (!btn || !extra) return;
  btn.addEventListener('click', function () {
    var open = extra.hidden;
    extra.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = window.bywopLabel(open?'收起 ▴':'展开全部 ▾',open?'Show less ▴':'Show all ▾');
  });
})();
</script>
<script>
(function(){
  var box = document.getElementById('navAuth');
  if (!box || !window.fetch) return;
  fetch('/api/parts?who=1', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (u) {
      if (!u || !u.username) return;
      var h = '<span class="who">' + u.username + ' \u00b7 ' + (u.roleLabel || u.role) + '</span>';
      if (u.staff) h += '<a class="nbtn" href="/admin">\u540e\u53f0</a>';
      h += '<button class="nbtn" type="button" id="navLogout">\u9000\u51fa</button>';
      box.innerHTML = h;
      var b = document.getElementById('navLogout');
      if (b) b.addEventListener('click', function () {
        b.disabled = true;
        fetch('/api/logout', { method: 'POST', credentials: 'same-origin' })
          .then(function () { location.reload(); }, function () { b.disabled = false; });
      });
    })
    .catch(function () {});
})();
</script>
</body></html>`;
}

function listHtml(lang, page, market) {
  const en = lang === 'en';
  const total = data.length;
  const pages = Math.max(1, Math.ceil(total / PER));
  // 超出范围的页码必须返回 404；过去会被夹到最后一页并返回 200，
  // 造成大量“软 404”，这是 Search Console 索引报告里红字严重问题的来源之一。
  if (page < 1 || page > pages) return null;
  const p = page;
  const chunk = data.slice((p - 1) * PER, p * PER);
  const totalOe = codeCount(data);
  const rows = chunk.map((d) => {
    const oes = codesOf(d);
    const refs = oes.map(c => `<a href="/oe/${esc(d.s)}/#${refId(c)}">${esc(c)}</a>`).join(" · ");
    const fits = applications(d, market);
    const warning = checkNote(d,market);
    return `<tr><td translate="no"><a href="/${en ? 'en/' : ''}oe/${esc(d.s)}/">${esc([buyerSearch.primary(d),displayModel(d,market) || d.s].filter(Boolean).join(" · "))}</a></td><td class="ref-links" translate="no">${refs || esc(missingOE[market])}</td><td translate="no">${esc([fits.join(en?"; ":"；")||missingFit[market],warning].filter(Boolean).join(" · "))}</td></tr>`;
  }).join('');
  let pager = '';
  for (let i = 1; i <= pages; i++) {
    const href = `/${en ? 'en/' : ''}oe/` + (i === 1 ? '' : `page${i}/`);
    pager += i === p ? `<span class="cur">${i}</span>` : `<a href="${href}">${i}</a>`;
  }
  const title = en ? `Oil pumps by model and OE number - ${SITE_EN}` : `型号与 OE 号总览 - ${SITE}`;
  const h1 = en ? 'Oil pumps by model and OE number' : '型号与 OE 号总览';
  const canon = `${BASE}/${en ? 'en/' : ''}oe/` + (p === 1 ? '' : `page${p}/`);
  const th = en ? '<tr><th>Model</th><th>OE numbers</th><th>Fits</th></tr>'
                : '<tr><th>型号</th><th>OE 号</th><th>适配车型</th></tr>';
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
<title>${esc(title)}</title>
<meta name="description" content="${en ? 'Browse ' + total + ' oil pump models, their OE numbers and compatible vehicles.' : '共 ' + total + ' 个型号、' + totalOe + ' 个 OE 号，含产品图片、型号与适配车型。'}">
<link rel="canonical" href="${esc(canon)}">
<link rel="alternate" hreflang="zh-CN" href="${BASE}/oe/">
<link rel="alternate" hreflang="en" href="${BASE}/en/oe/">
<style>${CSS}
${FOOTER.CSS}</style><script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: chunk.map((d, i) => ({
    '@type': 'ListItem', position: i + 1,
    url: BASE + (en ? '/en/oe/' : '/oe/') + d.s + '/',
    name: [buyerSearch.primary(d),displayModel(d,market)].filter(Boolean).join(' · ') + ' ' + translatePart(d.n, market),
  })),
})}</script><link rel="stylesheet" href="/layout.css"><link rel="stylesheet" href="/site-motion.css"><link rel="stylesheet" href="/catalog.css"><script defer src="/catalog.js"></script><script defer src="/site-motion.js"></script></head><body>
${NAV.header(en, '<span class="navauth" id="navAuth"><a href="/login">' + (en ? 'Log in' : '登录') + '</a><a href="/register">' + (en ? 'Sign up' : '注册') + '</a></span>', (en ? '/oe/' : '/en/oe/') + (p > 1 ? 'page' + p + '/' : ''))}
<h1>${esc(h1)}</h1>
<p style="color:#8b8b94;font-size:13px">${en ? total + ' models · ' + totalOe + ' OE numbers' : '共 ' + total + ' 个型号 · ' + totalOe + ' 个 OE 号'}</p>
<div class="tbl"><table class="list"><thead>${th}</thead><tbody>${rows}</tbody></table></div>
<div class="pager">${pager}</div>
${siteFooter(en)}<script>
(function(){
  var box = document.getElementById('navAuth');
  if (!box || !window.fetch) return;
  fetch('/api/parts?who=1', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (u) {
      if (!u || !u.username) return;
      var h = '<span class="who">' + u.username + ' \u00b7 ' + (u.roleLabel || u.role) + '</span>';
      if (u.staff) h += '<a class="nbtn" href="/admin">\u540e\u53f0</a>';
      h += '<button class="nbtn" type="button" id="navLogout">\u9000\u51fa</button>';
      box.innerHTML = h;
      var b = document.getElementById('navLogout');
      if (b) b.addEventListener('click', function () {
        b.disabled = true;
        fetch('/api/logout', { method: 'POST', credentials: 'same-origin' })
          .then(function () { location.reload(); }, function () { b.disabled = false; });
      });
    })
    .catch(function () {});
})();
</script>
</body></html>`;
}

async function ensure() {
  const now = Date.now();
  const current = await getData();
  if (current !== data || !data.length || now - dataAt > DATA_TTL) {
    data = current;
    dataAt = now;
    index = new Map();
    byKey = new Map();
    byOeNorm = new Map();
    for (const d of data) {
      index.set(d.s, d);
      const codes = codesOf(d);
      for (const key of new Set(codes.map(codeKey).filter(Boolean))) {
        if (!byOeNorm.has(key)) byOeNorm.set(key, []);
        byOeNorm.get(key).push(d);
      }
      const k = d.s.slice(0, 6);
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(d);
    }
  }
  return data;
}

module.exports = async function handler(req, res) {
  if (req.method === "GET" && require("./_lib/public-page").prepare(req,res)) return
  await ensure();
  const q = req.query || {};
  const lang = q.lang === 'en' ? 'en' : 'zh';

  if (q.list === '1' || q.list === '') {
    const page = parseInt(q.page || '1', 10) || 1;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const html = listHtml(lang, page, req.publicLang);
    if (!html) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45');
      res.status(404).send(notFoundHtml(`${lang === 'en' ? 'en/oe/page' : 'oe/page'}${page}`, lang));
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45');
    return res.status(200).send(html);
  }

  const slug = String(q.slug || '').trim();
  const d = index.get(slug);
  if (!d) {
    // Never resolve a shared number to whichever record was indexed last.
    try {
      const direct = byOeNorm.get(codeKey(slug));
      const hits = direct || [...new Set((await crossLib.matchesOf(slug))
        .flatMap(m => byOeNorm.get(codeKey(m.oe)) || []))];
      if (hits.length && /^[a-z0-9][a-z0-9 ._-]{0,79}$/i.test(slug)) {
        const code = encodeURIComponent(slug);
        const dest = hits.length > 1 ? '/?q='+code : '/oe/'+hits[0].s+'/?ref='+code;
        res.statusCode = hits.length > 1 ? 302 : 301;
        res.setHeader('Location', require('../languages').link(dest,req.publicLang,true));
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45');
        return res.end();
      }
    } catch (e) { /* 查不到就当普通 404 */ }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45');
    res.status(404).send(notFoundHtml(slug, lang));
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 详情页内容稳定：让 Vercel 边缘节点长期缓存，避免爬虫每次都打到冷启动函数（抓取超时是 Bing「已发现但未爬取」的主因）
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=45');
  let crossCodes = [];
  try { crossCodes = crossReferences(codesOf(d), await crossLib.map()); } catch (e) { crossCodes = []; }
  res.status(200).send(detailHtml(d, lang, crossCodes, req.publicLang));
};



