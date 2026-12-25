'use strict'
// Only content explicitly published by staff may be included. No sessions, questions
// awaiting approval, account names, logs, e-mail addresses or whole database rows.
const {gzipSync,gunzipSync}=require('node:zlib')
const db=require('./db')
const {compile}=require('./public-index')
const active=Object.keys(require('../../languages').markets)
const pending='bywop:pending:public-v1'
const channel=process.env.BYWOP_SNAPSHOT_CHANNEL || (process.env.VERCEL_ENV==='production'?'live':'')
const path='bywop/'+channel+'/catalog-v1.gz'
const connected=()=>!!(channel && process.env.BLOB_READ_WRITE_TOKEN)
const fields=(obj,keys)=>Object.fromEntries(keys.split(' ').filter(k=>obj?.[k]!=null).map(k=>[k,obj[k]]))
function sanitize(record){
  const item=fields(record,'s model oe oes n p m brand img imgs')
  if(record.tr)item.tr=Object.fromEntries(active.filter(l=>l!=='zh'&&record.tr[l]).map(l=>[l,fields(record.tr[l],'n p m')]))
  return item
}
function hydrate(raw){
  if(raw?.format!==1 || !Array.isArray(raw.news) || !Array.isArray(raw.faq))throw Error('Public snapshot format')
  const data=require('./oedata').merge(null,raw.changes)
  if(data.length!==raw.index.vehicles.length)throw Error('Public snapshot mismatch')
  // Pre-Russian snapshots can be used immediately, without publishing a new blob.
  const index=raw.index.languages?.join()===active.join()?raw.index:compile(data)
  return {...raw,data,index}
}
async function collect(){
  // One consistent read of the public projections on write only. No private tables.
  const {rows:[out]}=await db.sql([
    'SELECT to_regclass(\'public.oe_cross\') AS has_cross,',
    "(SELECT json_agg(r ORDER BY slug) FROM (SELECT slug,oe,name,position,models,brand,tr,deleted,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS ts FROM oe_records) r) AS products,",
    '(SELECT json_agg(o ORDER BY slug) FROM (SELECT slug,kind,payload FROM oe_overrides) o) AS overrides,',
    "(SELECT value FROM kv WHERE key='zjl:oe:overrides' AND NOT EXISTS(SELECT 1 FROM oe_overrides)) AS legacy,",
    '(SELECT json_agg(f ORDER BY sort_order,id) FROM (SELECT id,question,answer,sort_order FROM faq WHERE visible) f) AS faq,',
    "(SELECT json_agg(q) FROM (SELECT id,question,answer,answered_at FROM faq_questions WHERE visible AND length(answer)>0 ORDER BY answered_at DESC NULLS LAST LIMIT 100) q) AS answered,",
    "(SELECT json_agg(n) FROM (SELECT id,title,body,blocks,image_type,CASE WHEN blocks IS NULL THEN image END AS image,created_at,updated_at FROM news WHERE published ORDER BY created_at DESC,id DESC) n) AS news"
  ].join(' '))
  const cross=out.has_cross?(await db.sql('SELECT oe,cross_oe,norm_oe,norm_cross FROM oe_cross ORDER BY oe,cross_oe')).rows:[]
  const ov=out.overrides?{added:out.overrides.filter(x=>x.kind!=='deleted'&&x.payload).map(x=>x.payload),deleted:out.overrides.filter(x=>x.kind==='deleted').map(x=>x.slug)}:
    (typeof out.legacy==='string'?JSON.parse(out.legacy):out.legacy)||{}
  const {merge,snapshot}=require('./oedata')
  const baseline=new Set(snapshot())
  const data=merge(out.products,ov)
  const current=new Set(data.map(x=>x.s))
  const changes={added:data.filter(x=>!baseline.has(x)).map(sanitize),deleted:snapshot().filter(x=>!current.has(x.s)).map(x=>x.s)}
  const news=(out.news||[]).map(n=>({...n,blocks:n.blocks?.map(b=>fields(b,'type text align width float caption image imageType imageId side size bold color'))}))
  return {format:1,changes,cross,news,faq:out.faq||[],answered:(out.answered||[]).filter(q=>!/@|\+\d[0-9 ().-]{7,}\d|\b1[3-9]\d{9}\b/.test(q.question+' '+q.answer)),
    dates:(out.products||[]).filter(r=>r.ts&&current.has(r.slug)).map(r=>[r.slug,r.ts]),
    index:compile(merge(null,changes))}
}
let local,refresh,until=0,version=0
async function remote(){
  const file=await require('@vercel/blob').get(path,{access:'private',useCache:false,abortSignal:AbortSignal.timeout(4500)})
  if(!file)return null
  const raw=JSON.parse(gunzipSync(Buffer.from(await new Response(file.stream).arrayBuffer())))
  return {content:hydrate(raw),etag:file.blob.etag}
}
async function read(){
  if(!local)local=hydrate(require('./public-seed.json'))
  if(!connected()||Date.now()<until)return local
  if(!refresh){
    const start=version
    refresh=remote().then(r=>{if(r&&start===version)local=r.content})
      .catch(()=>console.error('BYWOP snapshot unavailable, retaining local copy'))
      .finally(()=>{until=Date.now()+15000;refresh=null})
  }
  await refresh
  return local
}
async function publish(){
  if(!connected())throw Error('Public store disconnected')
  const {put}=require('@vercel/blob')
  for(let attempt=0;attempt<3;attempt++){
    try{
      const before=await remote()
      const raw=await collect()
      const content=hydrate(raw)
      await put(path,gzipSync(JSON.stringify(raw)),{access:'private',addRandomSuffix:false,
        contentType:'application/gzip',allowOverwrite:!!before,ifMatch:before?.etag,cacheControlMaxAge:60})
      version++;local=content;until=0
      return
    }catch(e){if(attempt===2)throw e}
  }
}
async function retry(ticket){
  if(!ticket)return
  await publish()
  await db.sql('DELETE FROM kv WHERE key=$1 AND value=$2::jsonb',[pending,JSON.stringify(ticket)])
}
async function changed(){
  if(!db.enabled())return
  const ticket={at:Date.now(),key:require('crypto').randomUUID()}
  await db.kvSet(pending,ticket)
  try{await retry(ticket)}catch{throw Error('内容已保存，公开索引待重试，请勿重复添加')}
}
async function resume(){
  if(connected()&&db.enabled())await retry(JSON.parse(await db.kvGet(pending)||'null'))
}
module.exports={read,changed,resume,collect,publish}


