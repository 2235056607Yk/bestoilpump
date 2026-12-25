'use strict'
// Loopback-only test harness. No production database, mail provider or outbound fetch.
const fs=require('node:fs'), http=require('node:http'), path=require('node:path')
const config=require('../vercel.json')
for(const k of Object.keys(process.env))if(/^(DEEPSEEK_|TRANSLATE_|OPENAI_|BYWOP_|AI_|KV_|UPSTASH_|DATABASE_|POSTGRES_|NEON_|GITHUB_|SMTP_|RESEND_|VERCEL_|BLOB_|REDIS_|AUTH_)/.test(k))delete process.env[k]
process.env.AUTH_SECRET=require('node:crypto').randomUUID()
const original=global.fetch
global.fetch=(url,...args)=>{
  if(new URL(url).hostname!=='127.0.0.1')throw Error('Remote calls disabled in preview')
  return original(url,...args)
}
const root=path.resolve(__dirname,'..')
const types={html:'text/html',css:'text/css',js:'text/javascript',png:'image/png',svg:'image/svg+xml',webp:'image/webp',ico:'image/x-icon',jpg:'image/jpeg',txt:'text/plain',json:'application/json'}
function compile(r){
  const re=new RegExp('^'+r.source.replace(/\./g,'\\.').replace(/\/:path\+/g,'/(?<path>.+)').replace(/\/:path\*/g,'(?:/(?<path>.*))?').replace(/:([a-zA-Z]+)(?:\(([^)]+)\))?/g,(_,k,p)=>'(?<'+k+'>'+(p||'[^/]+')+')')+'$')
  return url=>{
    const match=re.exec(url.pathname)
    if(!match)return
    const dest=r.destination.replace(/:([a-zA-Z]+)[*+]?/g,(_,k)=>match.groups?.[k]||'')
    const u=new URL(dest,url)
    for(const [k,v] of url.searchParams)if(!u.searchParams.has(k))u.searchParams.append(k,v)
    return u
  }
}
const redirects=config.redirects.filter(r=>!r.has).map(r=>[compile(r),r.permanent?308:307])
const rewrites=config.rewrites.map(compile)
function server(){
 return http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1')
    const end=(code,data)=>{res.statusCode=code;res.end(data)}
    const json=(code,val)=>{res.setHeader('Content-Type','application/json');end(code,JSON.stringify(val))}
    res.setHeader('Cache-Control','no-store')
    if(!['GET','HEAD'].includes(req.method)){
      if(req.method==='POST'&&url.pathname==='/api/admin/users'&&url.searchParams.get('quotes')==='submit'){
        let data=''
        for await(const part of req){data+=part;if(data.length>1200000)return json(413,{})}
        const q=JSON.parse(data)
        if(!q.consent||!q.items?.length||!q.email?.includes('@')||!q.name?.trim()||!q.country?.trim()||q.items.some(x=>!Number.isInteger(x.qty)||x.qty<1))return json(400,{})
        return json(200,{id:'LOCAL-DEMO-1030',member:false})
      }
      if(url.pathname.endsWith('/service'))return json(200,{ok:true})
      return json(403,{})
    }
    for(const [rule,status] of redirects){
      const u=rule(url)
      if(u){res.setHeader('Location',u.pathname+u.search);return end(status)}
    }
    let route=url
    for(const rule of rewrites){const u=rule(url);if(u){route=u;break}}
    if(route.pathname==='/api/me')return json(200,{user:null,ready:true})
    if(/^\/api\/(?:oe|parts|register|sitemap|search)$/.test(route.pathname)){
      // Vercel preserves the public path but appends its rewrite fields to the query.
      req.url=url.pathname+route.search
      req.query=Object.fromEntries(route.searchParams)
      res.status=n=>{res.statusCode=n;return res}
      res.send=b=>res.end(b);res.json=b=>json(res.statusCode,b)
      return await require('..'+route.pathname+'.js')(req,res)
    }
    const file=path.resolve(root,'.'+route.pathname)
    if(!file.startsWith(root+path.sep)||!/^\/(?:(?:vendor|images)\/[\w./-]+|[\w-]+\.(?:js|css|ico|png|txt))$/.test(route.pathname)||!fs.existsSync(file)||!fs.statSync(file).isFile())return end(404,'Not found')
    res.setHeader('Content-Type',types[file.split('.').pop()]||'application/octet-stream')
    fs.createReadStream(file).pipe(res)
  }catch(e){console.error(e.stack);res.statusCode=500;res.end('Local preview error')}
 })
}
if(require.main===module)server().listen(Number(process.env.PREVIEW_PORT||4173),'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.env.PREVIEW_PORT||4173)+' (simulated submissions only)'))
module.exports={server}
