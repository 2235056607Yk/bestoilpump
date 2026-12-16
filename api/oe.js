// OE 详情页 / 列表页（服务端渲染，供 Google 抓取）
// /oe/:slug           -> ?slug=xxx&lang=zh
// /en/oe/:slug        -> ?slug=xxx&lang=en
// /oe/、/oe/page2/    -> ?list=1&lang=zh&page=2
const { getData } = require('./_lib/oedata');
const { codeCount, product } = require('./_lib/catalog');
const crossLib = require('./_lib/cross');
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
const PER = 200;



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
<header class="nf-head">
  <a class="nf-logo" href="/"><img src="/brand-wordmark-light.png" alt="${esc(siteName)} BYWOP" width="120" height="24"></a>
  <a class="nf-link" href="/oe/">${esc(en ? 'Models & OE numbers' : '型号与 OE 码总览')}</a>
  <a class="nf-link" href="/parts/">${esc(en ? 'All parts' : '全部配件')}</a>
</header>
<main class="nf-wrap">
  <div class="nf-code">404</div>
  <h1>${esc(en ? 'This OE number or page was not found' : '没有找到该 OE 码或页面')}</h1>
  <p class="nf-sub">${esc(slug ? (en ? 'Requested: ' : '你访问的是：') + '/' + slug : (en ? 'The link may be broken or the part has been merged.' : '链接可能已失效，或该编码已被合并。'))}</p>

  <form class="nf-search" action="/" method="get" role="search">
    <input type="search" name="q" placeholder="${esc(en ? 'Search OE number / model / oil pump' : '搜索 OE 码 / 车型 / 机油泵')}" aria-label="search">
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

function detailHtml(d, lang, crossCodesIn) {
  const en = lang === 'en';
  const model = d.model || d.oe || d.s;
  const oe = d.oe || model;
  const oes = (Array.isArray(d.oes) && d.oes.length) ? d.oes : (oe ? [oe] : []);
  const item = product(d, lang);
  const name = item.name || (en ? 'Oil pump' : '机油泵');
  const pos = item.position;
  const models = item.models;
  const images = [...new Set([item.img, ...(Array.isArray(d.imgs) ? d.imgs : [])].filter(src => typeof src === 'string' && src))];
  const img = images[0] || '';
  const quote = '/quote.html?' + new URLSearchParams({model, oe, lang});
  const favorite = '/account.html?' + new URLSearchParams({favorite:model, lang});
  const h1 = en
    ? `${model} · ${name}` + (pos ? ` (${pos})` : '')
    : `型号 ${model} ${name}` + (pos ? `（${pos}）` : '');
  const title = en
    ? `${model} ${name} | OE ${oe} | ${SITE_EN}`
    : `${model} ${name} ${pos} 适配车型 - ${SITE}`;
  const desc = en
    ? `Model ${model} ${name}${pos ? ', position: ' + pos : ''}. OE numbers: ${oes.join(', ')}. Fits: ${models.join('; ')}.`
    : `型号 ${model}，配件名称：${name}${pos ? '，安装位置：' + pos : ''}，OE 码：${oes.join('、')}。${models.map((m) => '适配' + m).join('；')}。${SITE} 机油泵适配查询。`;
  const waText = en
    ? `Hello, I would like to ask the price for model ${model} (${name}${pos ? ' ' + pos : ''}), OE ${oes.join(', ')}.`
    : `您好，我想询价 型号 ${model}（${name}${pos ? ' ' + pos : ''}），OE 码 ${oes.join('、')}。`;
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
      name: `${model} ${name}`,
      identifier: model,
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
    const hitRec = byOeNorm.get(crossLib.norm(c));
    return hitRec
      ? `<a class="cross-code" href="/${en ? 'en/' : ''}oe/${esc(hitRec.s)}/">${esc(c)}</a>`
      : `<span class="cross-code">${esc(c)}</span>`;
  });
  const CROSS_SHOW = 12;
  const crossFirst = crossItems.slice(0, CROSS_SHOW).join('');
  const crossRest = crossItems.slice(CROSS_SHOW).join('');
  const crossBox = crossCodes.length
    ? `<div class="cross-head">
    <span class="cross-count">${en ? crossCodes.length + ' interchangeable OE numbers' : '共 ' + crossCodes.length + ' 个可替换编码'}</span>
    ${crossRest ? `<button type="button" class="cross-toggle" id="crossToggle" aria-expanded="false">${en ? 'Show all' : '展开全部'} ▾</button>` : ''}
  </div>
  <div class="cross-list" id="crossList">${crossFirst}${crossRest ? `<div class="cross-extra" id="crossExtra" hidden>${crossRest}</div>` : ''}</div>`
    : '';
  const oeChips = oes.map((c) => `<span class="cross-code">${esc(c)}</span>`).join('');
  const rows = en
    ? `<tr><th>Model</th><td><strong>${esc(model)}</strong></td></tr>
<tr><th>OE numbers</th><td><div class="cross-list">${oeChips || '—'}</div></td></tr>
<tr><th>Part Name</th><td>${esc(name)}</td></tr>
${pos ? `<tr><th>Position</th><td>${esc(pos)}</td></tr>` : ''}
<tr><th>Fits</th><td><ul class="fit">${models.map((m) => `<li>${esc(m)}</li>`).join('') || '—'}</ul></td></tr>`
    : `<tr><th>型号</th><td><strong>${esc(model)}</strong></td></tr>
<tr><th>OE 码</th><td><div class="cross-list">${oeChips || '—'}</div></td></tr>
<tr><th>配件名称</th><td>${esc(name)}</td></tr>
${pos ? `<tr><th>安装位置</th><td>${esc(pos)}</td></tr>` : ''}
<tr><th>适配车型</th><td><ul class="fit">${models.map((m) => `<li>${esc(m)}</li>`).join('') || '—'}</ul></td></tr>`;
  const note = en
    ? `Cross-reference data provided by ${esc(SITE_EN)} for reference only. Verify by VIN or OEM EPC before ordering.`
    : `以上适配信息由 ${esc(SITE)} 整理，仅供参考；下单前请以实车 VIN 或原厂 EPC 复核。`;
  return `<!doctype html>
<html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" /><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc.slice(0, 160))}">
<link rel="canonical" href="${esc(url)}">
<link rel="alternate" hreflang="zh-CN" href="${esc(en ? alt : url)}">
<link rel="alternate" hreflang="en" href="${esc(en ? url : alt)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(h1)}">
<meta property="og:description" content="${esc(desc.slice(0, 160))}">
<meta property="og:url" content="${esc(url)}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: en ? SITE_EN : SITE, item: BASE + '/' },
        { '@type': 'ListItem', position: 2, name: en ? 'Models & OE numbers' : '型号与 OE 码总览', item: BASE + (en ? '/en/oe/' : '/oe/') },
        { '@type': 'ListItem', position: 3, name: oe, item: url },
      ],
    })}</script>
<style>${CSS}
${FOOTER.CSS}</style><link rel="stylesheet" href="/layout.css"><link rel="stylesheet" href="/site-motion.css"><link rel="stylesheet" href="/catalog.css"><script defer src="/catalog.js"></script><script defer src="/site-motion.js"></script></head><body class="detail-layout">
${NAV.header(en, '<span class="navauth" id="navAuth"><a href="/login">' + (en ? 'Log in' : '登录') + '</a><a href="/register">' + (en ? 'Sign up' : '注册') + '</a></span>', '/' + (en ? '' : 'en/') + 'oe/' + esc(d.s) + '/')}
<div class="crumb"><a href="/${en ? 'en/' : ''}oe/">${esc(en ? 'Models & OE numbers' : '型号与 OE 码总览')}</a> › ${esc(model)}</div>
<h1>${esc(h1)}</h1>
<div class="detail-wrap"><div class="card oe-card">
${img ? `<div class="gallery"><button type="button" class="oe-media" id="zoomPump" aria-label="${en?'Enlarge image':'放大产品图片'}"><img class="oe-img" src="${esc(img)}" alt="${esc(model)} ${esc(name)}" fetchpriority="high"><span>⤢</span></button>
${images.length > 1 ? '<div class="angles">' + images.map((src,i) => `<button type="button" data-angle="${esc(src)}" aria-pressed="${i===0}"><img alt="${esc(model)} · ${i+1}" src="${esc(src)}"></button>`).join('')+'</div>' : ''}
<dialog id="pumpPhoto"><form method="dialog"><button aria-label="${en?'Close':'关闭'}">×</button></form><img alt="${esc(model)}"></dialog></div>` : ''}
<div class="oe-info"><div class="oe-tools">
  <a class="tool-btn primary-quote" href="${esc(quote)}">${en?'Add to quote':'加入询价单'}</a>
  <a class="tool-btn" href="${esc(favorite)}">${en?'Save product':'收藏产品'}</a>
  <button type="button" class="tool-btn" id="printSheet">${en?'Print / Save PDF':'打印 / 保存 PDF'}</button>
  <button type="button" class="tool-btn" data-copy="${esc(model)}">${esc(en ? 'Copy model' : '复制型号')}</button>
  <button type="button" class="tool-btn" data-copy="${esc(oe)}">${esc(en ? 'Copy OE number' : '复制 OE 码')}</button>
  <a class="tool-btn wa" href="${esc(waHref)}" target="_blank" rel="noopener">${esc(en ? 'Ask price on WhatsApp' : 'WhatsApp 询价')}</a>
</div>
<table>${rows}</table><div class="note">${note}</div></div></div></div>
${crossCodes.length ? `<h2>${esc(en ? 'Cross-reference OE numbers' : '交叉码 / 可替换 OE')}</h2><div class="card">${crossBox}</div>` : ''}
<div class="print-contact">BYWOP · camilla@bywop.cn · ${esc(url)}</div>
${related.length ? `<section class="related"><h2>${en?'More models in this category':'同分类其他产品'}</h2><div class="sku-grid">${related.map(x => `<a class="sku" href="/${en?'en/':''}oe/${encodeURIComponent(x.s)}/"><img alt="" loading="lazy" src="${esc(x.img)}"><strong>${esc(x.model || x.oe)}</strong><span>OE ${esc(x.oe)}</span></a>`).join('')}</div></section>` : ''}
${siteFooter(en)}
<div class="copy-toast" id="cpToast">${esc(en ? 'OE number copied' : '已复制 OE 码')}</div>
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
      var done = function () { show(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallback(text); });
      } else { fallback(text); }
      function fallback(t) {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); show(); } catch (e) { window.prompt('Copy', t); }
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
    btn.textContent = open ? '\u6536\u8d77 \u25b4' : '\u5c55\u5f00\u5168\u90e8 \u25be';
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

function listHtml(lang, page) {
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
    const oes = (Array.isArray(d.oes) && d.oes.length) ? d.oes : (d.oe ? [d.oe] : []);
    const fits = (d.m || []).map((m) => translateModel(m, lang));
    return `<tr><td><a href="/${en ? 'en/' : ''}oe/${esc(d.s)}/">${esc(d.model || d.oe || d.s)}</a></td><td>${esc(oes.slice(0, 4).join(' / '))}${oes.length > 4 ? ' +' + (oes.length - 4) : ''}</td><td>${esc(fits.slice(0, 2).join('；'))}${fits.length > 2 ? ' …' : ''}</td></tr>`;
  }).join('');
  let pager = '';
  for (let i = 1; i <= pages; i++) {
    const href = `/${en ? 'en/' : ''}oe/` + (i === 1 ? '' : `page${i}/`);
    pager += i === p ? `<span class="cur">${i}</span>` : `<a href="${href}">${i}</a>`;
  }
  const title = en ? `Models & OE Numbers List - ${SITE_EN}` : `型号与 OE 码总览 - ${SITE}`;
  const h1 = en ? 'Models & OE Numbers List' : '型号与 OE 码总览';
  const canon = `${BASE}/${en ? 'en/' : ''}oe/` + (p === 1 ? '' : `page${p}/`);
  const th = en ? '<tr><th>Model</th><th>OE numbers</th><th>Fits</th></tr>'
                : '<tr><th>型号</th><th>OE 码</th><th>适配车型</th></tr>';
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
<title>${esc(title)}</title>
<meta name="description" content="${en ? 'Browse ' + total + ' oil pump models with OE numbers and fitted vehicles.' : '共 ' + total + ' 个型号、' + totalOe + ' 个 OE 编码，含产品图片、型号与适配车型。'}">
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
    name: (d.model || d.oe) + ' ' + (d.n || ''),
  })),
})}</script><link rel="stylesheet" href="/layout.css"><link rel="stylesheet" href="/site-motion.css"><link rel="stylesheet" href="/catalog.css"><script defer src="/catalog.js"></script><script defer src="/site-motion.js"></script></head><body>
${NAV.header(en, '<span class="navauth" id="navAuth"><a href="/login">' + (en ? 'Log in' : '登录') + '</a><a href="/register">' + (en ? 'Sign up' : '注册') + '</a></span>', (en ? '/oe/' : '/en/oe/') + (p > 1 ? 'page' + p + '/' : ''))}
<h1>${esc(h1)}</h1>
<p style="color:#8b8b94;font-size:13px">${en ? total + ' models · ' + totalOe + ' OE numbers' : '共 ' + total + ' 个型号 · ' + totalOe + ' 个 OE 编码'}</p>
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
  if (!data.length || now - dataAt > DATA_TTL) {
    data = await getData();
    dataAt = now;
    index = new Map();
    byKey = new Map();
    byOeNorm = new Map();
    for (const d of data) {
      index.set(d.s, d);
      const codes = (Array.isArray(d.oes) && d.oes.length) ? d.oes : (d.oe ? [d.oe] : []);
      for (const c of codes) byOeNorm.set(crossLib.norm(c), d);
      const k = d.s.slice(0, 6);
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(d);
    }
  }
  return data;
}

module.exports = async function handler(req, res) {
  await ensure();
  const q = req.query || {};
  const lang = (q.lang === 'en' || String(req.url || '').startsWith('/en/')) ? 'en' : 'zh';

  if (q.list === '1' || q.list === '') {
    const page = parseInt(q.page || '1', 10) || 1;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const html = listHtml(lang, page);
    if (!html) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400');
      res.status(404).send(notFoundHtml(`${lang === 'en' ? 'en/oe/page' : 'oe/page'}${page}`, lang));
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(html);
  }

  const slug = String(q.slug || '').trim();
  const d = index.get(slug);
  if (!d) {
    // 交叉码没有独立页面：用 301 永久跳到它对应的主 OE 页面。
    // 既让用户输任何编码都能打开，也把权重集中到主页面，避免上千个近重复页。
    try {
      const mains = await crossLib.matchesOf(slug);
      for (const m of mains) {
        const rec = byOeNorm.get(crossLib.norm(m.oe));
        if (rec && rec.s !== slug) {
          res.statusCode = 301;
          res.setHeader('Location', `${BASE}/${lang === 'en' ? 'en/' : ''}oe/${rec.s}/`);
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
          res.end();
          return;
        }
      }
    } catch (e) { /* 查不到就当普通 404 */ }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400');
    res.status(404).send(notFoundHtml(slug, lang));
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 详情页内容稳定：让 Vercel 边缘节点长期缓存，避免爬虫每次都打到冷启动函数（抓取超时是 Bing「已发现但未爬取」的主因）
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800');
  let crossCodes = [];
  try { crossCodes = await crossLib.crossOf(d.oe); } catch (e) { crossCodes = []; }
  res.status(200).send(detailHtml(d, lang, crossCodes));
};



