'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {parse,serialize,parseFragment}=require('parse5')
const {key,link,pathOf,markets,primary,alternateLinks}=require('../../languages')
const translator=require('../../locale')
const messages={zh:{},en:{},es:require('../../locales/es.json'),ru:require('../../locales/ru.json')}
const BASE='https://www.bestoilpump.com'
const views={
  app:['/'],login:['/login','账号登录','Account login'],register:['/register','注册账号','Create account'],
  account:['/account.html','个人中心','My account'],recovery:['/recovery.html','找回密码','Password recovery'],
  quote:['/quote.html','询价清单','Request a quote'],batch:['/batch.html','批量 OE 查询','Batch OE lookup'],
  privacy:['/privacy.html','隐私与数据使用说明','Privacy and data use']
}
const englishAuth={
  '账号登录':'Account login','账号':'Username','密码':'Password','自动登录':'Keep me signed in','登录':'Log in',
  '注册账号':'Create account','忘记密码？':'Forgot password?','先去查 OE 码':'Search by OE number',
  '注册后可保存收藏与查询记录。':'Create an account to save products and review past searches.',
  '找回密码需先在个人中心验证邮箱。':'Password recovery requires an email address verified in My account.',
  '账号（3–32 位，字母、数字或下划线）':'Username (3–32 letters, numbers or underscores)',
  '密码（至少 8 位）':'Password (at least 8 characters)','确认密码':'Confirm password',
  '注册':'Sign up','已有账号，去登录':'Already have an account? Log in'
}
const get=(node,name)=>node?.attrs?.find(a=>a.name===name)?.value
function set(node,name,value){
  const attr=node.attrs.find(a=>a.name===name)
  if(attr)attr.value=value
  else node.attrs.push({name,value})
}
const safeJson=value=>JSON.stringify(value).replace(/</g,'\\u003c')
function render(html,lang,view){
  const tree=parse(html), root=tree.childNodes.find(n=>n.tagName==='html')
  const head=root.childNodes.find(n=>n.tagName==='head')
  const title=head.childNodes.find(n=>n.tagName==='title')
  const canonical=head.childNodes.find(n=>get(n,'rel')==='canonical')
  const page=views[view]?.[0]||pathOf(new URL(get(canonical,'href')||'/',BASE).pathname)
  const zh=lang==='zh', t=translator(messages[lang],lang), local=raw=>link(raw,lang)
  const absolute=raw=>raw.startsWith(BASE+'/')?BASE+local(raw.slice(BASE.length)):raw
  const auth=view==='login'||view==='register'
  function label(s){
    if(!zh&&s==='玉环缤元机械有限公司 BYWOP')return t('Yuhuan Binyuan Machinery Co., Ltd.')+' · BYWOP'
    if(zh&&s==='Parts list')return '询价清单'
    if(zh&&s==='Website')return '网站'
    if(zh&&s==='search')return '搜索'
    if(s.includes(BASE+'/oe/')||s.includes(BASE+'/en/oe/'))s=s.replace(/https:\/\/www\.bestoilpump\.com\/[^\s]+/,absolute)
    return t(auth&&!zh?englishAuth[s.trim()]||s:s)
  }
  const id=markets[lang].tag
  set(root,'lang',id)
  if(!zh&&lang!=='en')set(root,'class',((get(root,'class')||'')+' localized').trim())
  head.childNodes=head.childNodes.filter(n=>!['canonical','alternate'].includes(get(n,'rel')))
  if(view==='privacy'){
    const main=root.childNodes.find(n=>n.tagName==='body').childNodes.find(n=>n.tagName==='main')
    main.childNodes=main.childNodes.filter(n=>n.tagName!=='section'||get(n,'lang')===(zh?'zh-CN':'en'))
    set(main.childNodes.find(n=>n.tagName==='section'),'lang',id)
  }
  function jsonData(k,v){
    if(lang==='ru'){
      // Keep legal names, contact details, product identifiers and Schema.org types intact.
      if(k==='knowsAbout'&&Array.isArray(v)&&v.includes('机油泵总成'))return ['Автомобильные масляные насосы','Масляные насосы в сборе','Подбор по номеру OE']
      if(k==='jobTitle'&&v==='法定代表人')return 'Законный представитель'
      if(k==='propertyID'&&v==='统一社会信用代码')return 'Единый код общественной кредитоспособности'
      if(k==='addressRegion'&&v==='浙江省')return 'Чжэцзян'
      if(k==='addressLocality'&&v==='玉环市')return 'Юйхуань'
      if(k==='streetAddress'&&v==='玉环市坎门街道科技工业园区')return 'Каньмэнь, Научно-технологический промышленный парк'
      if(k==='contactType'&&v==='sales')return 'Отдел продаж'
      if(k==='areaServed'&&v==='Worldwide')return 'Весь мир'
    }
    if(typeof v!=='string')return v
    if(k==='url'&&this['@id']===BASE+'/#organization')return BASE+markets[primary].home
    if(k==='target'&&v.includes('{search_term_string}'))return BASE+local('/')+'?q={search_term_string}'
    if(['url','item','target','@id'].includes(k)&&v.startsWith(BASE+'/')&&!v.includes('#organization'))return absolute(v)
    if(k==='inLanguage')return id
    if(k==='name'&&!zh&&v.includes('机油泵制造商与 OE'))return t('Automotive Oil Pumps & OE Lookup | BYWOP')
    if(['description','name','headline'].includes(k)){
      if(!zh&&v==='全部配件')return t('Products')
      if(!zh&&v==='玉环缤元机械有限公司')return 'Yuhuan Binyuan Machinery Co., Ltd.'
      return t(v)
    }
    return v
  }
  function visit(node,protectedText=false){
    if(node.nodeName==='#text'){
      if(!protectedText)node.value=label(node.value)
      else if(lang==='ru'&&view==='app'&&['p','span'].includes(node.parentNode?.tagName)){
        // The fixed homepage cards have translate=no to keep adjacent engine codes verbatim.
        const token=node.value.trim()
        if(Object.hasOwn(messages.ru,token))node.value=node.value.replace(token,()=>messages.ru[token])
      }
      return
    }
    if(lang==='ru'&&node.tagName==='noscript'&&node.childNodes[0]?.nodeName==='#text'){
      const fallback=parseFragment(node.childNodes[0].value)
      for(const child of fallback.childNodes)visit(child)
      node.childNodes[0].value=serialize(fallback)
      return
    }
    if(node.tagName==='script'){
      if(lang==='ru'&&/^\/(?:bywop-(?:nav|home|ai)|catalog|member)\.js(?:\?.*)?$/.test(get(node,'src')||'')){
        set(node,'src',get(node,'src').split('?')[0]+'?v=ru-text-20261225')
      }
      if(get(node,'type')==='application/ld+json'&&node.childNodes.length){
        const payload=node.childNodes[0]
        try{payload.value=safeJson(JSON.parse(payload.value,jsonData))}catch{}
      }
      return
    }
    if(['style','code'].includes(node.tagName))return
    // Only format the marked statistics, never OE, year or engine identifiers.
    if(view==='app' && get(node,'data-area')){
      node.childNodes[0].value=Number(get(node,'data-area')).toLocaleString(id)+(lang==='ru'?' м²':' m²')
    }
    if(lang==='ru'&&view==='app'&&get(node,'data-query')==='CHEVROLET ASTRA - 1.4')set(node,'data-query',t('Chevrolet Astra 1.4'))
    if(view==='app' && get(node,'id')==='feature'){
      // The first slide (BY-1030) is in the HTML. Keep the rest independent of the catalog cards.
      const slugs=['by-1011','by-1172','by-1309','by-1532','by-1601','by1602','by-1607',
        'by-1608','by-1610','by-1618','by-1078','by-1007']
      const catalog=new Map(require('./oedata').snapshot().map(item=>[item.s,item]))
      const slides=slugs.map(slug=>catalog.get(slug)).filter(item=>item?.img && !item.img.endsWith('/placeholder.svg'))
        .map(({s,model,oe,img})=>({slug:s,model,oe,img}))
      set(node,'data-slides',safeJson(slides))
    }
    if(view==='app' && get(node,'id')==='codes'){
      node.childNodes[0].value=require('./catalog').codeCount(require('./oedata').snapshot()).toLocaleString(id)
    }
    const classes=(get(node,'class')||'').split(/\s+/)
    if(lang==='ru'&&classes.includes('cert-langs')){
      // Localize the controls only. The image is an unmodified bilingual scan.
      for(const button of node.childNodes.filter(n=>n.tagName==='button')){
        const name={zh:'Китайский',en:'Английский',both:'Оба'}[get(button,'data-side')]
        if(name){set(button,'lang',id);button.childNodes[0].value=name}
      }
    }
    if(classes.includes('zlf-links')){
      const support={
        zh:'网站搭建技术支持：',en:'Website development support: ',
        es:'Soporte técnico del sitio web: ',ru:'Техническая поддержка сайта: '
      }[lang]
      const phone='13906544073'
      const credit=parseFragment('<div class="zlf-web-support" translate="no" data-nosnippet>'+
        support+'<a href="tel:+86'+phone+'">'+phone+'</a></div>').childNodes[0]
      credit.parentNode=node
      node.childNodes.push(credit)
    }
    const protect=protectedText||get(node,'translate')==='no'||classes.some(k=>['fit','cross-list','cross-code'].includes(k))
    if(node.tagName==='a'&&get(node,'href')){
      const url=get(node,'href')
      const keepChinese=zh&&/^\/(quote|batch|account|privacy|recovery)\.html/.test(url)
      set(node,'href',url.startsWith('/')?link(url,lang,keepChinese):absolute(url))
    }
    if(node.tagName==='form'&&(classes.includes('nf-search')||get(node,'id')==='searchForm'))set(node,'action',local('/'))
    const alt=get(node,zh?'data-zh':'data-en')
    if(alt&&node.childNodes.length===1&&node.childNodes[0].nodeName==='#text')node.childNodes[0].value=alt
    if(!protect)for(const name of ['title','placeholder','alt','aria-label']){
      const value=get(node,name)
      if(value)set(node,name,label(value))
    }
    if(node.tagName==='meta'&&get(node,'content')){
      const key=get(node,'property')||get(node,'name')
      if(['og:title','og:description','description','twitter:title','twitter:description'].includes(key))set(node,'content',t(get(node,'content')))
      if(key==='og:url')set(node,'content',BASE+local(page))
      if(key==='og:locale')set(node,'content',({zh:'zh_CN',en:'en_US',es:'es_419',ru:'ru_RU'})[lang])
    }
    for(const child of node.childNodes||[])visit(child,protect)
  }
  visit(root)
  if(views[view]?.[1])title.childNodes[0].value=(zh?views[view][1]:t(views[view][2]))+' | BYWOP'
  if(!head.childNodes.some(n=>get(n,'name')==='description')){
    const meta=parseFragment('<meta name="description">').childNodes[0]
    const descriptions={
      quote:['提交产品型号、OE 号和数量，向缤元询价。','Add a model or OE number and quantity. No account required.'],
      batch:['批量核对 OE 号或产品型号，将匹配的产品加入询价单。','Paste one OE number or BYWOP model per line. Add a quantity in the second column if needed.'],
      privacy:['了解产品查询、询价、账号和联系信息的使用方式。','How BYWOP handles account, search and quote information.']
    }
    const d=descriptions[view]
    set(meta,'content',d?(zh?d[0]:t(d[1])):title.childNodes[0].value)
    head.childNodes.push(meta)
  }
  if(canonical||views[view]){
    const links='<link rel="canonical" href="'+BASE+local(page)+'">'+
      alternateLinks(page).map(([tag,url])=>'<link rel="alternate" hreflang="'+tag+'" href="'+BASE+url+'">').join('')
    head.childNodes.push(...parseFragment(links).childNodes)
  }
  if(view==='app'&&!head.childNodes.some(n=>get(n,'property')==='og:url')){
    head.childNodes.push(...parseFragment('<meta property="og:url" content="'+BASE+local('/')+'">').childNodes)
  }
  const boot='<script src="/languages.js?v=ru-text-20261225"></script><script type="application/json" id="by-messages">'+safeJson(messages[lang])+'</script><script src="/locale.js?v=ru-20261225"></script>'
  const charset=head.childNodes.findIndex(n=>get(n,'charset'))
  head.childNodes.splice(charset+1,0,...parseFragment(boot).childNodes)
  return serialize(tree)
}
function prepare(req,res){
  const q=req.query||{}
  if(q.json||q.img||q.who||q.page==='baidu')return false
  const view=/\/register(?:\/|\?|$)/.test(req.url||'')?'register':
    typeof q.view==='string'&&q.view!=='register'&&Object.hasOwn(views,q.view)?q.view:undefined
  const lang=key(q.locale||q.lang||q.market||(view==='app'?primary:'zh'))
  if(view==='app'&&(q.locale||q.lang)){
    // Legacy homepage links may include an OE query. Keep it, omit rewrite-only fields.
    const params=new URL(req.url,BASE).searchParams
    for(const name of ['lang','locale','market','view'])params.delete(name)
    res.setHeader('Location',markets[lang].home+(params.size?'?'+params:''))
    res.setHeader('Cache-Control','private, no-store')
    res.status(307).end()
    return true
  }
  // Resolve old locale parameters on public pages even without JavaScript.
  if(/^(?:pt|ru)(?:[-_]|$)/i.test(q.locale||q.lang||'')){
    const source=new URL(req.url,BASE)
    // Vercel appends rewrite captures to req.url. Do not leak these into the destination.
    const params=source.searchParams, route=pathOf(source.pathname)
    for(const name of ['market','view'])params.delete(name)
    if(/^\/(?:parts|oe)(?:\/|$)/.test(route)){
      for(const name of ['slug','group','list'])params.delete(name)
      if(/\/page\d+\/?$/.test(route))params.delete('page')
    }
    if(/^\/(?:service|about|news)(?:\/|$)/.test(route))params.delete('page')
    if(/^\/news\/[0-9]+\/?$/.test(route))params.delete('id')
    const current=source.pathname+source.search
    const dest=link(current,lang)
    if(dest!==current && !source.pathname.startsWith('/api/')){
      res.setHeader('Location',dest)
      res.setHeader('Cache-Control','private, no-store')
      res.status(307).end()
      return true
    }
  }
  q.lang=lang==='zh'?'zh':'en'
  req.publicLang=lang
  const send=res.send.bind(res)
  res.send=body=>send(typeof body==='string'&&/^\s*<!doctype html/i.test(body)?render(body,lang,view):body)
  if(!view||view==='register')return false
  const file=view==='app'&&lang!=='zh'?'home-en':view
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control','public,max-age=0,must-revalidate')
  const html=fs.readFileSync(path.join(__dirname,'views',file+'.html'),'utf8')
  res.status(200).send(view==='app'?html.replace('<!--by-quality-documents-->',()=>require('./certificate').certificate(lang!=='zh')):html)
  return true
}
module.exports={prepare,render}

