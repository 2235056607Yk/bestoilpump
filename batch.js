(() => {
  'use strict'
  const $=id=>document.getElementById(id)
  const lang=window.bywopLang,en=lang!=='zh',t=window.bywopLabel
  const say=msg=>$('status').textContent=msg
  const {codeKey:key,referenceInput}=window.BYWOPLanguages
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
    if(/^(oe|oe number|part number|model|型号|编号|oe\s*号|oe 编号|número oe|modelo|номер (?:oe|ое)|код (?:oe|ое)|артикул(?: bywop)?|модель|номер детали|refer[eê]ncia oe|referencia oe)$/i.test(rows[0]?.[0]))rows.shift()
    if(!rows.length||rows.length>200)throw Error()
    for(const row of rows){
      row[0]=referenceInput(row[0])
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
      const r=await fetch('/api/parts?json=1&catalog=1&lang='+lang)
      if(!r.ok)throw Error()
      const {items}=await r.json()
      if(id!==version)return
      const index=new Map(),crossIndex=new Map()
      function register(target,item,codes,normalize){
        for(const k of new Set(codes.map(normalize).filter(Boolean))){
          if(!target.has(k))target.set(k,[])
          target.get(k).push(item)
        }
      }
      for(const item of items){
        register(index,item,[item.model,...item.oes],key)
        if(Array.isArray(item.cross))register(crossIndex,item,item.cross,BYWOPQuote.crossKey)
      }
      $('rows').replaceChildren()
      const headers=Array.from($('rows').closest('table').querySelectorAll('th'),th=>th.textContent)
      let single=0, multiple=0, missing=0
      for(const [input,qty] of rows){
        const direct=index.get(key(input))
        const hits=direct||crossIndex.get(BYWOPQuote.crossKey(input))||[]
        const cross=!direct&&hits.length>0
        // Count submitted lines, not the number of candidate products rendered below.
        if(hits.length===1)single++
        else if(hits.length>1)multiple++
        else missing++
        for(const item of hits.length?hits:[null]){
          const tr=$('rows').insertRow(),check=document.createElement('input')
          const model=item?.displayModel||item?.model||''
          check.type='checkbox';check.checked=hits.length===1&&!cross&&!item.note;check.disabled=!item;check.setAttribute('aria-label',[input,model].filter(Boolean).join(' · '))
          tr.insertCell().append(check)
          const state=!item?t('未匹配','No match'):hits.length>1?t('多款待确认','Review'):
            cross||item.note?t('编号命中，适配待确认','Match found. Check fitment.'):t('已匹配','Matched')
          const oe=cross?input:item?.oes.find(x=>key(x)===key(input))||item?.oe||''
          const applications=[item?.models.join(' / '),item?.note].filter(Boolean).join(' · ')
          const data=[input,state,model,oe,qty,item?.oe||'',applications]
          data.forEach((v,i)=>{
            const cell=tr.insertCell()
            if(i===2&&item){
              const a=document.createElement('a')
              const href=window.BYWOPLanguages.url('/oe/')+encodeURIComponent(item.slug)+'/'
              const ref=hits.length>1||input!==item.oe&&input!==item.model?input:''
              a.href=BYWOPQuote.detail(href,ref,hits.length>1,qty)
              a.textContent=v||item.oe;cell.append(a)
            }else{
              cell.textContent=v
              if(i===6)cell.className='applications'
              if(i===1 && (hits.length>1||cross||item?.note)){
                const ask=document.createElement('a')
                ask.href=BYWOPQuote.ask(input,qty)
                ask.textContent=t('请帮我核对适配','Ask us to check fitment')+' →'
                cell.append(document.createElement('br'),ask)
              }
            }
          })
          Array.from(tr.cells).forEach((cell,index)=>{cell.dataset.label=headers[index]})
          matched.push({data,check,item})
        }
      }
      $('output').hidden=false
      const tally=(label,n)=>label+(en?' ('+n+')':' '+n)
      say([tally(t('输入行数','Input rows'),rows.length),tally(t('唯一匹配','One match'),single),
        tally(t('多款待确认','Multiple matches'),multiple),tally(t('未匹配','No matches'),missing)].join(' · '))
    }catch{say(t('目录暂时不可用，请重试。','Catalog unavailable. Please retry.'))}
  }
  $('add').onclick=()=>{
    let added=0
    const selected=matched.filter(x=>x.item&&x.check.checked)
    for(const {data,item} of selected)if(BYWOPQuote.add({fromCatalog:true,model:item.model,oe:item.oe,refs:[data[0]],qty:Number(data[4])}))added++
    say(t('已处理 '+added+' / '+selected.length+' 项。相同型号保留较大数量，询价单最多 100 款。',added+' / '+selected.length+' processed. Duplicate models keep the higher quantity. Limit 100 models.'))
  }
  function file(rows,type){
    const csv=s=>'"'+String(s).replace(/^[\s]*[=+\-@]/,"'$&").replace(/"/g,'""')+'"'
    const payload=type==='xlsx'?BatchSheet.write(rows):'\ufeff'+rows.map(row=>row.map(csv).join(',')).join('\r\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([payload],{type:type==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8'}))
    a.download='BYWOP-OE.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  $('example').onclick=()=>file([['OE',t('数量','Qty')],['646041','100'],['BY-1158','200'],['06A115105B','150']],'xlsx')
  function exportRows(){
    const tr=window.bywopText||String
    const headers=en?['Input','Result','Model','OE','Quantity'].map(tr):['输入编号','结果','型号','OE','数量']
    headers.push(t('主 OE','Primary OE'),t('适配车型','Vehicle applications'))
    return [headers,...matched.map(m=>m.data.map((value,i)=>i===1?tr(value):value))]
  }
  $('save').onclick=()=>file(exportRows(),'xlsx')
  $('csv').onclick=()=>file(exportRows(),'csv')
})()
