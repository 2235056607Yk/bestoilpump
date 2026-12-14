// OE 详情页 / 列表页（服务端渲染，供 Google 抓取）
// /oe/:slug           -> ?slug=xxx&lang=zh
// /en/oe/:slug        -> ?slug=xxx&lang=en
// /oe/、/oe/page2/    -> ?list=1&lang=zh&page=2
const { getData } = require('./_lib/oedata');
const crossLib = require('./_lib/cross');
const FOOTER = require('./_lib/footer');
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
body{font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;max-width:880px;margin:0 auto;padding:0 16px 60px;color:#e6edfb;line-height:1.75;background:#0d1220}
a{color:#8fc0ff;text-decoration:none}
header{padding:14px 0 12px;border-bottom:1px solid #24304f;margin-bottom:20px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
header a{color:#cfe0ff;text-decoration:none;font-size:14px}
header a:hover{color:#fff}
.navauth{margin-left:auto;display:inline-flex;align-items:center;gap:8px}
.navauth .who{color:#a9bcdd;font-size:13px;white-space:nowrap}
.navauth .nbtn{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:8px;border:1px solid #2d3d61;background:#22304e;color:#cfe0ff;font-size:13px;cursor:pointer;text-decoration:none;font-family:inherit}
.navauth .nbtn:hover{background:#2a3c62;color:#fff}
h1{font-size:23px;margin:16px 0 12px;line-height:1.45;color:#e6edfb}
.crumb{font-size:13px;color:#8fa3c8}.crumb a{color:#8fc0ff;text-decoration:none}
.card{background:#151d33;border:1px solid #24304f;border-radius:12px;padding:16px 18px;margin:16px 0}
table{border-collapse:collapse;width:100%;font-size:15px}
th,td{border-bottom:1px solid #24304f;padding:9px 8px;text-align:left;vertical-align:top;color:#e6edfb}
th{width:120px;color:#a9bcdd;font-weight:600;background:#131b2e}
ul.fit{margin:6px 0 0;padding-left:20px}ul.fit li{margin:3px 0;color:#dbe6f7}
.note{font-size:13px;color:#8fa3c8;margin-top:10px}
h2{font-size:17px;margin:22px 0 8px;color:#c9d7ee}
a.oelink{color:#8fc0ff;text-decoration:none;margin-right:6px}
.cross-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.cross-count{font-size:13px;color:#8fa3c8}
.cross-toggle{height:30px;padding:0 12px;border-radius:7px;border:1px solid #2d3d61;background:#131b2e;color:#cfe0ff;font-size:12.5px;cursor:pointer;font-family:inherit}
.cross-toggle:hover{border-color:#3d7bfd;color:#fff}
.cross-list{display:flex;flex-wrap:wrap;gap:6px}
.cross-extra{display:flex;flex-wrap:wrap;gap:6px;width:100%}
.cross-extra[hidden]{display:none !important}
.cross-code{font-size:13px;padding:4px 9px;border-radius:7px;background:#131b2e;border:1px solid #24304f;color:#cfe0ff;text-decoration:none;white-space:nowrap}
a.cross-code:hover{border-color:#3d7bfd;color:#fff;background:#1b2a45}
input[type=search]{padding:9px 12px;border:1px solid #cfd8e6;border-radius:8px;min-width:240px}
button{padding:9px 16px;border:0;border-radius:8px;background:#3d7bfd;color:#fff;cursor:pointer}
.list{width:100%;border-collapse:collapse;background:#151d33;border:1px solid #24304f;font-size:14px}
.list th,.list td{padding:8px 10px;border-bottom:1px solid #24304f;text-align:left;color:#e6edfb}
.list th{background:#131b2e;color:#a9bcdd}
.list td a{color:#8fc0ff;text-decoration:none}
.pager{margin-top:16px;display:flex;gap:6px;flex-wrap:wrap;font-size:14px}
.pager a,.pager span{padding:6px 11px;border:1px solid #2d3d61;border-radius:7px;text-decoration:none;color:#cfe0ff;background:#131b2e}
.pager span.cur{background:#3d7bfd;border-color:#3d7bfd;color:#fff}
.tbl{overflow-x:auto;-webkit-overflow-scrolling:touch}
.oe-tools{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 18px}
.tool-btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;border-radius:9px;border:1px solid #2d3d61;background:#131b2e;color:#cfe0ff;font-size:13.5px;cursor:pointer;text-decoration:none}
.tool-btn:hover{background:#1b2a45;border-color:#3d7bfd}
.tool-btn.primary{background:#3d7bfd;border-color:#3d7bfd;color:#fff}
.tool-btn.wa{background:#16321f;border-color:#2c6b3f;color:#b7f0c9}
.tool-btn.wa:hover{background:#1c4028;border-color:#3c8f55}
.copy-toast{position:fixed;left:50%;bottom:36px;transform:translateX(-50%) translateY(20px);
  background:#1b2a45;border:1px solid #3d7bfd;color:#e6edfb;font-size:13.5px;padding:10px 20px;border-radius:10px;
  opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:99;box-shadow:0 10px 26px rgba(0,0,0,.45)}
.copy-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}@media (max-width:700px){header{padding:10px 12px;gap:10px}header a{font-size:13px}body{padding:0 12px 60px}h1{font-size:20px}
.tbl table{min-width:0 !important;width:100%}
.tbl thead{display:none}
.tbl tbody,.tbl tr{display:block}
.tbl tr{border-bottom:1px solid #24304f;padding:9px 2px}
.tbl td{display:block;border:0;padding:2px 8px;font-size:13px}
.tbl td:nth-child(1){font-size:14px;font-weight:600;padding-bottom:4px}
.tbl td:nth-child(2),.tbl td:nth-child(3){display:inline-block;width:auto;color:#9fb3d1}
.tbl td:nth-child(2)::after{content:" · ";color:#5c6b85}
.tbl td:nth-child(4){color:#b9c9e2;font-size:12.5px;line-height:1.55;padding-top:5px;max-height:none;overflow:visible}
th,td{padding:7px 8px;font-size:12.5px;word-break:break-word}th{width:88px}.contact-card{max-width:200px;margin:22px auto 4px}}
.contact-card{background:#151d33;border:1px solid #24304f;border-radius:14px;padding:14px 14px 12px;text-align:center;max-width:230px;margin:26px auto 4px}
.contact-card .cc-title{font-size:14px;font-weight:700;color:#e6edfb;margin-bottom:2px}
.contact-card .cc-label{font-size:12px;color:#8fa3c8;margin-bottom:6px}
.contact-card .cc-phone{display:block;font-size:13px;font-weight:600;color:#8fc0ff;text-decoration:none;margin-bottom:10px;white-space:nowrap}
.contact-card .cc-phone:hover{text-decoration:underline}
.contact-card .cc-qr{display:inline-block;border-radius:10px;overflow:hidden;background:#fff;padding:4px;line-height:0}
.contact-card .cc-qr img{width:132px;height:132px;display:block;border-radius:6px}
.contact-card .cc-hint{font-size:11px;color:#7d90b2;margin-top:8px}
.site-footer{border-top:1px solid #24304f;margin-top:36px;padding:20px 0 30px;text-align:center;color:#8fa3c8;font-size:12.5px;line-height:1.9}
.site-footer strong{color:#c9d7ee;font-size:13.5px;display:block;margin-bottom:4px}
.site-footer a{color:#8fc0ff;text-decoration:none}
/* 宽屏：联系二维码固定在右侧栏，与数据卡片顶部对齐 */
@media (min-width:1100px){
  body{max-width:1240px;padding-right:300px;position:relative}
  .contact-card{position:absolute;top:214px;right:0;margin:0;width:230px;max-width:230px}
  .site-footer{margin-right:-300px}
}
/* 超宽屏：把二维码进一步推向右侧留白区（不产生横向滚动） */
@media (min-width:1560px){
  .contact-card{right:-150px}
}
@media (max-width:700px){
  .oe-tools{gap:8px}
  .tool-btn{height:44px;flex:1 0 46%;justify-content:center}
  .note{color:#8fa3c8}
  .list{border-color:#24304f}
}
`;


// 联系我们二维码卡片（与首页一致），服务端渲染，所有 OE 记录自动包含
function contactCard(en) {
  const title = en ? 'Contact us' : '联系我们';
  const label = en ? 'WhatsApp' : 'WhatsApp 联系人';
  const hint = en ? 'Scan to add on WhatsApp' : '扫码添加好友';
  return `<aside class="contact-card" aria-label="${title}">
  <div class="cc-title">${title}</div>
  <div class="cc-label">${label}</div>
  <a class="cc-phone" href="https://wa.me/8600000000000" target="_blank" rel="noopener">+86 000 0000 0000</a>
  <a class="cc-qr" href="/whatsapp-qr.png" target="_blank" rel="noopener" title="WhatsApp QR">
    <img src="/whatsapp-qr.png" alt="WhatsApp +86 000 0000 0000" width="132" height="132" loading="lazy">
  </a>
  <div class="cc-hint">${hint}</div>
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
  <a class="nf-logo" href="/"><img src="/logo-64.png" alt="${esc(siteName)}" width="28" height="28">${esc(siteName)}</a>
  <a class="nf-link" href="/oe/">${esc(en ? 'All OE Numbers' : 'OE 码总览')}</a>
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

  <aside class="contact-card">
    <div class="cc-title">${esc(en ? 'Contact us' : '联系我们')}</div>
    <div class="cc-label">${esc(en ? 'WhatsApp' : 'WhatsApp 联系人')}</div>
    <a class="cc-phone" href="https://wa.me/8600000000000" target="_blank" rel="noopener">+86 000 0000 0000</a>
    <a class="cc-qr" href="/whatsapp-qr.png" target="_blank" rel="noopener" title="WhatsApp QR">
      <img src="/whatsapp-qr.png" alt="WhatsApp +86 000 0000 0000" width="132" height="132" loading="lazy">
    </a>
    <div class="cc-hint">${esc(en ? 'Scan to add on WhatsApp' : '扫码添加好友')}</div>
  </aside>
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
body{margin:0;background:#0d1220;color:#e6edfb;font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;line-height:1.75}
a{color:#8fc0ff;text-decoration:none}
.nf-head{display:flex;align-items:center;gap:16px;padding:12px 20px;background:linear-gradient(180deg,#18213a,#141b30);border-bottom:1px solid #24304f;flex-wrap:wrap}
.nf-logo{display:flex;align-items:center;gap:8px;color:#e6edfb;font-weight:700;font-size:15px}
.nf-logo img{border-radius:7px;display:block}
.nf-link{font-size:13.5px;color:#cfe0ff}
.nf-wrap{max-width:760px;margin:0 auto;padding:44px 18px 70px;text-align:center}
.nf-code{font-size:76px;font-weight:800;letter-spacing:4px;color:#2c3f68;line-height:1}
h1{font-size:22px;margin:14px 0 8px}
.nf-sub{color:#8fa3c8;font-size:14px;margin:0 0 22px;word-break:break-all}
.nf-search{display:flex;gap:8px;max-width:520px;margin:0 auto 26px}
.nf-search input{flex:1;min-width:0;height:44px;padding:0 14px;border-radius:10px;border:1px solid #2b3a5e;background:#0e1526;color:#e6edfb;font-size:15px}
.nf-search button{height:44px;padding:0 22px;border:0;border-radius:10px;background:#3d7bfd;color:#fff;font-size:15px;cursor:pointer}
.nf-brands{background:#151d33;border:1px solid #24304f;border-radius:12px;padding:14px 16px;margin:0 auto 24px;text-align:left}
.nf-brands-t{font-size:13px;color:#8fa3c8;margin-bottom:8px}
.nf-brand-list{display:flex;flex-wrap:wrap;gap:8px}
.nf-brand{padding:7px 14px;border-radius:8px;border:1px solid #2d3d61;background:#131b2e;color:#cfe0ff;font-size:13.5px}
.contact-card{background:#151d33;border:1px solid #24304f;border-radius:14px;padding:14px 14px 12px;text-align:center;max-width:230px;margin:0 auto}
.contact-card .cc-title{font-size:14px;font-weight:700;color:#e6edfb;margin-bottom:2px}
.contact-card .cc-label{font-size:12px;color:#8fa3c8;margin-bottom:6px}
.contact-card .cc-phone{display:block;font-size:13px;font-weight:600;color:#8fc0ff;margin-bottom:10px;white-space:nowrap}
.contact-card .cc-qr{display:inline-block;border-radius:10px;overflow:hidden;background:#fff;padding:4px;line-height:0}
.contact-card .cc-qr img{width:132px;height:132px;display:block;border-radius:6px}
.contact-card .cc-hint{font-size:11px;color:#7d90b2;margin-top:8px}
@media (max-width:560px){.nf-code{font-size:60px}h1{font-size:19px}.nf-search{flex-direction:column}.nf-search button{width:100%}}
.site-footer{border-top:1px solid #24304f;margin-top:40px;padding:20px 0 30px;text-align:center;color:#8fa3c8;font-size:12.5px;line-height:1.9;max-width:760px;margin-left:auto;margin-right:auto}
.site-footer strong{color:#c9d7ee;font-size:13.5px;display:block;margin-bottom:4px}
.site-footer a{color:#8fc0ff;text-decoration:none}`;

// 统一页脚（公司信息）
function siteFooter(en) {
  return `${FOOTER.footer()}`;
}

function detailHtml(d, lang, crossCodesIn) {
  const en = lang === 'en';
  const oe = d.oe;
  const name = d.n || (en ? 'Oil pump' : '机油泵');
  const pos = d.p || '';
  const models = d.m || [];
  const h1 = en
    ? `OE Number ${oe} ${name}` + (pos ? ` (${pos})` : '')
    : `OE码 ${oe} ${name}` + (pos ? `（${pos}）` : '');
  const title = en
    ? `${oe} ${name} ${pos} Fits - ${SITE_EN} OE Parts Cross Reference`
    : `${oe} ${name} ${pos} 适配车型 - ${SITE}`;
  const desc = en
    ? `OE ${oe} ${name}${pos ? ', position: ' + pos : ''}. Fits: ${models.join('; ')}. Cross-reference by ${SITE_EN}.`
    : `OE码 ${oe}，配件名称：${name}${pos ? '，安装位置：' + pos : ''}。${models.map((m) => '适配' + m).join('；')}。${SITE} OE 适配查询。`;
  const waText = en
    ? `Hello, I would like to ask the price for OE number ${oe} (${name} ${pos}).`
    : `您好，我想询价 OE 码 ${oe}（${name}${pos ? ' ' + pos : ''}）。`;
  const waHref = `https://wa.me/8600000000000?text=${encodeURIComponent(waText)}`;
  const url = `${BASE}/${en ? 'en/' : ''}oe/${d.s}/`;
  const alt = `${BASE}/${en ? '' : 'en/'}oe/${d.s}/`;
  // 本站是配件资料展示与询盘联系站，不提供在线报价、交易或用户评价。
  // 用 WebPage + Thing 描述资料页，避免 Google Product rich result 要求 offers/review 的无效内容。
  const ld = {
    '@context': 'https://schema.org', '@type': 'WebPage',
    name: h1,
    description: desc,
    url: url,
    isPartOf: { '@type': 'WebSite', name: en ? SITE_EN : SITE, url: BASE + '/' },
    mainEntity: {
      '@type': 'Thing',
      name: name,
      identifier: oe,
      description: desc,
      additionalProperty: models.map((m) => ({ '@type': 'PropertyValue', name: en ? 'Fits' : '适配车型', value: m })),
    },
  };
  const fam = byKey.get(d.s.slice(0, 6)) || [];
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
    : `<p class="note" style="margin:0">${en ? 'No cross-reference numbers recorded for this OE yet.' : '该 OE 码暂无收录的交叉码。'}</p>`;
  const rows = en
    ? `<tr><th>OE Number</th><td><strong>${esc(oe)}</strong></td></tr>
<tr><th>Part Name</th><td>${esc(name)}</td></tr>
<tr><th>Position</th><td>${esc(pos || '—')}</td></tr>
<tr><th>Fits</th><td><ul class="fit">${models.map((m) => `<li>Fits ${esc(m)}</li>`).join('') || '—'}</ul></td></tr>`
    : `<tr><th>OE 码</th><td><strong>${esc(oe)}</strong></td></tr>
<tr><th>配件名称</th><td>${esc(name)}</td></tr>
<tr><th>安装位置</th><td>${esc(pos || '—')}</td></tr>
<tr><th>适配车型</th><td><ul class="fit">${models.map((m) => `<li>适配${esc(m)}</li>`).join('') || '—'}</ul></td></tr>`;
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
        { '@type': 'ListItem', position: 2, name: en ? 'OE list' : 'OE 码总览', item: BASE + (en ? '/en/oe/' : '/oe/') },
        { '@type': 'ListItem', position: 3, name: oe, item: url },
      ],
    })}</script>
<style>${CSS}
${FOOTER.CSS}</style></head><body>
<header>
  <a href="/">${esc(en ? SITE_EN : SITE)}</a>
  <a href="/${en ? 'en/' : ''}oe/">${esc(en ? 'All OE Numbers' : 'OE 码总览')}</a>
  <a href="/${en ? 'en/' : ''}about">${esc(en ? 'About us' : '关于缤元')}</a>
  <a href="/${en ? '' : 'en/'}oe/${esc(d.s)}/">${esc(en ? '中文' : 'English')}</a>
  <span class="navauth" id="navAuth"><a href="/login">${esc(en ? 'Log in' : '登录')}</a><a href="/register">${esc(en ? 'Sign up' : '注册')}</a></span>
</header>
<div class="crumb"><a href="/${en ? 'en/' : ''}oe/">${esc(en ? 'All OE Numbers' : 'OE 码总览')}</a> › ${esc(oe)}</div>
<h1>${esc(h1)}</h1>
<div class="oe-tools">
  <button type="button" class="tool-btn" data-copy="${esc(oe)}">${esc(en ? 'Copy OE number' : '复制 OE 码')}</button>
  <a class="tool-btn wa" href="${esc(waHref)}" target="_blank" rel="noopener">${esc(en ? 'Ask price on WhatsApp' : 'WhatsApp 询价')}</a>
</div>
<div class="card"><table>${rows}</table><div class="note">${note}</div></div>
<h2>${esc(en ? 'Cross-reference OE numbers' : '交叉码 / 可替换 OE')}</h2>
<div class="card">${crossBox}</div>
${contactCard(en)}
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
  const rows = chunk.map((d) => `<tr><td><a href="/${en ? 'en/' : ''}oe/${esc(d.s)}/">${esc(d.oe)}</a></td><td>${esc(d.n)}</td><td>${esc(d.p)}</td><td>${esc(en ? 'Fits ' : '适配')}${esc((d.m && d.m[0]) || '')}</td></tr>`).join('');
  let pager = '';
  for (let i = 1; i <= pages; i++) {
    const href = `/${en ? 'en/' : ''}oe/` + (i === 1 ? '' : `page${i}/`);
    pager += i === p ? `<span class="cur">${i}</span>` : `<a href="${href}">${i}</a>`;
  }
  const title = en ? `OE Numbers List - ${SITE_EN}` : `OE 码总览 - ${SITE}`;
  const h1 = en ? 'OE Numbers List' : 'OE 码总览';
  const canon = `${BASE}/${en ? 'en/' : ''}oe/` + (p === 1 ? '' : `page${p}/`);
  const th = en ? '<tr><th>OE Number</th><th>Part Name</th><th>Position</th><th>Fits</th></tr>'
                : '<tr><th>OE 码</th><th>配件名称</th><th>安装位置</th><th>适配车型</th></tr>';
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
<title>${esc(title)}</title>
<meta name="description" content="${en ? 'Browse all OE numbers with fitted models.' : '共 ' + total + ' 个 OE 编码，含配件名称、安装位置与适配车型。'}">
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
    name: d.oe + ' ' + (d.n || ''),
  })),
})}</script></head><body>
<header><a href="/">${esc(en ? SITE_EN : SITE)}</a>
<a href="/${en ? 'en/' : ''}oe/">${esc(en ? 'All OE Numbers' : 'OE 码总览')}</a>
<a href="/${en ? 'en/' : ''}about">${esc(en ? 'About us' : '关于缤元')}</a>
<a href="/${en ? '' : 'en/'}oe/">${esc(en ? '中文' : 'English')}</a>
<span class="navauth" id="navAuth"><a href="/login">${esc(en ? 'Log in' : '登录')}</a><a href="/register">${esc(en ? 'Sign up' : '注册')}</a></span></header>
<h1>${esc(h1)}</h1>
<p style="color:#6b7a90;font-size:13px">${en ? 'Total ' + total + ' OE numbers' : '共 ' + total + ' 个编码'}</p>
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
      byOeNorm.set(crossLib.norm(d.oe), d);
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



