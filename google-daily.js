(()=>{
 'use strict'
 const tab=document.getElementById('googleDaily'),panel=document.getElementById('tab-daily')
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})
 const time=t=>t?new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—'
 const fmt=n=>Number.isInteger(n)?n.toLocaleString('en-US'):'—'
 const el=k=>panel.querySelector('#gd-'+k)
 panel.innerHTML='<div class="gd-head"><div><h2>Google 收录概览</h2><span class="gd-note">每日 10:00 · 北京时间</span></div><div class="gd-tools"><button type="button" class="btn" id="gd-prev">前一天</button><input type="date" id="gd-date" aria-label="报表日期"><button type="button" id="gd-today" class="btn">今天</button><button type="button" id="gd-refresh" class="btn">刷新</button></div></div><div id="gd-notice" role="status"></div><div id="gd-results" hidden><div class="gd-stats" id="gd-stats"></div><div class="gd-info"><div><h3>站点地图</h3><strong id="gd-map"></strong><p id="gd-read"></p></div><div><h3>产品页累计状态</h3><strong id="gd-coverage"></strong><p id="gd-known"></p></div></div><div class="panel gd-list"><div class="gd-head"><h3>当日检查明细 <span id="gd-count"></span></h3><div class="gd-tools"><input id="gd-filter" placeholder="搜索型号或 OE 号" aria-label="搜索型号或 OE 号"><select id="gd-group" aria-label="收录状态"><option value="">全部状态</option><option>已收录</option><option>未收录</option><option>未核实</option></select></div></div><div id="gd-items"></div><p class="gd-note" id="gd-foot"></p></div></div>'
 let serial=0,rows=[]
 function text(id,s){el(id).textContent=s}
 function node(name,value,parent){const x=document.createElement(name);x.textContent=value;parent.append(x);return x}
 function filter(){
  const q=el('filter').value.trim().toLowerCase(),f=el('group').value
  const list=rows.filter(r=>(!f||r.state===f)&&(r.model+' '+r.oe).toLowerCase().includes(q))
  const box=el('items');box.replaceChildren()
  text('count',' · '+list.length+' 条')
  if(!list.length){node('p',rows.length?'没有匹配的检查记录。':'当天没有获得新的网址检查结果。',box);return}
  const table=node('table','',box),tr=node('tr','',node('thead','',table))
  const fields=['型号 / OE 号','语言','收录状态','Google 反馈','检查时间']
  for(const field of fields)node('th',field,tr)
  const body=node('tbody','',table)
  for(const row of list){
   const line=node('tr','',body)
   const model=node('td','',line),a=node('a',row.model+' ↗',model)
   a.href=row.url;a.target='_blank';a.rel='noopener noreferrer'
   if(row.oe)node('span','OE '+row.oe,model)
   const prefix=new URL(row.url).pathname.split('/')[1]
   node('td',({en:'英语','es-419':'拉美西语',ru:'俄语','pt-BR':'巴西葡语（历史）',oe:'简体中文'})[prefix],line)
   node('td',row.state,line).className=row.state==='已收录'?'gd-green':'gd-yellow'
   node('td',(row.reason||'—')+(row.requested?' · 曾有收录请求':''),line)
   node('td',time(row.time),line)
  }
 }
 function show(r){
  rows=r.rows
  const completed=rows.filter(x=>x.state==='已收录').length,excluded=rows.filter(x=>x.state==='未收录').length
  const received=completed+excluded
  const result=r.status==='done'?'已完成':r.status==='running'?'运行中':r.status==='failed'?'运行中断':'部分完成'
  el('notice').className=r.status==='done'?'gd-ok':'gd-warn'
  text('notice',result+'　任务时段 '+time(r.start)+(r.end?' – '+time(r.end):'')+'　'+(r.issue||('当日共取得 '+received+' 条网址检查结果。')))
  const stats=el('stats');stats.replaceChildren()
  for(const [title,value,hint] of [
    ['当日检查次数',r.checks,r.prior?'含本轮之前的 '+fmt(r.prior)+' 次':'本日尝试检查的网址数'],
    ['当日查到已收录',received?completed:null,'在当日有效结果中'],
    ['当日查到未收录',received?excluded:null,'在当日有效结果中'],
    ['确认转为已收录',received?r.newlyIndexed:null,'此前明确未收录的页面']
  ]){
   const item=node('div','',stats);node('span',title,item);node('b',fmt(value),item);node('small',value==null?'无可用结果':hint,item)
  }
  const labels={registered:'已登记 · 当日未重复提交',accepted:'已补交 · 已确认登记',none:'当日未提交',check:'仅检查，未提交',pending:'提交结果待核实'}
  text('map',labels[r.submission])
  text('read','公开网址 '+fmt(r.total)+' 个　'+(r.mapState?'Google 读取 '+r.mapState+' · '+r.read:'Google 读取状态未核实'))
  text('coverage','已收录 '+fmt(r.indexed)+'　未收录 '+fmt(r.excluded)+'　未核实 '+fmt(r.unknown))
  text('known',fmt(r.products)+' 个型号 · '+fmt(r.details)+' 个产品网址，按各网址最近一次检查统计。')
  text('foot','英文页面优先。已登记的地图不重复提交。网址检查、单页请求和 Google 收录分别记录。'+(r.performance?'　搜索表现 · '+r.performance:''))
  el('filter').value='';el('group').value=''
  filter()
  el('results').hidden=false
 }
 async function load(day){
  if(!day||day>today()){el('date').value=el('date').dataset.current||today();return}
  const version=++serial
  el('date').dataset.current=day;el('date').value=day;el('date').max=today()
  el('today').disabled=day===today()
  el('notice').className=''
  text('notice','正在读取报表…')
  rows=[];el('results').hidden=true
  try{
   const res=await fetch('/api/admin/oe?daily=google&day='+encodeURIComponent(day),{cache:'no-store'})
   if(version!==serial)return
   if(res.status===401){location.replace('/admin');return}
   if(!res.ok)throw Error(res.status===403?'权限不足，仅 A1、A2 可查看。':'报表暂时无法读取，请稍后刷新。')
   const {report}=await res.json()
   if(version!==serial)return
   if(!report){text('notice','该日期暂无同步记录。可选择前一天，或检查任务电脑的运行状态。');return}
   show(report)
  }catch(e){if(version===serial)text('notice',e.message)}
 }
 el('filter').oninput=el('group').onchange=filter
 el('today').onclick=()=>load(today())
 el('date').onchange=el('refresh').onclick=()=>load(el('date').value||today())
 el('prev').onclick=()=>load(new Date(Date.parse(el('date').value||today())-86400000).toISOString().slice(0,10))
 tab.addEventListener('click',()=>load(el('date').value||today()))
 if(tab.classList.contains('on'))load(today())
})()
