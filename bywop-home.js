document.addEventListener('DOMContentLoaded',()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const {lang,markets}=window.BYWOPLanguages,zh=lang==='zh',prefix=markets[lang].prefix
  const t=window.bywopLabel,labels={
    view:t('查看详情','View details'),scenePanorama:t('车间全景','Workshop'),
    searching:t('查询中…','Loading…'),loadFail:t('暂时无法查询，请稍后重试。','Could not load the catalog. Try again.')
  }
  const ui=k=>labels[k]
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  const productUrl=row=>prefix+'/oe/'+encodeURIComponent(row.slug)+'/'
  const img=row=>/^\/images\/[\w./-]+$/.test(row.img||'')?row.img:'/images/oe/placeholder.svg'
  $('filter').placeholder=t('搜索品牌…','Search brand…')
  const feature=$('feature')
  const slides=[{
    src:feature.querySelector('img').src,title:feature.querySelector('strong').textContent,
    oe:feature.querySelector('em').textContent,href:feature.href
  },...JSON.parse(feature.dataset.slides||'[]').map(item=>({
    src:img(item),title:item.model,oe:'OE '+item.oe,href:productUrl(item)
  }))]
  let slide=0,paused=reduce,slideTimer
  function show(i){
    slide=(i+slides.length)%slides.length
    const item=slides[slide]
    feature.href=item.href;feature.querySelector('strong').textContent=item.title
    feature.querySelector('em').textContent=item.oe
    Object.assign(feature.querySelector('img'),{src:item.src,alt:item.title})
    if(!reduce)feature.animate?.([{opacity:.45},{opacity:1}],{duration:380})
  }
  function pause(value){
    paused=value;$('pause').textContent=value?'▷':'Ⅱ'
    $('pause').setAttribute('aria-label',value?t('播放轮播','Play carousel'):t('暂停轮播','Pause carousel'))
  }
  const nextPhoto=new Image()
  nextPhoto.fetchPriority='low'
  function schedule(){
    clearInterval(slideTimer)
    if(paused || document.hidden || slides.length<2)return
    nextPhoto.src=slides[(slide+1)%slides.length].src
    slideTimer=setInterval(()=>{
      if(feature.matches(':focus-visible') || $('showcase').getBoundingClientRect().bottom<=0)return
      show(slide+1)
      nextPhoto.src=slides[(slide+1)%slides.length].src
    },3000)
  }
  pause(paused)
  schedule()
  $('pause').onclick=()=>{pause(!paused);schedule()}
  $('prev').onclick=()=>{show(slide-1);schedule()}
  $('next').onclick=()=>{show(slide+1);schedule()}
  document.addEventListener('visibilitychange',schedule)
  if(!reduce && window.IntersectionObserver){
    const observer=new IntersectionObserver(entries=>entries.forEach(e=>{
      if(e.isIntersecting){e.target.classList.add('shown');observer.unobserve(e.target)}
    }),{threshold:.1})
    document.querySelectorAll('.reveal').forEach(n=>{n.style.setProperty('--delay',Array.from(n.parentNode.children).indexOf(n)*65+'ms');observer.observe(n)})
  }
  const gallery=$('gallery'),photos=[...document.querySelectorAll('.scene')]
  let current=0
  function photo(i){
    current=(i+photos.length)%photos.length
    const source=photos[current],caption=source.querySelector('span')?.textContent||ui('scenePanorama')
    Object.assign(gallery.querySelector('img'),{alt:caption,src:'/images/factory-v2/'+source.dataset.full+'-1200.jpg'})
    gallery.querySelector('span').textContent=caption+'　'+(current+1)+' / '+photos.length
    if(!gallery.open)gallery.showModal()
  }
  photos.forEach((el,i)=>el.onclick=()=>photo(i))
  $('backPhoto').onclick=()=>photo(current-1);$('nextPhoto').onclick=()=>photo(current+1)
  $('dismiss').onclick=()=>gallery.close()
  gallery.onkeydown=e=>{if(e.key==='ArrowLeft')photo(current-1);if(e.key==='ArrowRight')photo(current+1)}
  gallery.onclick=e=>{if(e.target===gallery)gallery.close()}
  function number(el,value){
    if(!Number.isFinite(value))return
    const start=performance.now()
    function frame(now){
      const f=reduce?1:Math.min(1,Math.max(0,(now-start)/700))
      el.textContent=Math.round(value*(1-(1-f)**3)).toLocaleString(markets[lang].tag)
      if(f<1)requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  async function load(url,signal){
    const r=await fetch(url,{signal})
    if(!r.ok)throw Error()
    return r.json()
  }
  load('/api/parts?json=1&lang='+lang).then(d=>{
    number($('codes'),d.codes)
    // Catalog IDs and unmodified PNGs from the BYWOP brand manifest.
    const logos = new Map(Object.entries({
      bc77696caad: ["toyota"],
      b3aeba1c385: ["hyundai","kia"],
      ba1ecc08ed9: ["mitsubishi"],
      bc3f70203da: ["volkswagen"],
      b9ca549e7a2: ["buick","gm"],
      b048253bd53: ["nissan"],
      bd3f636d0c0: ["mazda"],
      b4555c7e16f: ["renault","peugeot"],
      b8888bd5e4f: ["isuzu"],
      b895a57fe6b: ["ford"],
      b8a52660e1b: ["suzuki"],
      bd578eec9f9: ["audi"],
      b64485b478f: ["daihatsu"],
      b4557bb5b8e: ["roewe"],
      b3b01fa6d21: ["honda"]
    }))
    const grid = $('brands')
    const cards = []
    const normalize = value => value.toLowerCase().replace(/[\s/／]+/g,'')
    for(const {slug,brand,label,count} of d.brands){
      const marks = logos.get(slug)
      if(!marks)continue
      const name = zh && slug==='b9ca549e7a2' ? '别克／通用' :
        (label || brand).replace(/\s*\/\s*/g,zh?'／':' / ')
      const link = document.createElement('a')
      link.href = prefix+'/parts/'+encodeURIComponent(slug)+'/'
      const pictures = marks.map(id=>
        '<span class="brand-mark"><img class="mark-'+id+'" src="/images/brands/'+id+'.png" alt="" width="480" height="300" loading="lazy" decoding="async"></span>'
      ).join('')
      link.innerHTML = '<span class="brand-logos">'+pictures+'</span>'+
        '<span class="brand-label">'+esc(name)+'<b>'+esc(count)+'</b></span>'
      cards.push({link,keywords:[brand,label,name,...marks].filter(Boolean).map(normalize)})
    }
    const toggle=$('brandToggle')
    let expanded=false
    function brands(){
      const raw=normalize($('filter').value)
      const term=normalize(window.BYWOPLanguages.vehicleInput($('filter').value,lang))
      const visible=cards.filter(card=>card.keywords.some(key=>key.includes(term)||key.includes(raw)))
      grid.replaceChildren(...visible.map(card=>card.link))
      if(!visible.length)grid.textContent=t('未找到品牌','No matching brand')
      grid.classList.toggle('collapsed',!term&&!expanded)
      toggle.hidden=!!term||!visible.length
      toggle.setAttribute('aria-expanded',String(expanded))
      toggle.textContent=expanded?t('收起品牌','Collapse brands'):t('展开全部品牌','Show all brands')+' ('+cards.length+')'
    }
    toggle.onclick=e=>{
      const firstHidden=cards.find(card=>!card.link.getClientRects().length)
      expanded=!expanded
      brands()
      if(!expanded)$('vehicle-brands').scrollIntoView({block:'start'})
      else if(e.detail===0)firstHidden?.link.focus()
    }
    $('filter').oninput=brands;brands()
  }).catch(()=>{
    $('filter').closest('.brand-search').hidden=true
    $('brands').textContent=labels.loadFail
  })
  if(zh)load('/api/parts?page=news&json=1&latest=1').then(({latest})=>{
    if(latest)Object.assign($('latest'),{href:'/news/'+encodeURIComponent(latest.id),hidden:false,textContent:latest.title})
  }).catch(()=>{})
  const form=$('searchForm'),q=$('q'),list=$('suggestions'),out=$('matches')
  const cart=window.BYWOPQuote
  for(const card of document.querySelectorAll('.cards .card')){
    const model=card.querySelector('h3').textContent
    const code=card.querySelector('.code b'),oe=code.textContent
    const copy=card.querySelector('.copy-oe'),status=card.querySelector('[role=status]')
    let timer
    copy.hidden=false
    copy.onclick=async()=>{
      clearTimeout(timer)
      try{
        await navigator.clipboard.writeText(oe)
        status.textContent=t('OE 号已复制','OE number copied')
      }catch{
        const selection=window.getSelection()
        selection.selectAllChildren(code)
        status.textContent=t('请选中并复制 OE 号','Select and copy the OE number')
      }
      timer=setTimeout(()=>status.textContent='',2400)
    }
    const add=card.querySelector('.card-add'),quote=card.querySelector('.card-quote')
    function syncCard(){
      const inQuote=cart.list().some(item=>!item.review&&item.model===model)
      add.hidden=inQuote
      quote.hidden=!inQuote
    }
    add.onclick=()=>{
      if(!cart.add({fromCatalog:true,model,oe,qty:1}))location.href=quote.href
      else quote.focus({preventScroll:true})
    }
    document.addEventListener('bywop:quote',syncCard)
    syncCard()
  }
  const isCode=(it,kw)=>cart.reference(referenceInput(kw)) && (it.matched || (it.exact && [it.model,...it.oes].some(c=>key(c)===key(kw))))
  const {codeKey:key,referenceInput,refId}=window.BYWOPLanguages
  const query=kw=>'/api/search?lang='+lang+'&q='+encodeURIComponent(kw)
  if(matchMedia('(max-width:540px)').matches)q.placeholder=t('OE 号、型号或车型','OE, model or vehicle')
  let active=-1,timer,ac,searchCall
  function hide(){
    clearTimeout(timer);ac?.abort();active=-1;list.hidden=true
    q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant')
  }
  const ai=window.bywopAI?.(form,q,lang,hide)
  q.oninput=()=>{
    hide()
    const kw=q.value.trim()
    if(ai?.active()||kw.length<2)return
    timer=setTimeout(async()=>{
      ac=new AbortController()
      try{
        const {results}=await load(query(kw)+'&suggest=1',ac.signal)
        if(!results.length||kw!==q.value.trim()||document.activeElement!==q)return
        list.innerHTML=results.slice(0,6).map((it,i)=>'<button id="hint'+i+'" tabindex="-1" type="button" role="option" aria-selected="false" data-value="'+esc(isCode(it,kw)||it.displayModel&&it.displayModel!==it.model?kw:it.model||it.oe)+'"><img alt="" src="'+img(it)+'"><span><b>'+esc([it.matchedCode || it.matched,it.displayModel||it.model].filter(Boolean).join(' · '))+'</b>'+(it.oe?' · '+esc(it.oe):'')+'<small>'+esc((it.models||[]).slice(0,2).join(' · '))+'</small></span></button>').join('')
        list.hidden=false;q.setAttribute('aria-expanded','true')
      }catch{}
    },260)
  }
  q.onkeydown=e=>{
    if(list.hidden)return
    if(e.key==='Escape'){hide();return}
    if(e.key==='Enter'&&active>=0){e.preventDefault();list.children[active].click();return}
    if(!['ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    const n=list.children.length
    active=e.key==='ArrowDown'?(active+1)%n:(active<0?n-1:(active+n-1)%n)
    Array.from(list.children).forEach((el,i)=>el.setAttribute('aria-selected',String(i===active)))
    q.setAttribute('aria-activedescendant',list.children[active].id)
    list.children[active].scrollIntoView({block:'nearest'})
  }
  document.addEventListener('pointerdown',e=>{if(!form.contains(e.target))hide()})
  form.addEventListener('focusout',e=>{if(e.relatedTarget&&!form.contains(e.relatedTarget))hide()})
  list.onclick=e=>{const b=e.target.closest('button');if(b){q.value=b.dataset.value;form.requestSubmit()}}
  function row(it,i,ref,review){
    const href=esc(cart.detail(productUrl(it),ref,review)+(it.matchedCode?'#'+refId(it.matchedCode):'')), model=it.model||it.oe
    const confirm=review||it.note||it.matched
    const action=confirm?'<a class="btn" href="'+href+'">'+t('核对此型号','Review this model')+' →</a>':
      '<button class="btn" data-index="'+i+'">'+t('加入询价单','Add to quote')+'</button><a class="arrow" href="'+href+'">'+esc(ui('view'))+' →</a>'
    const reference=ref?'<div>'+t('输入编号','Your reference')+' <b>'+esc(ref)+'</b></div>':''
    const codes=[...new Set([it.oe,...(it.oes||[]),...(it.cross||[])].filter(Boolean))]
    const label=esc([it.matchedCode || it.matched,it.displayModel||model].filter(Boolean).join(' · '))
    return '<article class="match"><a href="'+href+'"><img src="'+img(it)+'" loading="lazy" alt="'+label+'"></a><div><h3><a href="'+href+'">'+label+'</a> '+(it.exact||it.matched?'<small>'+(confirm?t('编号命中，适配待确认','Match found. Check fitment.'):t('精确匹配','Exact match'))+'</small>':'')+'</h3>'+reference+(it.oe?'<b>'+t('主 OE','Primary OE')+' '+esc(it.oe)+'</b>':'')+'<p>'+esc([it.name,(it.models||[]).join(' / ')].filter(Boolean).join(' · '))+'</p>'+
      (it.note?'<p>'+esc(it.note)+'</p>':'')+
      (codes.length>1?'<details><summary>'+t('查看参考编号','OE references')+' ('+codes.length+')</summary>'+esc(codes.join(' · '))+'</details>':'')+'</div><div class="actions">'+action+'<a href="'+prefix+'/account.html?favorite='+encodeURIComponent(model)+'">☆ '+t('收藏','Save')+'</a></div></article>'
  }
  function sync(kw){
    const u=new URL(location.href)
    if(kw)u.searchParams.set('q',kw);else u.searchParams.delete('q')
    u.hash='';history.replaceState(null,'',u)
  }
  $('closeResults').onclick=()=>{searchCall?.abort();$('results').hidden=true;sync('');q.value='';q.focus()}
  form.onsubmit=async e=>{
    e.preventDefault();hide()
    const kw=q.value.trim();if(!kw)return
    searchCall?.abort();searchCall=new AbortController()
    const smart=ai?.active()
    sync(smart?"":kw);$('results').hidden=false;out.textContent=ui('searching')
    try{
      const {results,ai:state}=smart?await ai.search(kw,searchCall.signal):await load(query(kw),searchCall.signal)
      const review=results.filter(it=>isCode(it,kw)).length>1
      const refs=results.map(it=>isCode(it,kw)&&(review||kw!==it.oe&&kw!==it.model)?referenceInput(kw):'')
      out.classList.toggle('comparing',review)
      out.innerHTML=results.map((it,i)=>row(it,i,refs[i],review)).join('')||'<p style="color:#28364a">'+esc(t('没有匹配的产品。','No products found'))+' <a class="arrow" href="'+esc(cart.ask(kw))+'">'+t('联系核对','Ask us to check')+' →</a></p>'
      if(smart&&ai.label(state)){
        const note=document.createElement("p");note.setAttribute("role","status");note.textContent=ai.label(state);note.style.color="#28364a"
        if(!results.length)out.replaceChildren()
        out.prepend(note)
      }
      if(review)out.prepend(cart.notice(referenceInput(kw)))
      out.onclick=e=>{
        const button=e.target.closest('[data-index]');if(!button)return
        const item=results[button.dataset.index]
        const ref=refs[button.dataset.index]
        if(cart.add({fromCatalog:true,model:item.model,oe:item.oe,refs:ref?[ref]:[],qty:1})){
          button.textContent=t('已加入 ✓','Added ✓');button.disabled=true
        }else location.href=prefix+'/quote.html'
      }
      if(!smart)Promise.resolve(window.bywopSession).then(()=>{if(window.bywopUser)fetch('/api/me',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'history',query:kw})}).catch(()=>{})})
    }catch(err){if(err.name==='AbortError')return;out.textContent=ui('loadFail')}
    $('results').scrollIntoView({block:'start',behavior:reduce?'instant':'smooth'})
  }
  document.querySelectorAll('[data-query]').forEach(el=>el.onclick=()=>{q.value=el.dataset.query;form.requestSubmit()})
  const kw=new URLSearchParams(location.search).get('q')
  if(kw){q.value=kw.slice(0,120);form.requestSubmit()}
})
