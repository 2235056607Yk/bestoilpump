(() => {
  'use strict'
  const bar = document.getElementById('bywop-nav')
  if (!bar || bar.dataset.ready) return
  bar.dataset.ready = '1'
  if (!document.querySelector('link[href="/bywop-nav.css"]')) {
    const link=document.createElement('link')
    link.rel='stylesheet';link.href='/bywop-nav.css';document.head.append(link)
  }
  if (!window.BYWOPQuote && !document.querySelector('script[src="/quote.js"]')) {
    const js=document.createElement('script');js.src='/quote.js';document.head.append(js)
  }
  const languages={zh:'中文',en:'English',es:'Español',fr:'Français',de:'Deutsch',pt:'Português',ru:'Русский',ja:'日本語',ko:'한국어',ar:'العربية',hi:'हिन्दी',it:'Italiano',tr:'Türkçe',vi:'Tiếng Việt',th:'ไทย',id:'Bahasa Indonesia'}
  const url=new URL(location.href)
  const path=url.pathname.replace(/^\/en(?=\/|$)/,'')||'/'
  const home=['/','/app.html'].includes(path)
  const english=/^\/en(\/|$)/.test(url.pathname)
  const primary=home||/^\/(oe|parts|about|service|news)(\/|$)/.test(path)
  let saved
  try{saved=localStorage.getItem('zjl_lang')}catch{}
  const request=url.searchParams.get('locale')||url.searchParams.get('lang')
  let lang=(request || (english?'en':primary?'zh':saved) || navigator.language || 'zh').toLowerCase().split('-')[0]
  if(!Object.hasOwn(languages,lang)) lang='en'
  window.bywopLang=lang
  if(lang!=='zh'&&lang!=='en'){
    if(primary&&!home&&!english){
      url.pathname='/en'+path;url.searchParams.delete('lang');url.searchParams.set('locale',lang)
      location.replace(url.href);return
    }
    const script=document.createElement('script')
    script.src='/locale.js'
    document.head.append(script)
  }
  if(request||english)try{localStorage.setItem('zjl_lang',lang)}catch{}
  const zh=lang==='zh', prefix=zh?'':'/en'
  const tr=(z,e)=>zh?z:e
  const link=(href,z,e)=>'<a href="'+href+'">'+tr(z,e)+'</a>'
  const extra=lang==='zh'||lang==='en'?'':'?lang='+lang
  const entry=prefix+'/'+extra
  const catalog=link(prefix+'/parts/'+extra,'产品中心','Products')
  const choices=catalog+link(entry+'#searchForm','OE 查询','OE search')+link('/batch.html?lang='+lang,'批量查询','Batch lookup')+link(prefix+'/oe/','型号总览','All models')
  const factory=link(entry+'#factorySection','生产制造','Manufacturing')
  const about=link(prefix+'/about','公司介绍','Company profile')+link(prefix+'/about#qualifications','企业资质','Quality credentials')+link(prefix+'/news','企业新闻','News')+link(entry+'#contact','联系我们','Contact')
  const support=link(prefix+'/service','服务支持','Support')
  const account='<div class="bn-identity">'+link('/login?lang='+lang,'登录','Log in')+link('/register?lang='+lang,'注册账号','Sign up')+'</div>'
  const group=(label,items,cls='')=>'<details class="'+cls+'"><summary>'+label+' <span aria-hidden="true">⌄</span></summary><div class="bn-drop">'+items+'</div></details>'
  const options=Object.entries(languages).map(([k,v])=>'<option value="'+k+'" '+(k===lang?'selected':'')+'>'+v+'</option>').join('')
  bar.innerHTML='<div class="bn-row"><a class="bn-logo" href="'+entry+'"><img alt="BYWOP" src="/brand-wordmark-light.png" width="154" height="31"></a><nav>'+
    group(tr('产品中心','Products'),choices)+factory+group(tr('关于缤元','About us'),about)+support+'</nav><div class="bn-end">'+
    '<label class="bn-lang">'+(zh?'中文':lang.toUpperCase())+' ⌄<select aria-label="Language">'+options+'</select></label>'+
    group('<span class="bn-user">'+tr('个人中心','Account')+'</span>',account,'bn-account')+
    '<a class="bn-quote" href="/quote.html?lang='+lang+'">'+(innerWidth<=540?tr('询价','Quote'):tr('立即询价','Request a quote'))+' <span class="bn-badge" data-quote-count hidden></span><span class="bn-arrow">↗</span></a>'+
    '<details class="bn-mobile"><summary aria-label="'+tr('菜单','Menu')+'">☰</summary><div class="bn-drop">'+choices+factory+about+support+account+'</div></details></div></div>'
  function count(){const n=window.BYWOPQuote?.count?.()||0; const el=bar.querySelector('[data-quote-count]');el.hidden=!n;el.textContent=n||''}
  count();document.addEventListener('bywop:quote',count);window.addEventListener('load',count)
  bar.querySelector('select').onchange=e=>{
    const l=e.target.value
    try{localStorage.setItem('zjl_lang',l)}catch{}
    if(primary) url.pathname=(l==='zh'?'':'/en')+(home?'/':path)
    url.searchParams.delete('locale')
    url.searchParams.delete('lang')
    if(primary&&!home&&l!=='en'&&l!=='zh')url.searchParams.set('locale',l)
    else if(!primary||l!=='en')url.searchParams.set('lang',l)
    location.assign(url.href)
  }
  document.addEventListener('click',e=>bar.querySelectorAll('details[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('a'))d.open=false}))
  document.addEventListener('keydown',e=>{if(e.key==='Escape')bar.querySelectorAll('details[open]').forEach(d=>{d.open=false;d.querySelector('summary').focus()})})
  window.addEventListener('scroll',()=>bar.classList.toggle('bn-compact',scrollY>80),{passive:true})
  window.bywopSession=fetch('/api/me',{cache:'no-store'}).then(r=>r.json()).then(({user})=>{
    if(!user)return
    window.bywopUser=user
    bar.querySelector('.bn-user').setAttribute('translate','no')
    bar.querySelector('.bn-user').textContent=user.username
    bar.querySelectorAll('.bn-identity').forEach(el=>{
      el.innerHTML=link('/account.html?lang='+lang,'个人中心','My account')+(user.admin?link('/admin','管理后台','Admin'):'')+'<button type="button">'+tr('退出登录','Log out')+'</button>'
      el.querySelector('button').onclick=async()=>{const r=await fetch('/api/logout',{method:'POST'});if(r.ok)location.replace(entry)}
    })
  }).catch(()=>{})
})()
