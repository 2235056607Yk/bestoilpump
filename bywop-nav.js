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
  const {lang,markets,url,change}=window.BYWOPLanguages
  const {prefix}=markets[lang],zh=lang==='zh'
  const tr=window.bywopLabel
  const link=(href,z,e)=>'<a href="'+url(href)+'">'+tr(z,e)+'</a>'
  const entry=url('/')
  const catalog=link(prefix+'/parts/','产品中心','Products')
  const choices=catalog+link(entry+'#searchForm','OE 查询','OE search')+link('/batch.html?lang='+lang,'批量查询','Batch lookup')+link(prefix+'/oe/','型号总览','All models')
  const factory=link(entry+'#factorySection','生产制造','Manufacturing')
  const about=link(prefix+'/about','公司介绍','Company profile')+link(prefix+'/about#qualifications','企业资质','Quality credentials')+link(prefix+'/news','企业新闻','News')+link(entry+'#contact','联系我们','Contact')
  const support=link(prefix+'/service','服务支持','Support')
  const adminText={zh:'管理员后台',en:'Admin Portal',es:'Administración',ru:'Панель администратора'}[lang]
  const portal='<a class="bn-portal" href="/admin?lang='+markets[lang].tag+'">'+adminText+'</a>'
  const account='<div class="bn-identity">'+link('/login?lang='+lang,'登录','Log in')+link('/register?lang='+lang,'注册账号','Sign up')+portal+'</div>'
  const group=(label,items,cls='')=>'<details class="'+cls+'"><summary>'+label+' <span aria-hidden="true">⌄</span></summary><div class="bn-drop">'+items+'</div></details>'
  const options=Object.entries(markets).map(([k,v])=>'<option value="'+v.tag+'" '+(k===lang?'selected':'')+'>'+v.name+'</option>').join('')
  bar.innerHTML='<div class="bn-row"><a class="bn-logo" href="'+entry+'"><img alt="BYWOP" src="/brand-wordmark-light.png" width="154" height="31"></a><nav>'+
    group(tr('产品中心','Products'),choices)+factory+group(tr('关于缤元','About us'),about)+support+'</nav><div class="bn-end">'+
    '<label class="bn-lang">'+(zh?'中文':lang==='ru'?'РУС':lang.toUpperCase())+' ⌄<select aria-label="'+tr('语言','Language')+'">'+options+'</select></label>'+
    group('<span class="bn-user">'+tr('个人中心','Account')+'</span>',account,'bn-account')+
    '<a class="bn-quote" href="'+url('/quote.html')+'">'+(innerWidth<=540?tr('询价','Quote'):tr('立即询价','Request a quote'))+' <span class="bn-badge" data-quote-count hidden></span><span class="bn-arrow">↗</span></a>'+
    '<details class="bn-mobile"><summary aria-label="'+tr('菜单','Menu')+'">☰</summary><div class="bn-drop">'+choices+factory+about+support+account+'</div></details></div></div>'
  function count(){const n=window.BYWOPQuote?.count?.()||0; const el=bar.querySelector('[data-quote-count]');el.hidden=!n;el.textContent=n||''}
  count();document.addEventListener('bywop:quote',count);window.addEventListener('load',count)
  bar.querySelector('select').onchange=e=>change(e.target.value)
  document.addEventListener('click',e=>bar.querySelectorAll('details[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('a'))d.open=false}))
  document.addEventListener('keydown',e=>{if(e.key==='Escape')bar.querySelectorAll('details[open]').forEach(d=>{d.open=false;d.querySelector('summary').focus()})})
  window.addEventListener('scroll',()=>bar.classList.toggle('bn-compact',scrollY>80),{passive:true})
  window.bywopSession=fetch('/api/me',{cache:'no-store'}).then(r=>r.json()).then(({user})=>{
    if(!user)return
    window.bywopUser=user
    bar.querySelector('.bn-user').setAttribute('translate','no')
    bar.querySelector('.bn-user').textContent=user.username
    if(user.admin){
      bar.classList.add('bn-staff')
      bar.querySelector('.bn-quote').insertAdjacentHTML('afterend',portal)
    }
    bar.querySelectorAll('.bn-identity').forEach(el=>{
      el.innerHTML=link('/account.html?lang='+lang,'个人中心','My account')+(user.admin&&el.closest('.bn-account')?'':portal)+'<button type="button">'+tr('退出登录','Log out')+'</button>'
      el.querySelector('button').onclick=async()=>{const r=await fetch('/api/logout',{method:'POST'});if(r.ok)location.replace(entry)}
    })
  }).catch(()=>{})
})()
