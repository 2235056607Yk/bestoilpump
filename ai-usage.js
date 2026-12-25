'use strict'
document.addEventListener('DOMContentLoaded',()=>{
 const tab=document.getElementById('aiUsage'),root=document.getElementById('tab-usage')
 if(!tab||!root)return
 const month=document.getElementById('aiMonth'),out=document.getElementById('aiReport')
 const money=v=>v==null?adminText('待核对'):'¥'+Number(v).toFixed(8)
 const status={ok:adminText('成功'),pending:adminText('等待回执'),invalid:adminText('响应异常'),network:adminText('网络异常')}
 const row=(parent,tag,cells)=>{
   const tr=parent.insertRow()
   for(const value of cells){
     const td=document.createElement(tag)
     td.textContent=value
     tr.append(td)
   }
 }
 function table(title,headers,rows){
   const h=document.createElement('h3'),wrap=document.createElement('div'),t=document.createElement('table')
   h.textContent=title
   wrap.style.overflowX='auto'
   t.style.whiteSpace='nowrap'
   row(t.createTHead(),'th',headers)
   const b=t.createTBody()
   rows.forEach(cells=>row(b,'td',cells))
   wrap.append(t)
   out.append(h,wrap)
 }
 let seq=0
 async function refresh(){
   const id=++seq
   out.textContent=adminText('正在读取用量…')
   try{
     const r=await fetch('/api/admin/oe?usage=deepseek&month='+encodeURIComponent(month.value),{cache:'no-store'})
     const d=await r.json()
     if(seq!==id)return
     if(!r.ok){out.textContent=adminText(d.error)||adminText('读取失败');return}
     month.value=d.month
     if(!d.recent.length){out.textContent=adminText('该月暂无 API 调用记录。');return}
     const days=Object.entries(d.daily)
     const sum=k=>days.reduce((a,[,v])=>a+v[k],0)
     const today=d.daily[d.today]
     out.textContent=(d.month===d.today.slice(0,7)?adminText('今日 ')+(today?.calls||0)+adminText(' 次 · ')+(today?.unknown===today?.calls && today?adminText('待核对'):money(today?.cny||0))+'　｜　':'')+
       adminText('本月 ')+sum('calls')+adminText(' 次 · 预估 ')+(sum('unknown')===sum('calls')?adminText('待核对'):money(sum('cny')))+adminText('　｜　费用待核对 ')+sum('unknown')+adminText(' 次')
     table(adminText('每日汇总'),[adminText('日期'),adminText('调用'),adminText('成功'),adminText('输入命中'),adminText('输入未命中'),adminText('输出'),adminText('费用待核对'),adminText('已知用量预估费用')],days.map(([day,v])=>[day,v.calls,v.ok,v.hit,v.miss,v.output,v.unknown,v.unknown===v.calls?adminText('待核对'):money(v.cny)]))
     table(adminText('最近 100 次调用'),[adminText('北京时间'),adminText('模型'),adminText('结果'),adminText('输入命中'),adminText('输入未命中'),adminText('输出'),adminText('每百万 Token 单价（元）'),adminText('预估费用')],d.recent.map(c=>[
       new Date(c.at).toLocaleString(adminRu?'ru-RU':'zh-CN',{timeZone:'Asia/Shanghai'}),c.model,status[c.status]||c.status,c.hit??'—',c.miss??'—',c.output??'—',c.price?.join(' / ')||'—',money(c.cny)]))
   }catch{if(id===seq)out.textContent=adminText('暂时无法读取 API 用量，请重试。')}
 }
 month.onchange=refresh
 tab.addEventListener('click',refresh)
 document.getElementById('aiRefresh').onclick=refresh
})

