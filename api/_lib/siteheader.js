'use strict'
// Keep navigation usable before the client-side menu and account state load.
function header(en) {
  const prefix = en ? '/en' : ''
  return `<link rel="stylesheet" href="/bywop-nav.css"><header id="bywop-nav" class="public-nav">
    <div class="bn-row"><a class="bn-logo" href="${prefix}/"><img src="/brand-wordmark-light.png" width="154" height="31" alt="BYWOP"></a>
    <nav><a href="${prefix}/parts/">${en?'Products':'产品中心'}</a><a href="${prefix}/#factorySection">${en?'Manufacturing':'生产制造'}</a>
    <a href="${prefix}/about">${en?'About us':'关于缤元'}</a><a href="${prefix}/service">${en?'Support':'服务支持'}</a></nav>
    <a class="bn-quote" href="/quote.html?lang=${en?'en':'zh'}">${en?'Request a quote':'立即询价'} ↗</a></div></header>
    <script defer src="/quote.js"></script><script defer src="/bywop-nav.js"></script>`
}
module.exports = {header}
