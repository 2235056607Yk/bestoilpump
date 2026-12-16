'use strict'

// Reproduce only the document supplied by the company. Never infer independent validation from a printed expiry date.
const image='/images/quality-document-8650868566.jpg'
const number='8650868566'
const note='企业提供的证书影像，认证状态尚未独立核验。'
const originalClaim='已通过 IATF 16949:2016 汽车行业质量管理体系认证。'
function publicFaq(rows){
  return rows.map(row=>row.question==='工厂通过什么质量体系认证？'&&row.answer===originalClaim?
    {...row,question:'在哪里可以查看质量管理体系文件？',answer:'在公司介绍页的“企业资质”栏目可查看标注 IATF 16949:2016 的中英文证书。'+note}:row)
}
function certificate(en,detail=false){
  const t=(z,e)=>en?e:z
  const name=t('汽车行业质量管理体系认证证书','Automotive quality management system certificate')
  const open=t('查看证书','View certificate')
  const title=t('企业资质','Quality credentials')
  const scope=t('汽车配件、摩托车配件、橡胶制品、塑料制品制造，货物进出口、技术进出口。','Manufacture of automotive parts, motorcycle parts, rubber and plastic products, and import and export of goods and technology.')
  const info=t(note,'Company-supplied document. Certification status has not been independently verified.')
  const link=en?'/en/about#qualifications':'/about#qualifications'
  const date=(iso)=>'<time dir="ltr" datetime="'+iso+'">'+iso+'</time>'
  return `<link rel="stylesheet" href="/certificate.css">
  <section id="qualifications" class="by-cert ${detail?'by-cert-detail':'wrap reveal'}" aria-labelledby="certHeading">
    <div class="cert-copy">
      <div class="cert-label">${title}</div>
      <h2 dir="ltr" id="certHeading" translate="no">IATF 16949:2016</h2>
      <p class="cert-title">${name}</p>
      <dl>
        <div><dt>${t('证书编号','Certificate number')}</dt><dd dir="ltr">${number}</dd></div>
        <div><dt>${t('发证日期','Issue date')}</dt><dd>${date('2024-06-25')}</dd></div>
        <div><dt>${t('证面到期日','Printed expiry date')}</dt><dd>${date('2027-06-24')}</dd></div>
      </dl>
      ${detail?`<div class="cert-scope"><b>${t('证载范围','Scope on the certificate')}</b><p>${scope}</p></div>`:''}
      <div class="cert-actions">
        <a class="cert-action" data-show-cert href="${image}" aria-haspopup="dialog">${open}<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="8" r="6"/><path d="M12 12l6 6M5 8h6M8 5v6"/></svg></a>
        ${detail?`<a href="${image}" target="_blank" rel="noopener">${t('打开原图','Open original image')} ↗</a>`:`<a href="${link}">${t('证载范围','Scope on the certificate')} →</a>`}
      </div>
      <p class="cert-note">${info}</p>
    </div>
    <a class="cert-paper" href="${image}" data-show-cert tabindex="-1" aria-label="${open}" aria-haspopup="dialog">
      <img src="${image}" alt="${name}" width="1665" height="1125" loading="lazy" decoding="async">
    </a>
  </section>
  <dialog class="by-cert-view" id="certView" aria-label="${name}">
    <div class="cert-toolbar">
      <div class="cert-langs" translate="no">
        <button type="button" data-side="zh" lang="zh-CN">中文</button>
        <button type="button" data-side="en" lang="en">English</button>
        <button type="button" data-side="both">中文 + EN</button>
      </div>
      <div class="cert-tools">
        <button type="button" id="certZoom" aria-label="${t('放大图片','Enlarge image')}" aria-pressed="false" dir="ltr">2×</button>
        <a href="${image}" target="_blank" rel="noopener" aria-label="${t('打开原图','Open original image')}">↗</a>
        <button type="button" id="certClose" aria-label="${t('关闭','Close')}">×</button>
      </div>
    </div>
    <div class="cert-viewport" tabindex="0" dir="ltr"><div class="cert-page"><img alt="${name}" width="1665" height="1125" loading="lazy" src="${image}"></div></div>
    <p class="cert-view-note">${info}</p>
  </dialog><script defer src="/certificate.js"></script>`
}
module.exports={certificate,publicFaq}

