(() => {
  'use strict'
  const $=id=>document.getElementById(id)
  let lang=new URLSearchParams(location.search).get('lang');try{lang ||= localStorage.getItem('zjl_lang')}catch{};const en=!/^zh/i.test(lang||navigator.language); const t=(z,e)=>en?e:z
  if(en){
    document.documentElement.lang='en';document.title='Batch OE lookup | BYWOP'
    for(const node of document.querySelectorAll('[data-en]'))node.textContent=node.dataset.en
    $('products').href='/en/parts/'
    $('list').href='/quote.html?lang=en'
  }
  const say=msg=>$('status').textContent=msg
  const key=x=>String(x||'').replace(/[\s\-–—_/]+/g,'').toUpperCase()
  let matched=[],version=0
  function clear(){version++;$('output').hidden=true;matched=[];say('')}
  $('numbers').oninput=clear
  $('upload').onclick=()=>$('file').click()
  $('file').onchange=async()=>{
    const file=$('file').files[0]
    if(!file)return
    $('file').value=''
    clear()
    const id=version
    try{
      if(file.size>2097152)throw Error()
      const text=/\.xlsx$/i.test(file.name)?BatchSheet.read(new Uint8Array(await file.arrayBuffer())):await file.text()
      if(id!==version)return
      if(text.length>20000||text.includes('\0'))throw Error()
      $('numbers').value=text
      $('match').click()
    }catch{say(t('无法读取文件，请检查格式和大小。','Check the file format and size.'))}
  }
  function parse(){
    const rows=$('numbers').value.trim().split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split(/[,，;\t]/).map(x=>x.trim().replace(/^"(.*)"$/,'$1')))
    if(/^(oe|oe number|part number|model|型号|编号|oe号|oe 编号)$/i.test(rows[0]?.[0]))rows.shift()
    if(!rows.length||rows.length>200)throw Error()
    for(const row of rows){
      row[1]=row[1]||'1'
      if(!/^[a-z0-9][a-z0-9 ._\/-]{0,79}$/i.test(row[0])||!/^[1-9]\d{0,5}$/.test(row[1])||row.slice(2).some(Boolean))throw Error()
    }
    return rows
  }
  $('match').onclick=async()=>{
    clear()
    const id=version
    let rows
    try{rows=parse()}catch{return say(t('请检查编号和数量，每行一个编号，可选正整数数量，最多 200 行。','Enter up to 200 codes with an optional positive integer quantity.'))}
    say(t('查询中…','Matching…'))
    try{
      const r=await fetch('/api/parts?json=1&catalog=1&lang='+t('zh','en'))
      if(!r.ok)throw Error()
      const {items}=await r.json()
      if(id!==version)return
      const index=new Map()
      for(const item of items)for(const k of new Set([item.model,...item.oes].map(key).filter(Boolean))){
        if(!index.has(k))index.set(k,[])
        index.get(k).push(item)
      }
      $('rows').replaceChildren()
      let count=0
      for(const [input,qty] of rows){
        const hits=index.get(key(input))||[]
        if(hits.length)count++
        for(const item of hits.length?hits:[null]){
          const tr=$('rows').insertRow(),check=document.createElement('input')
          check.type='checkbox';check.checked=hits.length===1;check.disabled=!item;check.setAttribute('aria-label',input)
          tr.insertCell().append(check)
          const state=hits.length===0?t('未匹配','No match'):hits.length===1?t('已匹配','Matched'):t('多款待确认','Review')
          const oe=item?.oes.find(x=>key(x)===key(input))||item?.oe||''
          const data=[input,state,item?.model||'',oe,qty]
          data.forEach((v,i)=>{
            const cell=tr.insertCell()
            if(i===2&&item){
              const a=document.createElement('a')
              a.href=t('/oe/','/en/oe/')+encodeURIComponent(item.slug)+'/'
              a.textContent=v||item.oe;cell.append(a)
            }else cell.textContent=v
          })
          matched.push({data,check})
        }
      }
      $('output').hidden=false
      say(t('匹配成功 '+count+' / '+rows.length+' 行',count+' of '+rows.length+' rows matched'))
    }catch{say(t('目录暂时不可用，请重试。','Catalog unavailable. Please retry.'))}
  }
  $('add').onclick=()=>{
    let added=0
    const selected=matched.filter(x=>x.check.checked)
    for(const {data} of selected)if(BYWOPQuote.add({model:data[2],oe:data[3],qty:Number(data[4])}))added++
    say(t('已处理 '+added+' / '+selected.length+' 项。相同型号保留较大数量，询价单最多 100 款。',added+' / '+selected.length+' processed. Duplicate models keep the higher quantity. Limit 100 models.'))
  }
  function file(rows,type){
    const csv=s=>'"'+String(s).replace(/^[\s]*[=+\-@]/,"'$&").replace(/"/g,'""')+'"'
    const payload=type==='xlsx'?BatchSheet.write(rows):'\ufeff'+rows.map(row=>row.map(csv).join(',')).join('\r\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([payload],{type:type==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8'}))
    a.download='BYWOP-OE.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  $('example').onclick=()=>file([['OE','Qty'],['646041','100'],['BY-1158','200'],['06A115105B','150']],'xlsx')
  function exportRows(){
    const tr=window.bywopText||String
    const headers=en?['Input','Result','Model','OE','Quantity'].map(tr):['输入编号','结果','型号','OE','数量']
    return [headers,...matched.map(m=>m.data.map((value,i)=>i===1?tr(value):value))]
  }
  $('save').onclick=()=>file(exportRows(),'xlsx')
  $('csv').onclick=()=>file(exportRows(),'csv')
})()
