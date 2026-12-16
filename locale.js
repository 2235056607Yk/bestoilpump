(() => {
  const lang=window.bywopLang
  const get=fetch('/locales/'+lang+'.json').then(r=>{if(!r.ok)throw Error();return r.json()})
  const ready=document.readyState==='loading'?new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true})):Promise.resolve()
  Promise.all([get,ready]).then(([messages])=>{
    const root=document.documentElement
    root.lang=lang
    root.dir=lang==='ar'?'rtl':'ltr'
    root.classList.add('localized')
    const dict=new Map(Object.entries(messages).map(([k,v])=>[k.toLowerCase(),v]))
    const find=k=>dict.get(k.toLowerCase())
    const translate=source=>{
      const key=String(source).trim().replace(/\s+/g,' ')
      if(!/[a-z]/i.test(key))return source
      const core=key.replace(/^[←↗☆]+\s*|\s*[✓→↗×▾▴*]+$/gu,'')
      let value=find(key)
      if(!value&&core!==key&&find(core))value=key.replace(core,()=>find(core))
      if(!value){
        let m
        if(key.startsWith('Requested: '))value=find('Requested:')+key.slice(10)
        else if((m=key.match(/^([\d,]+) (models|interchangeable OE numbers)(.*)$/i)))value=m[1]+' '+find(m[2])+m[3].replace(/OE numbers/i,find('OE numbers')).replace('Check OE references and vehicle applications',find('Check OE references and vehicle applications'))
        else if((m=key.match(/^([\d,]+) product models · ([\d,]+) OE numbers · (\d+) categories$/)))value=m[1]+' '+find('Product models')+' · '+m[2]+' '+find('OE numbers')+' · '+m[3]+' '+find('Categories')
        else if((m=key.match(/^(\d+) products · (\d+) pcs$/)))value=m[1]+' '+find('Products')+' · '+m[2]+' '+find('Pieces')
        else if((m=key.match(/^(\d+) of (\d+) rows matched$/)))value=find('Matches')+' · '+m[1]+' / '+m[2]
        else if((m=key.match(/^(\d+ \/ \d+) (processed\..*)$/)))value=m[1]+' '+(find(m[2])||m[2])
        else if((m=key.match(/^(Reference|Saved|OE references) (.+)$/)))value=find(m[1])+' '+m[2]
        else if((m=key.match(/^(.*) (oil pumps|quantity)$/i)))value=m[1]+' '+find(m[2])
        else if((m=key.match(/^(.+) · \d+ \/ \d+$/))&&find(m[1]))value=key.replace(m[1],find(m[1]))
        else if(key.includes('Oil pump'))value=key.replace('Oil pump',find('Oil pump'))
        else if(key.endsWith(' | BYWOP')||key.endsWith(' · BYWOP'))value=(find(key.slice(0,-8))||key.slice(0,-8))+' · BYWOP'
      }
      return value?source.replace(source.trim(),()=>value):source
    }
    window.bywopText=translate
    function link(a){
      const href=a.getAttribute('href')
      if(!href?.startsWith('/')||href.startsWith('//'))return
      const u=new URL(href,location.origin)
      if(!/^\/(en(\/|$)|parts(\/|$)|oe(\/|$)|news(\/|$)|about|service|login|register|account\.html|privacy\.html|batch\.html|quote\.html|recovery\.html|$)/.test(u.pathname))return
      if(/^\/(parts|oe|news|about|service)(\/|$)/.test(u.pathname))u.pathname='/en'+u.pathname
      if(u.pathname==='/')u.pathname='/en/'
      const mode=/^\/en\/.+/.test(u.pathname)?'locale':'lang'
      u.searchParams.delete(mode==='lang'?'locale':'lang')
      u.searchParams.set(mode,lang)
      const target=u.pathname+u.search+u.hash
      if(href!==target)a.setAttribute('href',target)
    }
    const skip='script,style,noscript,option,textarea,[translate=no],#identity,#history,#inquiries strong,.rfq-item b,code,.fit,.cross-list'
    const processed=new WeakMap()
    function update(node){
      if(node.nodeType===3){
        if(!node.parentElement||node.parentElement.closest(skip)||processed.get(node)===node.data)return
        const text=translate(node.data)
        processed.set(node,text)
        if(text!==node.data)node.data=text
      }else if(node.nodeType===1){
        if(node.matches(skip))return
        if(node.tagName==='A')link(node)
        for(const name of ['placeholder','aria-label','title','alt']){
          const s=node.getAttribute(name)
          if(!s)continue
          const v=translate(s)
          if(s!==v)node.setAttribute(name,v)
        }
        for(const child of node.childNodes)update(child)
      }
    }
    const observe=new MutationObserver(changes=>{
      for(const change of changes){
        if(change.type==='attributes'){
          if(change.attributeName==='href')link(change.target)
          else{
            const v=change.target.getAttribute(change.attributeName)
            if(v&&translate(v)!==v)change.target.setAttribute(change.attributeName,translate(v))
          }
        }else if(change.type==='characterData')update(change.target)
        else for(const node of change.addedNodes)update(node)
      }
    })
    update(document.body)
    const nf=document.querySelector('.nf-search')
    if(nf){
      nf.action='/en/'
      const hidden=document.createElement('input')
      hidden.type='hidden';hidden.name='lang';hidden.value=lang;nf.append(hidden)
    }
    const query=document.getElementById('q')
    if(query)query.placeholder=find('OE number or vehicle')
    const main=document.querySelector('.hero h1')
    if(main)main.textContent=find('Automotive Oil Pump Manufacturer')
    const heading=document.querySelector('h1')
    if(heading&&heading.textContent.trim())document.title=heading.textContent.trim()+' · BYWOP'
    observe.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:['href','placeholder','aria-label']})
    root.dataset.localeReady=lang
  }).catch(()=>{document.documentElement.dataset.localeError='true'})
})()
