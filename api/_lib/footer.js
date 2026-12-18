'use strict'

// 全站统一页尾（参考同行四栏布局）
const SITE = '玉环缤元机械有限公司'
const LEGAL = '玉环缤元机械有限公司'
const ADDR = '玉环市坎门街道科技工业园区'
const USCC = '91331021062007128R'
const TEL = '+86 136 5669 4057'          // 外贸经理
const TEL_DIGITS = '8613656694057'
const TEL2 = '+86 136 5657 6669'         // 业务经理
const TEL2_DIGITS = '8613656576669'
const MAIL = 'camilla@bywop.cn'

const NAV = [
  { label: 'OE 查询', href: '/app.html' },
  { label: '关于缤元', href: '/about' },
  { label: '服务中心', href: '/service' },
  { label: '企业新闻', href: '/news' },
]

const CSS = `
.zlf{background:#08080a;border-top:1px solid #26262b;color:#b9b9c2;font-size:13px;line-height:1.8;margin-top:34px}
.zlf *{box-sizing:border-box}
.zlf .zlf-wrap{max-width:1180px;margin:0 auto;padding:34px 20px 0;display:flex;gap:34px;flex-wrap:wrap}
.zlf .zlf-left{flex:1 1 320px;min-width:260px}
.zlf .zlf-brand{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:6px}
.zlf .zlf-brand img{height:26px;width:auto;max-width:180px;display:block}
.zlf .zlf-name{color:#f2f2f3;font-size:17px;font-weight:700;letter-spacing:.5px}
.zlf .zlf-slogan{color:#9d9da6;font-size:12.5px;margin-bottom:16px}
.zlf .zlf-item{display:flex;gap:9px;align-items:flex-start;margin-bottom:9px;color:#b9b9c2}
.zlf .zlf-item a{color:#f2f2f3;text-decoration:none}
.zlf .zlf-item a:hover{color:#ff7183;text-decoration:underline}
.zlf .zlf-ico{flex:0 0 16px;width:16px;height:16px;margin-top:4px;opacity:.9}
.zlf .zlf-qr{display:flex;gap:20px;align-items:flex-start;flex:0 0 auto}
.zlf .zlf-qr figure{margin:0;text-align:center}
.zlf .zlf-qr img{display:block;width:118px;height:118px;object-fit:contain;background:#fff;padding:5px;border-radius:8px;cursor:pointer}
.zlf .zlf-qr figcaption{margin-top:7px;font-size:12px;color:#9d9da6}
.zlf .zlf-links{flex:1 1 300px;display:flex;gap:34px;justify-content:flex-end;flex-wrap:wrap}
.zlf .zlf-col h4{margin:0 0 4px;font-size:14px;color:#f2f2f3;font-weight:600}
.zlf .zlf-col .bar{width:26px;height:2px;background:#c8102e;border-radius:2px;margin-bottom:10px}
.zlf .zlf-col a{display:block;color:#b9b9c2;text-decoration:none;padding:4px 0;font-size:13px}
.zlf .zlf-col a:hover{color:#ff7183}
.zlf .zlf-bottom{max-width:1180px;margin:26px auto 0;padding:14px 20px;border-top:1px solid #26262b;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:#8b8b94;font-size:12.5px}
.zlf .zlf-bottom a{color:#b9b9c2;text-decoration:none}
.zlf .zlf-bottom a:hover{color:#ff7183}
@media (max-width:820px){
  .zlf .zlf-wrap{padding:26px 16px 0;gap:22px}
  .zlf .zlf-links{justify-content:flex-start;gap:24px}
  .zlf .zlf-qr img{width:104px;height:104px}
}
`

const EN = {
  slogan: 'Oil pumps, housings, covers and gear sets · Check fitment by OE number',
  addr: 'Science and Technology Industrial Park, Kanmen, Yuhuan, Zhejiang, China',
  wechat: 'WeChat: scan the QR code on the right',
  nav: ['OE search', 'About us', 'Service center', 'Company news'],
  support: 'Products & support',
  links: ['Browse by brand', 'All OE numbers', 'FAQ', 'Ask online'],
  rights: 'All rights reserved.',
  credit: 'Unified Social Credit Code: ',
  tech: 'Technical support: ',
}

function footer(language) {
  const en = language === "en" || language === true
  const path = en ? "/en" : ""
  const name = en ? "Yuhuan Binyuan Machinery Co., Ltd." : SITE
  const html = `<footer class="zlf">
  <div class="zlf-wrap">
    <div class="zlf-left">
      <div class="zlf-brand"><img src="/brand-wordmark-light.png" alt="玉环缤元机械有限公司 BYWOP"><span class="zlf-name" data-i18n="brand.name">玉环缤元机械有限公司</span></div>
      <div class="zlf-slogan" data-i18n="ft.slogan">机油泵总成 / 泵体泵盖 / 齿轮组件 · OE 适配查询与配套供应</div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#c8102e" stroke-width="2"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg><span data-i18n="ft.addr">${ADDR}</span></div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#c8102e" stroke-width="2"><path d="M4 5c0 7 5 12 12 12l3-3-4-3-2 2c-2-1-4-3-5-5l2-2-3-4z"/></svg><a href="tel:+${TEL_DIGITS}"><span data-i18n="ft.mgrExport">外贸经理：</span>${TEL}</a></div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#c8102e" stroke-width="2"><path d="M4 5c0 7 5 12 12 12l3-3-4-3-2 2c-2-1-4-3-5-5l2-2-3-4z"/></svg><a href="tel:+${TEL2_DIGITS}"><span data-i18n="ft.mgrSales">业务经理：</span>${TEL2}</a></div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#c8102e" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><a href="mailto:${MAIL}">${MAIL}</a></div>
      <div class="zlf-item"><svg class="zlf-ico" viewBox="0 0 24 24" fill="none" stroke="#c8102e" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><a href="mailto:liao@bywop.cn">liao@bywop.cn</a></div>
    </div>

    <div class="zlf-qr">
      <figure><a href="https://wa.me/${TEL_DIGITS}" target="_blank" rel="noopener"><img loading="lazy" decoding="async" src="/whatsapp-qr.png" alt="WhatsApp QR" title="WhatsApp QR"></a><figcaption data-i18n="ft.whatsapp">WhatsApp</figcaption></figure>
      <figure><img loading="lazy" decoding="async" src="/wechat-qr.png" alt="WeChat QR" title="WeChat QR"><figcaption data-i18n="ft.wechatQr">微信</figcaption></figure>
    </div>

    <div class="zlf-links">
      <div class="zlf-col"><h4 data-i18n="ft.nav">快速导航</h4><div class="bar"></div>
        <a href="${path}/" data-i18n="ft.oeSearch">OE 查询</a>
        <a href="${path}/about" data-i18n="ft.about">关于缤元</a>
        <a href="${path}/service" data-i18n="ft.service">服务中心</a>
        <a href="${path}/news" data-i18n="ft.news">企业新闻</a>
      </div>
      <div class="zlf-col"><h4 data-i18n="ft.support">产品与支持</h4><div class="bar"></div>
        <a href="${path}/parts" data-i18n="ft.byBrand">按品牌浏览</a>
        <a href="${path}/oe/" data-i18n="ft.oeList">OE 号总览</a>
        <a href="${path}/service" data-i18n="ft.faq">常见问题</a>
        <a href="${path}/service#ask" data-i18n="ft.ask">在线提问</a>
      </div>
    </div>
  </div>

  <div class="zlf-bottom"><a href="/privacy.html?lang=${en?"en":"zh"}">${en?"Privacy":"隐私说明"}</a>
    <span data-i18n="ft.rights">版权所有 © 2013–${new Date().getFullYear()} ${LEGAL}</span>
    <span><span data-i18n="ft.credit">统一社会信用代码：</span>${USCC}</span>
  </div>
</footer>`
  if (!en) return html
  const labels = {"brand.name":name,"ft.slogan":EN.slogan,"ft.addr":EN.addr,"ft.mgrExport":"Export sales · ","ft.mgrSales":"Sales · ","ft.wechatQr":"WeChat","ft.nav":"Quick links","ft.oeSearch":EN.nav[0],"ft.about":EN.nav[1],"ft.service":EN.nav[2],"ft.news":EN.nav[3],"ft.support":EN.support,"ft.byBrand":EN.links[0],"ft.oeList":EN.links[1],"ft.faq":"FAQ","ft.ask":EN.links[3],"ft.rights":"© 2013–"+new Date().getFullYear()+" "+name,"ft.credit":"Company ID · "}
  return html.replace(/data-i18n="([^"]+)">([^<]*)/g, (m,k,v)=>'data-i18n="'+k+'">'+(labels[k]||v))
}

module.exports = { footer, CSS, SITE, LEGAL, ADDR, USCC, TEL, TEL2, MAIL }
