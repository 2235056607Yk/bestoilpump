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
  const form = document.querySelector('.catalog-filter')
  if (!form) return
  const status = $('catalogStatus'), results = $('catalogResults'), initial = $('catalogDefault')
  const key = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s\-–—_/]+/g,'')
  const words = s => String(s || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  const params = new URLSearchParams({json:'1', lang})
  if (form.dataset.brand) params.set('brand',form.dataset.brand)
  else params.set('catalog','1')
  const url = new URL(location.href)
  const inputs = Array.from(form.querySelectorAll('input'))
  for (const el of inputs) el.value = url.searchParams.get(el.name) || ''
  let data, request = 0
  const create = (tag,text) => {const el=document.createElement(tag);el.textContent=text;return el}
  function card(item) {
    const link = create('a','')
    link.className = 'sku'
    link.href = markets[lang].prefix + '/oe/' + encodeURIComponent(item.slug) + '/'
    if (item.img) {
      const img = new Image()
      img.loading = 'lazy'
      img.alt = ''
      img.src = item.img
      link.append(img)
    }
    const codes=create('span',item.oes.length?'OE '+item.oes.slice(0,3).join(' · '):'')
    const fits=create('small',item.models.slice(0,2).join(' · '))
    codes.title=item.oes.join(' · ');fits.title=item.models.join(' · ')
    link.append(create('strong',item.model || item.oe),codes,fits)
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
    const number = key(part), terms = words(vehicle+' '+spec)
    results.replaceChildren()
    initial.hidden = Boolean(number || terms.length)
    status.textContent = window.bywopText('')
    if (!initial.hidden) return
    status.textContent = window.bywopText(en ? 'Loading…' : '加载中…')
    try {
      if (!data) data = fetch('/api/parts?'+params).then(r => {if (!r.ok) throw Error();return r.json()})
      const {items} = await data
      if (seq !== request) return
      const eligible = items.filter(x => !terms.length || x.models.some(m => terms.every(t => (x.brand+' '+m).toLowerCase().includes(t))))
      const exact = number ? eligible.filter(x => [x.model,...x.oes].some(c => key(c)===number)) : []
      const matches = exact.length ? exact : eligible.filter(x => !number || [x.model,...x.oes].some(c => key(c).startsWith(number)))
      status.textContent = window.bywopText(matches.length ? matches.length + (en ? ' models' : ' 款产品') : (en ? 'No matching records. Check the OE number or ask us to verify the fit.' : '没有匹配记录。请检查 OE 编号，或联系我们核对适配。'))
      results.replaceChildren(...matches.map(card))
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
