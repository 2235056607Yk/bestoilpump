'use strict'

// A plaque and a paper certificate have similar wording. Preserve each document separately.
module.exports = function honors(en, detail) {
  const t = (zh, english) => en ? english : zh
  const heading = t('历年荣誉与协会记录', 'Past awards and association records')
  const labels = {
    reputation: t('质量服务信誉<wbr> AAAA&nbsp;级企业', 'AAAA recognition for quality, service and reputation'),
    'quality-plaque': t('质量合格产品牌匾', 'Product quality recognition plaque'),
    kanmen: t('玉环县坎门<wbr>企业家协会会员牌', 'Kanmen association membership plaque'),
    'quality-paper': t('质量合格产品证书', 'Product quality certificate')
  }
  const entries = [
    ['industry', t('同行业评比优秀企业', 'Industry excellence award'), '2019.11 – 2023.11', '中质评字[2019]1536号'],
    ['reputation', t('中国质量服务信誉 AAAA 级企业', 'AAAA recognition for quality, service and reputation'), '2018.04 – 2022.04', '中质评字[2018]0958号'],
    ['quality-plaque', t('国家权威检测·质量合格产品（重点推广单位）', 'Product quality recognition plaque'), '2018.04 – 2022.04', '中质评字【2018】1081号'],
    ['kanmen', t('玉环县坎门企业家协会会员牌', 'Kanmen Entrepreneurs Association membership plaque, Yuhuan County'), t('牌匾未注明日期', 'Undated plaque'), ''],
    ['quality-paper', t('国家权威检测·质量合格产品（证书）', 'Product quality certificate'), '2018.04 – 2022.04', 'CCQE001612088']
  ]
  const items = entries.map(([id, title, period, number]) => {
    const src = '/images/honors/' + id
    return `<a href="${src}.webp" class="honor-item" aria-haspopup="dialog" data-number="${number}">
      <span class="honor-preview"><img src="${src}-small.webp" alt="" loading="lazy" decoding="async"></span>
      <strong>${labels[id] || title}</strong><span hidden data-full-title>${title}</span><small>${period}</small>
    </a>`
  }).join('')
  return `<link rel="stylesheet" href="/honors.css">
    <section id="honors" class="honors ${detail ? 'honors-detail' : 'wrap'}" aria-labelledby="honorsTitle">
      <div class="honor-heading">
        <h2 id="honorsTitle">${heading}</h2>
        <span><svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="6"/><path d="M12 12l6 6M5 8h6M8 5v6"/></svg>${t('点击图片放大','Select an image to enlarge it')}</span>
      </div>
      <div class="honor-list">${items}</div>
    </section>
    <dialog class="by-cert-view" id="honorView" aria-labelledby="honorTitle">
      <div class="cert-toolbar">
        <div class="cert-tools">
          <button type="button" data-prev aria-label="${t('上一份','Previous document')}">←</button>
          <span data-position dir="ltr"></span>
          <button type="button" data-next aria-label="${t('下一份','Next document')}">→</button>
        </div>
        <div class="cert-tools">
          <button type="button" data-zoom-toggle aria-pressed="false" aria-label="${t('放大图片','Enlarge image')}">2×</button>
          <a data-original target="_blank" rel="noopener" aria-label="${t('打开原图','Open original image')}">↗</a>
          <button type="button" data-close aria-label="${t('关闭','Close')}">×</button>
        </div>
      </div>
      <div class="cert-viewport" tabindex="0"><img alt=""></div>
      <div class="honor-caption" aria-live="polite"><strong id="honorTitle"></strong>
        <span data-period></span><span data-ref translate="no"></span>
      </div>
    </dialog><script defer src="/honors.js"></script>`
}
