'use strict'
// Vercel serves dynamic product pages. Exercise the real handlers using the bundled catalog.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const {server}=require('./preview.cjs')
const {markets,link,pathOf}=require('../languages')
const data=require('../data/oe.json')
const {codesOf,codeCount}=require('../api/_lib/catalog')
const origin='https://www.bestoilpump.com'
const {applications,displayModel}=require('../api/_lib/fitment')
const tags=['en','zh-CN','es','ru','x-default']
const codes=['en','zh','es','ru']
const out=path.resolve(__dirname,'../../four-language-build')
function verify(s,page,code,xml){
  const links=[...s.matchAll(/<(?:xhtml:)?link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
  assert.deepEqual(links.map(m=>m[1]),tags,page)
  for(const [i,m] of links.entries()){
    assert.equal(m[2],origin+link(page,codes[i]||'en'),page)
    if(m[1]==='es')assert(m[2].startsWith(origin+'/es-419/'))
  }
  assert(!s.includes('hreflang="es-419"')&&!s.includes('hreflang="pt-BR"'))
  if(xml)return
  assert(s.includes('<html lang="'+markets[code].tag+'"'),page)
  assert(s.includes('rel="canonical" href="'+origin+link(page,code)+'"'),page)
  assert.match(s,/<title>[^<]+<\/title>/)
  assert.match(s,/<meta name="description" content="[^"]+"/)
  assert.doesNotMatch(s,/\{[nb]\}|undefined models|undefined products|NaN OE/)
  for(const m of s.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g))JSON.parse(m[1])
}
async function build(base){
  for(const dir of ['.','api','api/_lib','tools']){
    for(const file of fs.readdirSync(dir).filter(f=>/\.c?js$/.test(f)))
      new vm.Script(fs.readFileSync(path.join(dir,file),'utf8'),{filename:file})
  }
  assert.deepEqual(Object.keys(markets),codes)
  const ru=require('../locales/ru.json')
  for(const k of Object.keys(require('../locales/es.json')))assert(ru[k]?.trim(),k)
  const load=async route=>{
    const r=await fetch(base+route,{redirect:'manual'})
    assert.equal(r.status,200,route)
    return r.text()
  }
  const index=await load('/sitemap.xml'),urls=new Set()
  for(const m of index.matchAll(/<loc>([^<]+)<\/loc>/g)){
    const map=await load(new URL(m[1]).pathname)
    for(const u of map.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/gs)){
      const route=new URL(u[1]).pathname
      assert(!urls.has(route),route)
      urls.add(route)
      verify(u[0],pathOf(route),null,true)
    }
  }
  // Old Brazilian Portuguese links must preserve the English equivalent, not drop buyers on the homepage.
  for(const route of urls){
    if(route!=='/'&&!route.startsWith('/en/'))continue
    const legacy='/pt-BR'+pathOf(route)
    const r=await fetch(base+legacy+'?ref=0646132',{redirect:'manual'})
    assert.equal(r.status,308,legacy)
    assert.equal(r.headers.get('location'),route+'?ref=0646132',legacy)
  }
  const report={products:data.length,oe:codeCount(data),sitemap:urls.size,locales:{}}
  for(const code of codes){
    const {tag,prefix}=markets[code]
    const catalog=JSON.parse(await load('/api/parts?json=1&catalog=1&lang='+tag))
    assert.equal(catalog.items.length,data.length)
    for(const [i,d] of data.entries()){
      const r=catalog.items[i]
      assert.equal(r.model,d.model||'')
      assert.equal(r.oe,d.oe)
      assert.deepEqual(r.oes,codesOf(d))
      assert.deepEqual(r.models,applications(d,code))
      assert.equal(r.displayModel,displayModel(d,code))
      assert(urls.has(prefix+'/oe/'+d.s+'/'))
    }
    // Verify every product's actual HTML as well as the catalog JSON.
    const {parse}=require('parse5')
    for(const d of data){
      const route='/oe/'+d.s+'/'
      const html=await load(prefix+route)
      verify(html,route,code,false)
      const info=html.match(/<div class="oe-info">([^]*?)<\/table>/)?.[1]
      assert(info,tag+route)
      const list=[], walk=node=>{if(node.nodeName==='#text')list.push(node.value);node.childNodes?.forEach(walk)}
      walk(parse(info+'</table></div>'))
      for(const value of [displayModel(d,code),...codesOf(d),...applications(d,code)].filter(Boolean)){
        assert(list.includes(value),tag+route+' missing '+value)
      }
    }
    const brandPaths=[...urls].filter(k=>k.startsWith(prefix+'/parts/')&&k!==prefix+'/parts/').map(pathOf)
    const pages=['/','/about','/service','/news','/batch.html','/quote.html','/privacy.html','/login','/register','/recovery.html','/account.html','/parts/','/oe/','/oe/by-1030/',...brandPaths]
    if(data.length>200)pages.push('/oe/page2/')
    if(!process.env.VERCEL)fs.mkdirSync(path.join(out,tag),{recursive:true})
    for(const p of pages){
      const html=await load(link(p,code))
      verify(html,p,code,false)
      if(!process.env.VERCEL)fs.writeFileSync(path.join(out,tag,p==='/'?'index.html':p.slice(1).replace(/\//g,'_')+'.html'),html)
    }
    for(const q of ['646041','BY-1030','0646132']){
      const results=JSON.parse(await load('/api/search?q='+q+'&lang='+tag)).results
      assert(results.some(r=>r.model==='BY-1030'&&r.oes.includes('0646132')),tag+' '+q)
    }
    if(code==='ru'){
      const query=encodeURIComponent('Масляный насос для Шевроле Астра 1,4')
      const r=JSON.parse(await load('/api/search?q='+query+'&lang=ru'))
      assert(r.results.some(item=>item.model==='BY-1030'))
    }
    for(const miss of ['/parts/nonexistent/','/oe/unknown/','/parts/bc77696caad/page9999/','/news/987654321']){
      const r=await fetch(base+prefix+miss)
      assert.equal(r.status,404,tag+miss)
      const html=await r.text()
      assert(html.includes('<html lang="'+tag+'"'),tag+miss)
    }
    const noOE=await load(prefix+'/oe/by-1642/')
    assert(!noOE.includes('OE BY-1642')&&!noOE.includes('oe=BY-1642'))
    report.locales[tag]={pages:pages.length,alternate:tags[codes.indexOf(code)],products:catalog.items.length,detailPages:data.length}
    console.log(tag,report.locales[tag])
  }
  if(!process.env.VERCEL)fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))
  console.log('Sitemap URLs',urls.size,'OE references',report.oe)
}
const app=server().listen(0,'127.0.0.1',async()=>{
  try{await build('http://127.0.0.1:'+app.address().port)}
  catch(e){console.error(e.message.slice(0,280),e.stack.split('\n').filter(l=>/ at /.test(l)).slice(-4));process.exitCode=1}
  finally{app.close()}
})

