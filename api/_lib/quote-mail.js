'use strict'
const db=require('./db')
const mail=require('./mail')
async function prepare(){
  await db.sql("ALTER TABLE bywop_quotes ADD COLUMN IF NOT EXISTS mail_state text, ADD COLUMN IF NOT EXISTS mail_attempt timestamptz")
}
async function notify(id,retry=false){
  const to=process.env.QUOTE_NOTIFY_TO||'camilla@bywop.cn'
  const enabled=mail.configured()&&mail.address(to)
  const job=await db.sql(`UPDATE bywop_quotes SET mail_state=$2,mail_attempt=now() WHERE id=$1
    AND (mail_state='pending' OR ($3::boolean AND (mail_state IN ('failed','unconfigured')
      OR (mail_state='sending' AND mail_attempt<now()-interval '10 minutes'))))
    RETURNING id,jsonb_array_length(items) AS quantity`,[id,enabled?'sending':'unconfigured',retry])
  if(!job.rows.length||!enabled)return false
  let state='failed'
  try{
    const count=job.rows[0].quantity
    await mail.send(to,'BYWOP 新询盘 · '+id.slice(0,8),
      '官网收到一份新询盘，共 '+count+' 款产品。\n询盘编号 '+id+'\n\n请登录 https://www.bestoilpump.com/admin ，在“客户询盘”中查看并分配。','quote-'+id)
    state='sent'
  }catch{}
  await db.sql("UPDATE bywop_quotes SET mail_state=$2 WHERE id=$1 AND mail_state='sending'",[id,state])
  return state==='sent'
}
module.exports={prepare,notify}
