'use strict'
function header(en, actions = '', languageUrl = '') {
  const links = [
    ['/parts/', en ? 'Products' : '产品中心'],
    ['/', en ? 'OE search' : 'OE 查询'],
    ['/about', en ? 'About us' : '关于缤元'],
    ['/service', en ? 'Service' : '服务中心'],
    ['/news', en ? 'News' : '企业新闻'],
    ['/#contact', en ? 'Contact' : '联系我们']
  ]
  const items = links.map(([url, label]) => `<a href="${url}">${label}</a>`).join('')
  const lang = languageUrl ? `<a href="${languageUrl}">${en ? '中文' : 'English'}</a>` : ''
  return `<header class="public-nav"><a class="pn-brand" href="/"><img src="/brand-wordmark-light.png" alt="BYWOP"></a>
    <nav class="pn-links" aria-label="${en ? 'Main navigation' : '主导航'}">${items}${lang}</nav>
    <details class="pn-menu"><summary>${en ? 'Menu' : '菜单'}</summary><div class="pn-pop">${items}${lang}</div></details>
    <div class="pn-actions">${actions}</div></header>`
}
module.exports = { header }
