(function(){
  'use strict'
  if (window.BYWOPQuote) return
  const key='bywop.quote.v1'
  let fallback=null
  function valid(s,n) { return typeof s==='string' && !/[\x00-\x1f]/.test(s) && s.length<=n }
  function itemOf(row) {
    if (!row || typeof row!=='object') return null
    const model = String(row.model||'').trim(), oe=String(row.oe||'').trim()
    const qty = Number(row.qty ?? 1)
    if (!(model||oe) || !valid(model,64) || !valid(oe,80) || !Number.isInteger(qty) || qty<1 || qty>999999) return null
    return {model,oe,qty}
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
    const old=items.find(i=>(i.model && item.model)
      ? norm(i.model)===norm(item.model)
      : i.oe && item.oe && norm(i.oe)===norm(item.oe))
    if (old) {
      old.oe ||= item.oe
      old.model ||= item.model
      old.qty=Math.max(old.qty,item.qty)
    } else if (items.length>=100) return false
    else items.push(item)
    save(items)
    return true
  }
  window.BYWOPQuote={add,list,count:()=>list().length,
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
