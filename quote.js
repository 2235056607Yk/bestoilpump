(function(){
  'use strict'
  if (window.BYWOPQuote) return
  const key='bywop.quote.v1'
  let fallback=null
  function valid(s,n) { return typeof s==='string' && !/[\x00-\x1f]/.test(s) && s.length<=n }
  const reference=s=>valid(s,80)&&/^[a-z0-9][a-z0-9 ._/-]*$/i.test(s)
  // Keep slash distinctions in the cross-reference source (api/_lib/cross.js).
  const crossKey=s=>String(s||'').replace(/[\s\-–—_]/g,'').toUpperCase()
  function itemOf(row) {
    if (!row || typeof row!=='object') return null
    const model = String(row.model||'').trim(), oe=String(row.oe||'').trim()
    const qty = Number(row.qty ?? 1)
    if (!(model||oe) || !valid(model,64) || !valid(oe,80) || !Number.isInteger(qty) || qty<1 || qty>999999) return null
    if(row.refs!=null&&!Array.isArray(row.refs))return null
    const refs=[...new Set(row.refs||[])]
    if(refs.length>200 || refs.some(s=>!reference(s)))return null
    return {model,oe,qty,...(refs.length?{refs}:{}),...(row.review===true?{review:true}:{})}
  }
  function list() {
    if (fallback) return fallback.map(i=>({...i}))
    try { return JSON.parse(localStorage.getItem(key)||'[]').slice(0,100).map(itemOf).filter(Boolean) }
    catch { return [] }
  }
  function publish() {
    const count=list().length
    for (const el of document.querySelectorAll('[data-quote-count]')) el.textContent=String(count)
    document.dispatchEvent(new CustomEvent('bywop:quote',{detail:{count}}))
  }
  function save(items) {
    try {localStorage.setItem(key,JSON.stringify(items));fallback=null}
    catch {fallback=items}
    publish()
  }
  const norm = s=>s.toUpperCase().replace(/[-\s_/]+/g,'')
  function add(row) {
    const item=itemOf(row)
    if (!item) return false
    const items=list()
    // A request for fitment help must never silently turn into a selected product.
    const old=items.find(i=>i.review===item.review && (i.model && item.model
      ? norm(i.model)===norm(item.model)
      : !i.model && !item.model && norm(i.oe)===norm(item.oe)))
    if (old) {
      const refs=new Set([...(old.refs||[]),...(item.refs||[])])
      // Older carts and manual entries may have stored a secondary number in oe.
      if(old.oe && item.oe && old.oe!==item.oe){
        if((row.fromCatalog||item.refs) && reference(old.oe)){refs.add(old.oe);old.oe=item.oe}
        else if(reference(item.oe))refs.add(item.oe)
        else return false
      }
      if(refs.size>200)return false
      if(refs.size)old.refs=[...refs]
      old.oe ||= item.oe
      old.qty=Math.max(old.qty,item.qty)
    } else if (items.length>=100) return false
    else items.push(item)
    save(items)
    return true
  }
  function detail(path,input,review,qty){
    const params=new URLSearchParams()
    if(reference(input))params.set('ref',input)
    if(qty && Number(qty)>1)params.set('qty',qty)
    if(!params.size)return path
    if(review)params.set('review','1')
    return path+'?'+params
  }
  function ask(input,qty=1){
    return window.BYWOPLanguages.url('/quote.html?'+new URLSearchParams({oe:input,qty,review:'1'}))
  }
  // This legacy catalog key is a description. Keep the stored model unchanged.
  function modelLabel(model){
    return model==='五十铃货车'?window.bywopLabel(model,'Isuzu truck'):model
  }
  function describe(item){
    const t=window.bywopLabel
    if(item.review)return t('请核对适配','Please check fitment')+' · '+item.oe
    if(!item.refs?.length)return item.oe?'OE '+item.oe:''
    return [t('输入编号','Your reference')+' '+item.refs.join(' / '),
      item.oe && t('主 OE','Primary OE')+' '+item.oe].filter(Boolean).join(' · ')
  }
  function notice(input,qty=1){
    const t=window.bywopLabel,box=document.createElement('div'),a=document.createElement('a')
    box.className='fit-review'
    box.textContent=input+' · '+t('该编号对应多款产品，请对比适配车型，并按 VIN 或发动机代码核对。','Multiple models share this number. Compare applications and confirm fitment by VIN or engine code.')
    a.href=ask(input,qty)
    a.textContent=t('请帮我核对适配','Ask us to check fitment')+' →'
    box.append(' ',a)
    return box
  }
  window.BYWOPQuote={add,list,reference,detail,ask,describe,notice,modelLabel,crossKey,count:()=>list().length,
    remove(index){const items=list();items.splice(index,1);save(items)},
    quantity(index,qty){const items=list();if(!items[index]) return false
      const item=itemOf({...items[index],qty});if(!item) return false
      items[index]=item;save(items);return true},
    clear(){save([])},persistent:()=>!fallback}
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){fallback=null;publish()}})
  window.addEventListener('pageshow',publish)
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',publish)
  else publish()
})()
