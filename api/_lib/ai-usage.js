'use strict'
const db = require('./db')
const { createHmac, randomUUID } = require('node:crypto')
const model = 'deepseek-flash'
const prefix = 'bywop:ai:call:'
const localDay = at => new Date(at + 8*3600000).toISOString().slice(0,10)

// CNY per million tokens. Weekday approximation, excluding any configured public holidays.
function rates(at) {
  const date = new Date(at), h = date.getUTCHours()
  const peak = date.getUTCDay() % 6 !== 0 && ((h>=1 && h<4)||(h>=6 && h<10)) &&
    !(process.env.DEEPSEEK_HOLIDAYS || '').split(',').includes(localDay(at))
  return peak ? [0.04,2,8] : [0.02,1,4]
}
function meter(usage, at) {
  const price = rates(at)
  const input = usage?.prompt_tokens, output = usage?.completion_tokens
  if (![input,output].every(n=>Number.isSafeInteger(n)&&n>=0)) return {price,cny:null}
  const hit = usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ??
    (Number.isInteger(usage.prompt_cache_miss_tokens) ? input-usage.prompt_cache_miss_tokens : 0)
  if (!Number.isInteger(hit)||hit<0||hit>input) return {price,cny:null}
  const miss = input-hit
  return {price,hit,miss,output,cny: +( (hit*price[0]+miss*price[1]+output*price[2])/1e6 ).toFixed(8)}
}

// Atomic quotas shared by serverless instances. No IP, prompt or customer data stored.
async function reserve(req) {
  const at = Date.now(), day = localDay(at)
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'local').split(',')[0]
  const fingerprint = createHmac('sha256',process.env.DEEPSEEK_API_KEY).update(day+'|'+ip).digest('hex').slice(0,24)
  const limit = async (id,max) => (await db.sql(
    "INSERT INTO kv(key,value) VALUES($1,'1'::jsonb) ON CONFLICT(key) DO UPDATE SET value=to_jsonb((kv.value::int)+1),updated_at=now() WHERE kv.value::int<$2::int RETURNING key",
    ['bywop:ai:limit:'+id,max])).rows.length
  if (!await limit(day+':'+fingerprint,30) || !await limit(day,500)) return null
  const key = prefix+day+':'+randomUUID()
  const base = {at,day,model,status:'pending',cny:null}
  await db.kvSet(key,base)
  return async (status,usage) => {
    const record = {...base,status,...meter(usage,at)}
    try { await db.kvSet(key,record) } catch { await db.kvSet(key,record) }
  }
}

async function report(month) {
  const today = localDay(Date.now())
  month = month || today.slice(0,7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null
  const {rows} = await db.sql("SELECT value FROM kv WHERE key LIKE $1 ORDER BY value->>'at' DESC",[prefix+month+'-%'])
  const calls = rows.map(r=>typeof r.value==='string'?JSON.parse(r.value):r.value)
  const daily = {}
  for(const c of calls){
    const d = daily[c.day] ||= {calls:0,hit:0,miss:0,output:0,unknown:0,ok:0,cny:0}
    d.calls++
    if(c.status==='ok') d.ok++
    if(c.cny==null) d.unknown++
    else for(const k of ['hit','miss','output','cny']) d[k]+=c[k]
  }
  return {today,month,daily,recent:calls.slice(0,100)}
}
module.exports={model,reserve,report,meter}

