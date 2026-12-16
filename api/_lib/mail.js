'use strict'
const env=process.env
function address(value) {
  return typeof value==='string' && value.length<=254 && /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value) && !value.includes('..')
}
function configured() {
  return !!(address(env.MAIL_FROM) && (env.RESEND_API_KEY || (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && ['465','587'].includes(env.SMTP_PORT||'465'))))
}
async function send(to,subject,text,key) {
  if(!configured()||!address(to)||/[\r\n]/.test(subject))throw Error('mail configuration')
  const message={from:env.MAIL_FROM,to,subject,text}
  if(env.RESEND_API_KEY){
    const r=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
      signal:AbortSignal.timeout(7000),body:JSON.stringify(message)
    })
    if(!r.ok||!(await r.json()).id)throw Error('provider refused')
    return
  }
  const port=Number(env.SMTP_PORT||465)
  const transport=require('nodemailer').createTransport({
    host:env.SMTP_HOST,port,secure:port===465,requireTLS:true,tls:{minVersion:'TLSv1.2'},
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:9000,
    auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},disableUrlAccess:true,disableFileAccess:true
  })
  try{
    const result=await transport.sendMail({...message,messageId:'<'+key+'@'+env.MAIL_FROM.split('@')[1]+'>'})
    if(!result.accepted?.length)throw Error('mail not accepted')
  }finally{transport.close()}
}
module.exports={address,configured,send}
