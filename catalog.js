'use strict'
;(() => {
  const $ = id => document.getElementById(id)
  const {lang,markets}=window.BYWOPLanguages, en=lang!=='zh'
  const dialog = $('pumpPhoto')
  if (dialog) {
    const image = $('zoomPump').querySelector('img')
    $('zoomPump').onclick = () => {
      dialog.querySelector('img').src = image.src
      dialog.showModal()
    }
    dialog.onclick = e => { if (e.target === dialog) dialog.close() }
    const angles = document.querySelectorAll('[data-angle]')
    for (const button of angles) button.onclick = () => {
      image.src = button.dataset.angle
      for (const other of angles) other.setAttribute('aria-pressed', String(other === button))
    }
  }
  if ($('printSheet')) $('printSheet').onclick = () => window.print()
  const quote=document.querySelector('.oe-tools .primary-quote')
  if(quote)document.addEventListener('DOMContentLoaded',()=>{
    const cart=window.BYWOPQuote,params=new URLSearchParams(location.search),input=params.get('ref')
    const t=window.bywopLabel,dest=new URL(quote.href),box=document.createElement('div')
    const qty=params.get('qty')
    if(/^[1-9]\d{0,5}$/.test(qty)){
      dest.searchParams.set('qty',qty)
      quote.href=dest.href
      quote.append(' × '+qty)
    }
    if(!cart.reference(input))return
    dest.searchParams.set('ref',input)
    quote.href=dest.href
    box.className='ref-summary'
    const oe=dest.searchParams.get('oe')
    box.textContent=t('输入编号','Your reference')+' '+input+(oe?' · '+t('主 OE','Primary OE')+' '+oe:'')
    if(params.get('review')==='1'){
      box.append(cart.notice(input,dest.searchParams.get('qty')||1))
      quote.textContent=t('确认选用并加入询价单','Select and add to quote')+' · '+cart.modelLabel(dest.searchParams.get('model'))+(dest.searchParams.has('qty')?' × '+qty:'')
    }
    quote.parentNode.before(box)
    const wa=document.querySelector('.oe-tools .wa')
    if(wa){
      const u=new URL(wa.href)
      u.searchParams.set('text',u.searchParams.get('text')+' · '+box.firstChild.textContent)
      wa.href=u.href
    }
  })
  const form = document.querySelector('.catalog-filter')
  if (!form) return
  const status = $('catalogStatus'), results = $('catalogResults'), initial = $('catalogDefault')
  const {codeKey:key,referenceInput,refId}=window.BYWOPLanguages
  const words = s => String(s || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  const params = new URLSearchParams({json:'1', lang})
  if (form.dataset.brand) params.set('brand',form.dataset.brand)
  else params.set('catalog','1')
  const url = new URL(location.href)
  const inputs = Array.from(form.querySelectorAll('input'))
  for (const el of inputs) el.value = url.searchParams.get(el.name) || ''
  let data, request = 0
  const create = (tag,text) => {const el=document.createElement(tag);el.textContent=text;return el}
  function card(item,ref,review,cross) {
    const link = create('a','')
    link.className = 'sku'
    link.href = window.BYWOPQuote.detail(markets[lang].prefix + '/oe/' + encodeURIComponent(item.slug) + '/',ref,review)
    if (item.img) {
      const img = new Image()
      img.loading = 'lazy'
      img.alt = ''
      img.src = item.img
      link.append(img)
    }
    const hit=ref && item.oes.find(c=>key(c)===key(ref))
    if(hit)link.hash=refId(hit)
    const visible=hit?[hit,...item.oes.filter(c=>c!==hit)]:item.oes
    const codes=create('span',visible.slice(0,3).join(' · '))
    const fits=create('small',item.models.slice(0,2).join(' · '))
    codes.title=item.oes.join(' · ');fits.title=item.models.join(' · ')
    link.append(create('strong',item.displayModel || item.model || item.oe),codes,fits)
    if(cross)link.append(create('small',window.bywopLabel('编号命中，适配待确认','Match found. Check fitment.')))
    if(item.note)link.append(create('small',item.note))
    return link
  }
  async function filter() {
    const seq = ++request
    for(const el of inputs) {
      if (el.value.trim()) url.searchParams.set(el.name,el.value.trim())
      else url.searchParams.delete(el.name)
    }
    history.replaceState(null,'',url)
    const [part, vehicle, spec] = inputs.map(el => el.value)
    const number = key(part), terms = words(window.BYWOPLanguages.vehicleInput(vehicle+' '+spec,lang))
    results.replaceChildren()
    initial.hidden = Boolean(number || terms.length)
    status.textContent = window.bywopText('')
    if (!initial.hidden) return
    status.textContent = window.bywopText(en ? 'Loading…' : '加载中…')
    try {
      if (!data) data = fetch('/api/parts?'+params).then(r => {if (!r.ok) throw Error();return r.json()})
      const {items} = await data
      if (seq !== request) return
      const {crossKey}=window.BYWOPQuote
      const direct=number?items.filter(x=>[x.model,...x.oes].some(c=>key(c)===number)):[]
      const cross=number&&!direct.length?items.filter(x=>Array.isArray(x.cross)&&x.cross.some(c=>crossKey(c)===crossKey(referenceInput(part)))):[]
      const exact=direct.length?direct:cross
      const candidates=exact.length?exact:items.filter(x=>!number||[x.model,...x.oes].some(c=>key(c).startsWith(number)))
      const rawTerms=lang==='ru'?words((vehicle+' '+spec).replace(/(\d),(\d)/g,'$1.$2')):[]
      const matches=candidates.filter(x=>!terms.length||x.models.some((m,i)=>{
        if(lang!=='ru')return terms.every(t=>(x.brand+' '+m).toLowerCase().includes(t))
        const row=[x.brand,x.brandLabel,m,x.modelAliases?.[i]].join(' ').toLowerCase().replace(/(\d),(\d)/g,'$1.$2')
        return terms.every((t,j)=>row.includes(t)||row.includes(rawTerms[j]))
      }))
      status.textContent = matches.length
        ? lang==='ru'?window.bywopRuCount(matches.length,'model'):matches.length+' '+window.bywopLabel('款产品',matches.length===1?'Model':'Models').toLowerCase()
        : window.bywopLabel('没有匹配记录。请检查 OE 编号，或联系我们核对适配。','No matching records. Check the OE number or ask us to verify the fit.')
      const review=exact.length>1&&matches.length>0
      const input=referenceInput(part)
      results.replaceChildren(...matches.map(x=>card(x,exact.length&&(review||input!==x.model&&input!==x.oe)?input:'',review,cross.length>0)))
      if(review)status.append(window.BYWOPQuote.notice(input))
    } catch {
      data = null
      if (seq === request) status.textContent = window.bywopText(en ? 'Could not load the catalog. Try again.' : '目录加载失败，请重试。')
    }
  }
  form.oninput = filter
  form.onsubmit = e => {e.preventDefault();filter()}
  form.onreset = () => setTimeout(filter,0)
  filter()
})()
