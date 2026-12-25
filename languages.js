// Used by the HTML renderer, sitemap and language picker.
;(function(root){
  // Homepage URLs are independent of the established catalog prefixes.
  const primary='en'
  const markets={
    en:{tag:'en',name:'English',prefix:'/en',home:'/'},
    zh:{tag:'zh-CN',name:'简体中文',prefix:'',home:'/zh-CN/'},
    es:{tag:'es-419',hreflang:'es',name:'Español (Latinoamérica)',prefix:'/es-419',home:'/es-419/'},
    ru:{tag:'ru',name:'Русский',prefix:'/ru',home:'/ru/'}
  }
  const key=value=>{
    const k=String(value||'').trim().toLowerCase().split(/[-_]/)[0]
    return Object.hasOwn(markets,k)?k:primary
  }
  const prefix=/^\/(en|zh-CN|es-419|ru|ru-RU|pt-BR|pt-PT|pt)(?=\/|$)/i
  function pathOf(path){
    path=path.replace(prefix,'')||'/'
    if(/^\/(?:app|index|home|home-en|zh)\.html$/.test(path))return '/'
    return path.replace(/^\/login\.html$/,'/login')
  }
  function link(raw,lang,explicit=false){
    if(!/^\/(?!\/)/.test(raw))return raw
    const u=new URL(raw,'https://www.bestoilpump.com')
    const path=pathOf(u.pathname)
    if(!/^\/(?:(?:parts|oe|news|about|service|login|register|search)(?:\/.*)?|(?:account|privacy|batch|quote|recovery)\.html)?$/.test(path)||/^\/news\/img-/.test(path))return raw
    const market=markets[key(lang)]
    u.pathname=path==='/'?market.home:market.prefix+path
    u.searchParams.delete('locale')
    u.searchParams.delete('lang')
    if(explicit&&lang==='zh'&&path!=='/')u.searchParams.set('lang','zh-CN')
    return u.pathname+u.search+u.hash
  }
  function alternateLinks(path){
    const links=Object.entries(markets).map(([code,m])=>[m.hreflang||m.tag,link(path,code)])
    links.push(['x-default',link(path,primary)])
    return links
  }
  // Formatting belongs to the lookup key only. Keep supplier codes as strings.
  function referenceInput(value) {
    return String(value ?? '').normalize('NFKC').trim()
      .replace(/^(?:масляный насос|маслонасос)(?:\s+для)?\s+/i,'')
      .replace(/^(?:номер\s+)?(?:ОЕ|OE)(?:\s*(?:номер|No\.?))?[\s:#-]+/i,'')
      .replace(/^(?:OEM?|O\.E\.)(?:\s*(?:no\.?|number|号))?[\s:#-]+/i,'')
      .replace(/^(?:oil pump|bomba de (?:aceite|óleo)|机油泵)\s+/i,'')
      .replace(/\s+(?:oil pump|масляный насос|маслонасос|bomba de (?:aceite|óleo)|机油泵)$/i,'')
      .replace(/[‐‑‒–—−]/g,'-').trim()
  }
  const codeKey = value => referenceInput(value).toUpperCase().replace(/[\s._\/-]+/g,'')
  const refId = value => 'ref-' + encodeURIComponent(String(value)).replaceAll('%','_')
  // Normalize only human-entered vehicle words, never the stored part/engine identifiers.
  const ruVehicles={
    тойота:'toyota',хендай:'hyundai',хёндэ:'hyundai',хенде:'hyundai',хундай:'hyundai',киа:'kia',кия:'kia',
    мицубиси:'mitsubishi',митсубиси:'mitsubishi',фольксваген:'volkswagen',бьюик:'buick',дженерал:'general',моторс:'motors',ниссан:'nissan',
    мазда:'mazda',рено:'renault',пежо:'peugeot',исузу:'isuzu',форд:'ford',сузуки:'suzuki',ауди:'audi',
    дайхатсу:'daihatsu',роуве:'roewe',хонда:'honda',шевроле:'chevrolet',опель:'opel',дэу:'daewoo',
    астра:'astra',гольф:'golf',поло:'polo',джетта:'jetta',пассат:'passat',королла:'corolla',
    акцент:'accent',лачетти:'lacetti',камри:'camry',солярис:'solaris',фокус:'focus',лансер:'lancer'
  }
  function vehicleInput(value,lang){
    if(lang!=='ru')return value
    const words=String(value||'').replace(/[а-яё]+/giu,w=>ruVehicles[w.toLowerCase()]||w)
    return words.replace(/(\d),(\d)/g,'$1.$2')
  }
  const api={vehicleInput,markets,primary,key,pathOf,link,alternateLinks,codeKey,referenceInput,refId}
  if(typeof module!=='undefined'){module.exports=api;return}
  const current=new URL(location.href)
  const selected=current.searchParams.get('locale')||current.searchParams.get('lang')
  const route=current.pathname.match(prefix)?.[1]
  let saved
  try{saved=localStorage.getItem('zjl_lang')}catch{}
  // A direct visit to an indexed URL must keep the language of its server HTML.
  const catalogLang=document.documentElement.dataset.catalogLang
  const home=pathOf(current.pathname)==='/'
  const fixed=/^\/(?:oe|parts|news|about|service|batch\.html|privacy\.html)(?:\/|$)/.test(current.pathname)
  const routeLang=route||(home?primary:'zh')
  const lang=key(selected||route||(home||fixed?routeLang:null)||saved||catalogLang||primary)
  function remember(k){try{localStorage.setItem('zjl_lang',markets[k].tag)}catch{}}
  if(selected||route||(!saved&&catalogLang)||/^pt(?:[-_]|$)/i.test(saved))remember(lang)
  const relative=()=>location.pathname+location.search+location.hash
  if(lang!==key(document.documentElement.lang)||key(routeLang)!==lang||(selected&&!['zh-CN','zh'].includes(selected))){
    const dest=link(relative(),lang,true)
    if(dest!==relative())location.replace(dest)
  }
  root.bywopLang=lang
  root.BYWOPLanguages={...api,lang,
    url:path=>link(path,lang,lang==='zh'&&/^\/(quote|batch|account|privacy|recovery)\.html/.test(path)),
    change(k){
      const next=key(k)
      remember(next)
      location.assign(link(relative(),next,true))
    }}
})(globalThis)

