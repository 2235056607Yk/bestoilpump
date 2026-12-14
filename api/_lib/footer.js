'use strict'

// 全站统一页尾（参考同行四栏布局）
const SITE = '玉环缤元机械有限公司'
const LEGAL = '玉环缤元机械有限公司'
const ADDR = '玉环市坎门街道科技工业园区'
const USCC = '91331021062007128R'
const TEL = '+86 000 0000 0000'
const TEL_DIGITS = '8600000000000'
const TECH_PHONE = '13906544073'
const MAIL = 'sales@bestoilpump.com'
// 电话仍是占位号时不显示电话与 WhatsApp 入口，避免对外挂一个空号
const HAS_TEL = !/^\+86[\s0]+$/.test(TEL)

const NAV = [
  { label: 'OE 查询', href: '/app.html' },
  { label: '关于缤元', href: '/about' },
  { label: '服务中心', href: '/service' },
  { label: '企业新闻', href: '/news' },
]

const CSS = `
.zlf{background:#08080a;border-top:1px solid #26262b;color:#a9b8d0;font-size:13px;line-height:1.8;margin-top:34px}
.zlf *{box-sizing:border-box}
.zlf .zlf-wrap{max-width:1180px;margin:0 auto;padding:34px 20px 0;display:flex;gap:34px;flex-wrap:wrap}
.zlf .zlf-left{flex:1 1 320px;min-width:260px}
.zlf .zlf-brand{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.zlf .zlf-brand img{height:26px;width:auto;max-width:180px;display:block}
.zlf .zlf-name{color:#f2f2f3;font-size:17px;font-weight:700;letter-spacing:.5px}
.zlf .zlf-slogan{color:#9d9da6;font-size:12.5px;margin-bottom:16px}
.zlf .zlf-item{display:flex;gap:9px;align-items:flex-start;margin-bottom:9px;color:#b9c7dc}
.zlf .zlf-item a{color:#f2f2f3;text-decoration:none}
.zlf .zlf-item a:hover{color:#ff7183;text-decoration:underline}
.zlf .zlf-ico{flex:0 0 16px;width:16px;height:16px;margin-top:4px;opacity:.9}
.zlf .zlf-qr{display:flex;gap:20px;align-items:flex-start;flex:0 0 auto}
.zlf .zlf-qr figure{margin:0;text-align:center}
.zlf .zlf-qr img{display:block;width:118px;height:118px;object-fit:contain;background:#fff;padding:5px;border-radius:8px;cursor:pointer}
.zlf .zlf-qr figcaption{margin-top:7px;font-size:12px;color:#9d9da6}
.zlf .zlf-links{flex:1 1 300px;display:flex;gap:34px;justify-content:flex-end;flex-wrap:wrap}
.zlf .zlf-col h4{margin:0 0 4px;font-size:14px;color:#f2f2f3;font-weight:600}
.zlf .zlf-col .bar{width:26px;height:2px;background:#e11d48;border-radius:2px;margin-bottom:10px}
.zlf .zlf-col a{display:block;color:#a9b8d0;text-decoration:none;padding:4px 0;font-size:13px}
.zlf .zlf-col a:hover{color:#ff7183}
.zlf .zlf-bottom{max-width:1180px;margin:26px auto 0;padding:14px 20px;border-top:1px solid #26262b;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:#7d8da8;font-size:12.5px}
.zlf .zlf-bottom a{color:#9fb3d1;text-decoration:none}
.zlf .zlf-bottom a:hover{color:#ff7183}
@media (max-width:820px){
  .zlf .zlf-wrap{padding:26px 16px 0;gap:22px}
  .zlf .zlf-links{justify-content:flex-start;gap:24px}
  .zlf .zlf-qr img{width:104px;height:104px}
}
`

const EN = {
  slogan: 'Oil pumps · housings & covers · gear sets · OE fitment search & supply',
  addr: 'Science and Technology Industrial Park, Kanmen Street, Yuhuan City, Zhejiang, China',
  wechat: 'WeChat: scan the QR code on the right',
  nav: ['OE search', 'About us', 'Service center', 'Company news'],
  support: 'Products & support',
  links: ['Browse by brand', 'All OE numbers', 'FAQ', 'Ask online'],
  rights: 'All rights reserved.',
  credit: 'Unified Social Credit Code: ',
  tech: 'Technical support: ',
}

function footer() {
  return `<footer class="zlf">
  <div class="zlf-wrap">
    <div class="zlf-left">
      <div class="zlf-brand"><img src="/brand-wordmark-light.png" alt="玉环缤元机械有限公司 BYWOP"><span class="zlf-name" data-i18n="brand.name">玉环缤元机械有限公司</span></div>
      <div class="zlf-slogan" data-i18n="ft.slogan">机油泵总成 / 泵体泵盖 / 齿轮组件 · OE 适配查询与配套供应</div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg><span data-i18n="ft.addr">${ADDR}</span></div>
      ${HAS_TEL ? `<div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2"><path d="M4 5c0 7 5 12 12 12l3-3-4-3-2 2c-2-1-4-3-5-5l2-2-3-4z"/></svg><a href="tel:+${TEL_DIGITS}">${TEL}</a></div>` : ''}
      ${HAS_TEL ? `<div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><a href="https://wa.me/${TEL_DIGITS}" target="_blank" rel="noopener">WhatsApp：${TEL}</a></div>` : ''}
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><a href="mailto:${MAIL}">${MAIL}</a></div>
    </div>

    <div class="zlf-links">
      <div class="zlf-col"><h4 data-i18n="ft.nav">快速导航</h4><div class="bar"></div>
        <a href="/app.html" data-i18n="ft.oeSearch">OE 查询</a>
        <a href="/about" data-i18n="ft.about">关于缤元</a>
        <a href="/service" data-i18n="ft.service">服务中心</a>
        <a href="/news" data-i18n="ft.news">企业新闻</a>
      </div>
      <div class="zlf-col"><h4 data-i18n="ft.support">产品与支持</h4><div class="bar"></div>
        <a href="/parts" data-i18n="ft.byBrand">按品牌浏览</a>
        <a href="/oe/" data-i18n="ft.oeList">OE 码总览</a>
        <a href="/service" data-i18n="ft.faq">常见问题</a>
        <a href="/service#ask" data-i18n="ft.ask">在线提问</a>
      </div>
    </div>
  </div>

  <div class="zlf-bottom">
    <span><span data-i18n="ft.rights">版权所有 © ${new Date().getFullYear()} ${LEGAL}</span>${USCC ? ` · <span data-i18n="ft.credit">统一社会信用代码：</span>${USCC}` : ''}</span>
    <span><span data-i18n="ft.tech">技术支持：</span><a href="tel:${TECH_PHONE}">${TECH_PHONE}</a></span>
  </div>
</footer>`
}

module.exports = { footer, CSS, SITE, LEGAL, ADDR, USCC, TEL, TECH_PHONE, MAIL }
