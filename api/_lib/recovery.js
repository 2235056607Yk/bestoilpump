'use strict'
const crypto=require('crypto')
const auth=require('./auth')
const repo=require('./repo')
const db=require('./db')
const mail=require('./mail')
const store=require('./store')
const {allow}=require('./account-limit')
const digest=v=>crypto.createHash('sha256').update(v).digest('hex')
let ready
async function prepare(){
  if(!ready)ready=(async()=>{
    await repo.ensureSchema()
    await db.sql('CREATE TABLE IF NOT EXISTS bywop_email (username text PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE, email text NOT NULL)')
    await db.sql("CREATE TABLE IF NOT EXISTS bywop_recovery (username text REFERENCES users(username) ON DELETE CASCADE, kind text, email text NOT NULL, token text UNIQUE NOT NULL, stamp text NOT NULL, expires timestamptz NOT NULL, PRIMARY KEY(username,kind))")
    await db.sql('CREATE TABLE IF NOT EXISTS bywop_mail_rate (subject text PRIMARY KEY, started timestamptz NOT NULL, hits integer NOT NULL)')
  })().catch(e=>{ready=null;throw e})
  return ready
}
async function emailFor(user){
  if(!user||auth.findUser(user.username))return ''
  await prepare()
  return (await db.sql('SELECT email FROM bywop_email WHERE username=$1',[user.username])).rows[0]?.email||''
}
async function throttle(subject,limit){
  const key=crypto.createHmac('sha256',process.env.AUTH_SECRET).update(subject).digest('hex')
  const r=await db.sql("INSERT INTO bywop_mail_rate AS r VALUES ($1,now(),1) ON CONFLICT(subject) DO UPDATE SET started=CASE WHEN r.started<now()-interval '1 hour' THEN now() ELSE r.started END,hits=CASE WHEN r.started<now()-interval '1 hour' THEN 1 ELSE r.hits+1 END WHERE r.hits<$2 OR r.started<now()-interval '1 hour' RETURNING hits",[key,limit])
  return r.rows.length>0
}
async function issue(user,kind,email,lang){
  const token=crypto.randomBytes(32).toString('hex')
  const hash=digest(token)
  const inserted=await db.sql("INSERT INTO bywop_recovery AS t (username,kind,email,token,stamp,expires) VALUES ($1,$2,$3,$4,$5,now()+interval '20 minutes') ON CONFLICT(username,kind) DO UPDATE SET email=$3,token=$4,stamp=$5,expires=EXCLUDED.expires WHERE t.expires<now()+interval '19 minutes' RETURNING username",[user.username,kind,email,hash,auth.credentialStamp(user)])
  if(!inserted.rows.length)return
  const code=typeof lang==='string'&&/^(en|zh|es|fr|de|pt|ru|ja|ko|ar|hi|it|tr|vi|th|id)$/.test(lang)?lang:'en'
  const link='https://www.bestoilpump.com/recovery.html?lang='+code+'&mode='+kind+'#'+token
  const copy=require('./mail-text.json')[code]
  const subject=copy[kind==='bind'?0:1]
  try{
    await mail.send(email,'BYWOP · '+subject,subject+'\nBYWOP · '+user.username+'\n\n'+link+'\n\n'+copy[2],'recovery-'+hash)
  }catch(e){
    await db.sql('DELETE FROM bywop_recovery WHERE token=$1',[hash])
    throw e
  }
}
async function redeem(b,me){
  if(!/^[a-f0-9]{64}$/.test(String(b.token||'')))return false
  const key=digest(String(b.token))
  const row=(await db.sql('SELECT username,stamp,kind FROM bywop_recovery WHERE token=$1 AND expires>now()',[key])).rows[0]
  if(!row||row.kind!==b.mode||auth.findUser(row.username))return false
  const user=await repo.getUser(row.username)
  if(!user?.active||row.stamp!==auth.credentialStamp(user))return false
  if(row.kind==='bind'){
    if(me?.username!==user.username)return false
    const r=await db.sql("WITH used AS (DELETE FROM bywop_recovery WHERE token=$1 AND expires>now() RETURNING username,email) INSERT INTO bywop_email AS e SELECT u.username,t.email FROM used t JOIN users u ON u.username=t.username WHERE u.active AND u.hash=$2 ON CONFLICT(username) DO UPDATE SET email=EXCLUDED.email RETURNING username",[key,user.hash])
    return r.rows.length===1
  }
  if(row.kind!=='reset'||typeof b.password!=='string'||b.password.length<8||b.password.length>128)return false
  const pw=store.makePassword(b.password)
  const r=await db.sql('WITH used AS (DELETE FROM bywop_recovery WHERE token=$1 AND expires>now() RETURNING username,email) UPDATE users u SET salt=$3,hash=$4,iterations=$5,keylen=$6,digest=$7,updated_at=now() FROM used t JOIN bywop_email e USING(username,email) WHERE u.username=t.username AND u.active AND u.hash=$2 RETURNING u.username',[key,user.hash,pw.salt,pw.hash,pw.iterations,pw.keylen,pw.digest])
  return r.rows.length===1
}
async function handle(req,res,me){
  const done=(status=200,error)=>auth.json(res,status,error?{error}:{ok:true})
  if(req.method==='GET')return auth.json(res,200,{ready:mail.configured()})
  if(req.method!=='POST'||!/^application\/json(\s*;|$)/i.test(req.headers['content-type']||'')||Number(req.headers['content-length'])>4096)return done(400,'invalid')
  if(!allow(req,res,'recovery',12))return done(429,'limit')
  try{
    const b=await auth.readJson(req)
    if(b.action==='redeem'){
      if(b.mode==='bind'&&!me)return done(401,'login')
      await prepare()
      return await redeem(b,me)?done():done(400,'expired')
    }
    if(!mail.configured())return done(503,'mail')
    const email=String(b.email||'').trim().toLowerCase()
    if(!mail.address(email))return done(400,'email')
    const bind=b.action==='bind'
    if(!bind&&b.action!=='reset')return done(400,'invalid')
    if(bind&&(!me||auth.findUser(me.username)||typeof b.password!=='string'||b.password.length>128||!store.verify(me,b.password)))return done(403,'password')
    const username=bind?me.username:String(b.username||'').trim()
    if(!/^[a-zA-Z0-9_]{3,32}$/.test(username))return done(400,'invalid')
    await prepare()
    const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.socket?.remoteAddress||'unknown').split(',')[0]
    if(!await throttle('ip:'+ip,30))return done(429,'limit')
    await db.sql("DELETE FROM bywop_recovery WHERE expires<now()")
    await db.sql("DELETE FROM bywop_mail_rate WHERE started<now()-interval '1 day'")
    const user=await repo.getUser(username)
    const eligible=user?.active&&!auth.findUser(username)&&(bind||email===await emailFor(user))
    const started=Date.now()
    if(eligible){
      const permitted=await throttle('email:'+email,5)&&await throttle('user:'+username,5)
      if(!permitted&&bind)return done(429,'limit')
      if(permitted)try{await issue(user,b.action,email,b.lang)}catch{if(bind)return done(503,'mail')}
    }
    if(!bind)await new Promise(resolve=>setTimeout(resolve,Math.max(0,1300+crypto.randomInt(300)-(Date.now()-started))))
    return done()
  }catch{return done(503,'storage')}
}
module.exports={handle,emailFor,prepare}
