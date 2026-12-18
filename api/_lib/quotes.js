'use strict'

// Keep customer records separate from catalog and authentication data.
const { randomUUID, createHash, createHmac } = require('crypto')
const db = require('./db')
const { currentUser } = require('./session')
const { users, findUser, isAdminRole, isStaffRole, readJson, json } = require('./auth')
const store = require('./store')
const notifications = require('./quote-mail')
const states = new Set(['new', 'processing', 'quoted', 'following', 'won', 'closed'])
const pageSize = 20
let initialized

async function prepare() {
  if (!initialized) initialized = (async () => {
    await db.sql(`CREATE TABLE IF NOT EXISTS bywop_quotes (
      id uuid PRIMARY KEY, receipt text UNIQUE NOT NULL, customer text,
      items jsonb NOT NULL, contact jsonb NOT NULL, attachment text,
      status text NOT NULL DEFAULT 'new', assignee text, agent text,
      history jsonb NOT NULL DEFAULT '[]'::jsonb, revision int NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )`)
    await notifications.prepare()
    await db.sql('CREATE INDEX IF NOT EXISTS bywop_quotes_by_customer ON bywop_quotes(customer,created_at DESC)')
    await db.sql('CREATE INDEX IF NOT EXISTS bywop_quotes_by_agent ON bywop_quotes(agent,created_at DESC)')
    await db.sql('CREATE TABLE IF NOT EXISTS bywop_quote_limits (subject text PRIMARY KEY, period timestamptz NOT NULL, hits int NOT NULL)')
  })().catch(e => { initialized = null; throw e })
  await initialized
}

function identity(user) {
  if (!user) return null
  // Account names may be reused after deletion. Never show a former customer's requests.
  if (!user.createdAt && !findUser(user.username)) throw new Error('Missing account identity')
  return createHash('sha256').update(JSON.stringify([user.username, user.createdAt || 'builtin'])).digest('hex')
}

async function withinQuota(req) {
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] ||
    req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim()
  const key = createHmac('sha256', process.env.AUTH_SECRET).update('quote|' + ip).digest('hex')
  const result = await db.sql(`WITH expired AS (
      DELETE FROM bywop_quote_limits WHERE period < now() - interval '1 day' AND subject <> $1
    ) INSERT INTO bywop_quote_limits AS lim (subject,period,hits)
    VALUES ($1,date_trunc('hour',now()),1) ON CONFLICT(subject) DO UPDATE
      SET hits=CASE WHEN lim.period=EXCLUDED.period THEN lim.hits+1 ELSE 1 END, period=EXCLUDED.period
    WHERE lim.period<>EXCLUDED.period OR lim.hits < 12 RETURNING hits`, [key])
  return result.rows.length > 0
}

class Invalid extends Error {}
function field(input, max, required = false) {
  if (input == null && !required) return ''
  if (typeof input !== 'string' || input.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(input) ||
      (required && !input.trim())) throw new Invalid()
  return input.trim()
}

function parseRequest(b) {
  if (!b || b.website || b.consent !== true || !Array.isArray(b.items) || !b.items.length || b.items.length>100) throw new Invalid()
  const contact = {
    name: field(b.name,80,true), company: field(b.company,120), country: field(b.country,80,true),
    email: field(b.email,254,true), phone: field(b.phone,32), notes: field(b.notes,1500)
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) ||
      (contact.phone && !/^[+0-9()\s.-]{6,32}$/.test(contact.phone))) throw new Invalid()
  const items = b.items.map(item => {
    if (!item || typeof item !== 'object') throw new Invalid()
    const model = field(item.model,64), oe = field(item.oe,80), qty = item.qty
    if (!Number.isInteger(qty) || qty < 1 || qty > 999999 || !(model || oe)) throw new Invalid()
    const refs=item.refs===undefined?[]:item.refs
    if (!Array.isArray(refs) || refs.length>200 ||
        refs.some(s=>typeof s!=='string'||s.length>80||!/^[a-z0-9][a-z0-9 ._/-]*$/i.test(s))) throw new Invalid()
    if (item.review!==undefined && (typeof item.review!=='boolean'||!oe)) throw new Invalid()
    return {model,oe,qty,...(refs.length?{refs:[...new Set(refs)]}:{}),...(item.review?{review:true}:{})}
  })
  const requestId = field(b.requestId,64,true)
  if (!/^[a-f0-9-]{32,64}$/i.test(requestId)) throw new Invalid()
  let attachment = null
  if (b.attachment) {
    attachment = field(b.attachment,700000)
    if (!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(attachment)) throw new Invalid()
    const bytes = Buffer.from(attachment.split(',')[1], 'base64')
    if (bytes.length > 512 * 1024 || bytes.readUInt16BE(bytes.length-2) !== 0xffd9) throw new Invalid()
  }
  return { items,contact,attachment,requestId }
}

async function submit(req,res,me) {
  const {items,contact,attachment,requestId} = parseRequest(await readJson(req))
  const customer = identity(me)
  const receipt = createHash('sha256').update(JSON.stringify([customer,requestId,items,contact,attachment])).digest('hex')
  await prepare()
  if (!await withinQuota(req)) return json(res,429,{error:'rate_limit'})
  const result = await db.sql(`INSERT INTO bywop_quotes(id,receipt,customer,items,contact,attachment,mail_state)
      VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6,'pending')
      ON CONFLICT(receipt) DO UPDATE SET receipt=EXCLUDED.receipt RETURNING id`,
    [randomUUID(),receipt,customer,JSON.stringify(items),JSON.stringify(contact),attachment])
  const id=result.rows[0].id
  await notifications.notify(id).catch(()=>false)
  return json(res,201,{id,member:Boolean(me)})
}

async function mine(req,res,me) {
  await prepare()
  const result = await db.sql(`SELECT id,status,items,created_at AS "createdAt",updated_at AS "updatedAt"
    FROM bywop_quotes WHERE customer=$1 ORDER BY created_at DESC LIMIT 100`,[identity(me)])
  return json(res,200,{quotes:result.rows})
}

async function team() {
  const staff = new Map()
  for (const u of users().concat(await store.listUsers())) {
    if (!staff.has(u.username) && u.active !== false && isStaffRole(u.role)) staff.set(u.username,u)
  }
  return staff
}

async function list(req,res,me) {
  const status = field(req.query.status,16)
  if (status && !states.has(status)) throw new Invalid()
  const page = Number(req.query.page || 1)
  if (!Number.isInteger(page) || page < 1 || page > 100000) throw new Invalid()
  const admin = isAdminRole(me.role)
  await prepare()
  const result = await db.sql(`SELECT id,status,items,contact,assignee,history,revision,mail_state AS "mailState",
    attachment IS NOT NULL AS photo,created_at AS "createdAt",updated_at AS "updatedAt"
    FROM bywop_quotes WHERE ($1::text IS NULL OR agent=$1) AND ($2::text IS NULL OR status=$2)
    ORDER BY created_at DESC,id DESC LIMIT $3 OFFSET $4`,
    [admin ? null : identity(me), status || null,pageSize+1,(page-1)*pageSize])
  const agents = admin ? Array.from((await team()).keys()) : []
  const totals = await db.sql(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS recent,
    count(*) FILTER (WHERE status='new')::int AS pending,
    count(*) FILTER (WHERE status IN ('processing','quoted','following'))::int AS active,
    count(*) FILTER (WHERE status='won')::int AS won
    FROM bywop_quotes WHERE $1::text IS NULL OR agent=$1`,[admin ? null : identity(me)])
  return json(res,200,{quotes:result.rows.slice(0,pageSize),more:result.rows.length>pageSize,admin,agents,summary:totals.rows[0]})
}

function idOf(s) {
  if (typeof s !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(s)) throw new Invalid()
  return s
}

async function download(req,res,me) {
  await prepare()
  const result = await db.sql('SELECT attachment FROM bywop_quotes WHERE id=$1 AND ($2::text IS NULL OR agent=$2)',
    [idOf(req.query.id),isAdminRole(me.role) ? null : identity(me)])
  const file = result.rows[0]?.attachment
  if (!file) return json(res,404,{error:'missing'})
  res.setHeader('Content-Type','application/octet-stream')
  res.setHeader('Content-Disposition','attachment; filename="part-reference.jpg"')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  return res.end(Buffer.from(file.split(',')[1],'base64'))
}

async function update(req,res,me) {
  const b = await readJson(req)
  if (!b || !states.has(b.status) || !Number.isInteger(b.revision) || b.revision<0) throw new Invalid()
  const id = idOf(b.id), note = field(b.note,500), admin = isAdminRole(me.role)
  if (!admin && b.assignee !== undefined) return json(res,403,{error:'forbidden'})
  const assignee = admin ? field(b.assignee,64) : me.username
  if (admin && typeof b.assignee !== 'string') throw new Invalid()
  const target = admin ? (assignee ? (await team()).get(assignee) : null) : me
  if (assignee && !target) throw new Invalid()
  const log = {at:new Date().toISOString(),by:me.username,status:b.status,assignee,note}
  await prepare()
  const saved = await db.sql(`UPDATE bywop_quotes SET status=$1,assignee=$2,agent=$3,
    history=history || $4::jsonb,revision=revision+1,updated_at=now()
    WHERE id=$5 AND revision=$6 AND ($7::text IS NULL OR agent=$7) RETURNING id`,
    [b.status,assignee || null,identity(target),JSON.stringify([log]),id,b.revision,admin ? null : identity(me)])
  if (!saved.rows.length) return json(res,409,{error:'stale'})
  return json(res,200,{ok:true})
}

module.exports = async function quotes(req,res) {
  try {
    const op = req.query.quotes
    if (req.method === 'POST') {
      const host=String(req.headers.host || '')
      if (req.headers['sec-fetch-site']==='cross-site' ||
          (req.headers.origin && req.headers.origin !== 'https://'+host && req.headers.origin !== 'http://'+host)) {
        return json(res,403,{error:'origin'})
      }
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return json(res,415,{error:'json_required'})
      if (Number(req.headers['content-length'])>850000) return json(res,413,{error:'too_large'})
    }
    const me = await currentUser(req)
    if (op==='submit' && req.method==='POST') return await submit(req,res,me)
    if (!me) return json(res,401,{error:'login'})
    if (op==='mine' && req.method==='GET') return await mine(req,res,me)
    if (!isStaffRole(me.role)) return json(res,403,{error:'forbidden'})
    if (op==='notify' && req.method==='POST') {
      if(!isAdminRole(me.role))return json(res,403,{error:'forbidden'})
      const body=await readJson(req)
      await prepare()
      const sent=await notifications.notify(idOf(body.id),true)
      return json(res,200,{sent})
    }
    if (op==='list' && req.method==='GET') return await list(req,res,me)
    if (op==='download' && req.method==='GET') return await download(req,res,me)
    if (op==='update' && req.method==='POST') return await update(req,res,me)
    return json(res,405,{error:'method'})
  } catch (e) {
    if (e instanceof Invalid) return json(res,400,{error:'invalid'})
    return json(res,503,{error:'unavailable'})
  }
}
