'use strict'
document.addEventListener('DOMContentLoaded',()=>{
 const tab=document.getElementById('aiUsage'),root=document.getElementById('tab-usage')
 if(!tab||!root)return
 const month=document.getElementById('aiMonth'),out=document.getElementById('aiReport')
 const money=v=>v==null?'待核对':'¥'+Number(v).toFixed(8)
 const status={ok:'成功',pending:'等待回执',invalid:'响应异常',network:'网络异常'}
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
   out.textContent='正在读取用量…'
   try{
     const r=await fetch('/api/admin/oe?usage=deepseek&month='+encodeURIComponent(month.value),{cache:'no-store'})
     const d=await r.json()
     if(seq!==id)return
     if(!r.ok){out.textContent=d.error||'读取失败';return}
     month.value=d.month
     if(!d.recent.length){out.textContent='该月暂无 API 调用记录。';return}
     const days=Object.entries(d.daily)
     const sum=k=>days.reduce((a,[,v])=>a+v[k],0)
     const today=d.daily[d.today]
     out.textContent=(d.month===d.today.slice(0,7)?'今日 '+(today?.calls||0)+' 次 · '+(today?.unknown===today?.calls && today?'待核对':money(today?.cny||0))+'　｜　':'')+
       '本月 '+sum('calls')+' 次 · 预估 '+(sum('unknown')===sum('calls')?'待核对':money(sum('cny')))+'　｜　费用待核对 '+sum('unknown')+' 次'
     table('每日汇总',['日期','调用','成功','输入命中','输入未命中','输出','费用待核对','已知用量预估费用'],days.map(([day,v])=>[day,v.calls,v.ok,v.hit,v.miss,v.output,v.unknown,v.unknown===v.calls?'待核对':money(v.cny)]))
     table('最近 100 次调用',['北京时间','模型','结果','输入命中','输入未命中','输出','每百万 Token 单价（元）','预估费用'],d.recent.map(c=>[
       new Date(c.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}),c.model,status[c.status]||c.status,c.hit??'—',c.miss??'—',c.output??'—',c.price?.join(' / ')||'—',money(c.cny)]))
   }catch{if(id===seq)out.textContent='暂时无法读取 API 用量，请重试。'}
 }
 month.onchange=refresh
 tab.addEventListener('click',refresh)
 document.getElementById('aiRefresh').onclick=refresh
})

