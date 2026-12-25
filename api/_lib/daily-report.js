'use strict'
// Browser sessions may only read. The scheduled task credential can only append daily summaries.
const {timingSafeEqual}=require('node:crypto')
const {isAdminRole,json,readJson}=require('./auth')
const {currentUser}=require('./session')
const {isDeepStrictEqual}=require('node:util')
const db=require('./db')
const store=require('./store')
const key=d=>'bywop:gsc:day:'+d
const validDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)
function clean(data){
 function check(ok){if(!ok)throw Error('format')}
 const num=v=>{check(Number.isSafeInteger(v)&&v>=0&&v<10000000);return v}
 const str=(v,n=100)=>{check(typeof v==='string'&&v.length<=n);return v}
 const timestamp=v=>{check(typeof v==='string'&&new Date(v).toISOString()===v);return v}
 check(validDay(data.day)&&data.day===new Date(data.start).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}))
 check(['done','partial','failed','running'].includes(data.status))
 check(['none','registered','accepted','pending','check'].includes(data.submission))
 const r={day:data.day,status:data.status,start:timestamp(data.start),end:data.end?timestamp(data.end):null,submission:data.submission,
  issue:str(data.issue,220),read:str(data.read),mapState:str(data.mapState),performance:str(data.performance)}
 for(const k of ['checks','products','details','total','indexed','excluded','unknown','prior','newlyIndexed'])r[k]=data[k]==null?null:num(data[k])
 if(r.details!=null)check(r.indexed+r.excluded+r.unknown===r.details)
 check(Array.isArray(data.rows)&&data.rows.length<=100)
 const seen=new Set()
 r.rows=data.rows.map(x=>{
   check(/^https:\/\/www\.bestoilpump\.com\/(?:(?:en|ru|pt-BR|es-419)\/)?oe\/[a-z0-9-]+\/$/.test(x.url)&&!seen.has(x.url))
   seen.add(x.url)
   check(['已收录','未收录','未核实'].includes(x.state))
   return {url:str(x.url,220),model:str(x.model),oe:str(x.oe),state:x.state,reason:str(x.reason,180),time:x.time?timestamp(x.time):null,requested:x.requested===true}
 })
 return r
}
async function get(day){
 const raw=db.enabled()?await db.kvGet(key(day)):await store.kvCmd(['GET',key(day)])
 return raw?JSON.parse(raw):null
}
async function put(data){
 const value=JSON.stringify(data)
 if(db.enabled())return db.kvSet(key(data.day),value)
 await store.kvCmd(['SET',key(data.day),value])
}
function publisher(req){
 const token=process.env.BYWOP_DAILY_TOKEN
 if(!token||token.length<40||req.headers.origin||req.headers.cookie)return false
 const value=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+token)
 return value.length===expected.length&&timingSafeEqual(value,expected)
}
module.exports=async function dailyReport(req,res){
 const fail=(code,error)=>json(res,code,{error})
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Vary','Cookie, Authorization')
 try{
  if(req.method==='GET'){
   const user=await currentUser(req)
   if(!user)return fail(401,'login')
   if(!isAdminRole(user.role))return fail(403,'forbidden')
   if(!validDay(req.query.day))return fail(400,'date')
   return json(res,200,{report:await get(req.query.day)})
  }
  if(req.method!=='POST')return fail(405,'method')
  if(!publisher(req))return fail(403,'forbidden')
  if(!/^application\/json\b/i.test(req.headers['content-type']||'')||Number(req.headers['content-length'])>120000)return fail(400,'format')
  let data
  try{data=clean(await readJson(req))}catch{return fail(400,'format')}
  const old=await get(data.day)
  if(old&&((old.end||old.start)>(data.end||data.start)||old.status==='done'&&data.status!=='done'))return fail(409,'older')
  if(!isDeepStrictEqual(data,old)){
   await put(data)
   if(!isDeepStrictEqual(data,await get(data.day)))return fail(503,'storage')
  }
  if(data.status==='done')await require('./public-data').resume().catch(()=>console.error('BYWOP public sync pending'))
  return json(res,200,{saved:data.day})
 }catch{return fail(503,'storage')}
}
