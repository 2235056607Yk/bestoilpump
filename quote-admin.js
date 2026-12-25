(function(){
  'use strict'
  const $=id=>document.getElementById(id)
  const names={new:adminText('待处理'),processing:adminText('已联系'),quoted:adminText('已报价'),following:adminText('跟进中'),won:adminText('已成交'),closed:adminText('已关闭')}
  const endpoint='/api/admin/users?quotes='
  let page=1, generation=0
  for(const [code,name] of Object.entries(names))$('quoteStatus').add(new Option(name,code))
  const date=s=>new Date(s).toLocaleString(adminRu?'ru-RU':'zh-CN',{hour12:false})
  function el(tag,cls,text){
    const node=document.createElement(tag)
    if(cls)node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  function renderQuote(q,data) {
    const card=el('details','qgroup'), h=el('summary')
    h.style.flexWrap='wrap'
    card.style.overflowWrap='anywhere'
    const c=q.contact
    h.append(el('b','qdate',date(q.createdAt)),el('span','qsum',[c.company,c.name,c.country].filter(Boolean).join(' · ')),
      el('span','qsum',q.items.length+adminText(' 款 · ')+(q.assignee||adminText('未分配'))),el('span','qstate',names[q.status]+'  ▾'))
    const body=el('div','qbody')
    card.append(h,body)
    if(data.admin&&q.mailState){
      const labels={unconfigured:adminText('待配置发信邮箱'),pending:adminText('待发送'),sending:adminText('发送中，超过十分钟可重试'),sent:adminText('发信服务已接收'),failed:adminText('发送失败')}
      const mail=el('p','muted',adminText('询盘通知 · ')+labels[q.mailState])
      body.append(mail)
      if(q.mailState!=='sent'){
        const retry=el('button','btn',adminText('重试发送'))
        retry.onclick=async()=>{
          retry.disabled=true
          try{
            const r=await fetch(endpoint+'notify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:q.id})})
            if(!r.ok||!(await r.json()).sent)throw Error()
            mail.textContent=adminText('询盘通知 · 发信服务已接收')
          }catch{retry.disabled=false;retry.textContent=adminText('未确认发送，请检查配置或刷新后重试')}
        }
        mail.append(' ',retry)
      }
    }
    body.append(el('p','muted',adminText('询盘编号 ')+q.id),el('p','',[c.name,c.company,c.country,c.email,c.phone].filter(Boolean).join('  ·  ')))
    const table=el('table')
    const head=el('tr');table.append(head)
    for(const label of [adminText('型号'),adminText('OE 编码'),adminText('买家输入编号'),adminText('数量')])head.append(el('th','',label))
    for(const i of q.items){
      const tr=el('tr');table.append(tr)
      for(const value of [i.review?adminText('待核对适配'):i.model||'—',i.oe||'—',i.refs?.join(' / ')||i.oe||'—',i.qty])tr.append(el('td','',value))
    }
    body.append(table)
    if(c.notes){
      const note=el('p','',adminText('客户要求　')+c.notes);note.style.whiteSpace='pre-wrap';body.append(note)
    }
    if(q.photo){
      const link=el('a','btn',adminText('下载零件参考图'))
      link.href=endpoint+'download&id='+encodeURIComponent(q.id)
      link.download='part-reference.jpg';body.append(link)
    }
    body.append(el('h4','',adminText('跟进记录')))
    if(!q.history.length)body.append(el('p','muted',adminText('尚无跟进记录')))
    for(const entry of q.history){
      body.append(el('p','muted',[date(entry.at),entry.by,names[entry.status],entry.assignee||adminText('未分配')].join(' · ')))
      if(entry.note)body.append(el('p','',entry.note))
    }
    const form=el('form','qbar'),state=el('select'),assign=el('select')
    state.setAttribute('aria-label',adminText('询盘状态'))
    for(const [code,label] of Object.entries(names))state.add(new Option(label,code))
    state.value=q.status
    form.append(state)
    if(data.admin){
      assign.setAttribute('aria-label',adminText('分配业务员'))
      assign.add(new Option(adminText('未分配'),''))
      for(const name of data.agents)assign.add(new Option(name,name))
      if(q.assignee&&!data.agents.includes(q.assignee))assign.add(new Option(q.assignee+adminText('（不可用，请重新分配）'),q.assignee))
      assign.value=q.assignee||'';form.append(assign)
    }
    const note=el('input')
    note.placeholder=adminText('内部跟进备注，客户不可见')
    note.setAttribute('aria-label',adminText('内部跟进备注'))
    note.maxLength=500;note.style.flex='1 1 220px';note.style.minWidth='0'
    const submit=el('button','btn primary',adminText('保存跟进')), message=el('span','muted')
    message.setAttribute('role','status')
    form.append(note,submit,message)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(submit.disabled)return
      submit.disabled=true
      try{
        const update={id:q.id,status:state.value,revision:q.revision,note:note.value}
        if(data.admin)update.assignee=assign.value
        const res=await fetch(endpoint+'update',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(update)})
        if(res.ok)await load(adminText('跟进已保存。'))
        else message.textContent=res.status===409?adminText('记录已更新或已重新分配，请刷新后重试。'):adminText('无法保存，请检查权限和业务员。')
      }catch{message.textContent=adminText('网络错误，请稍后重试。')}
      finally{submit.disabled=false}
    }
    body.append(form)
    return card
  }
  async function load(message=''){
    const n=++generation
    $('quoteList').replaceChildren()
    $('quoteSummary').replaceChildren()
    $('quoteMessage').textContent=adminText('正在读取询盘…')
    $('quoteNext').disabled=$('quotePrev').disabled=true
    try{
      const r=await fetch(endpoint+'list&page='+page+'&status='+encodeURIComponent($('quoteStatus').value),{credentials:'same-origin',cache:'no-store'})
      const data=await r.json()
      if(n!==generation)return
      if(!r.ok){$('quoteMessage').textContent=r.status===401?adminText('登录已过期，请重新登录。'):r.status===403?adminText('没有查看权限。'):adminText('询盘暂时无法读取，请稍后刷新。');return}
      $('quoteScope').textContent=(data.admin?adminText('全部客户询盘'):adminText('仅显示分配给您的询盘'))+adminText(' · 第 ')+page+adminText(' 页')
      const grid=$('quoteSummary')
      grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin:16px 0'
      for(const [field,label] of Object.entries({total:adminText('全部询盘'),recent:adminText('近 30 天新增'),pending:adminText('待处理'),active:adminText('跟进中（含报价）'),won:adminText('已成交')})){
        const card=el('div')
        card.style.cssText='padding:14px;border-radius:12px;background:#101014;border:1px solid #33333a'
        const count=el('strong','',data.summary[field])
        count.style.cssText='display:block;font-size:24px;margin-top:4px'
        if(field==='pending'&&data.summary.pending>0)count.style.color='#ff7189'
        card.append(el('span','muted',label),count)
        grid.append(card)
      }
      $('quoteMessage').textContent=message+(data.quotes.length?'':adminText('当前没有符合条件的询盘。'))
      for(const q of data.quotes)$('quoteList').append(renderQuote(q,data))
      $('quotePrev').disabled=page===1
      $('quoteNext').disabled=!data.more
    }catch{if(n===generation)$('quoteMessage').textContent=adminText('数据加载失败，请重试。')}
  }
  $('quoteTab').onclick=$('quoteStatus').onchange=()=>{page=1;load()}
  $('quoteRefresh').onclick=()=>load()
  $('quoteNext').onclick=()=>{page++;load()}
  $('quotePrev').onclick=()=>{page=Math.max(1,page-1);load()}
})()
