(function(){
  'use strict'
  const $ = id => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  const t=(en,cn)=>window.bywopLabel(cn,en)
  const cart=window.BYWOPQuote, form=$('sendQuote')
  // Keep browser validity rules, but report field errors in the selected site language.
  const formError=t('Please complete the required fields and check your email address.','请填写必填项并检查电子邮箱格式。')
  const consentError=t('Please accept the privacy terms to continue.','请阅读隐私说明并勾选同意后再提交。')
  form.noValidate=true
  form.addEventListener('input',()=>{$('sendMessage').textContent=''})
  const invalid=t('Enter a model or OE number and a valid quantity. The list holds up to 100 products.','请填写型号或 OE 号和有效数量，最多添加 100 款产品。')
  const empty=t('Add at least one part first.','请先添加至少一款产品。')
  const quantityError=t('Quantity must be a whole number from 1 to 999,999.','数量须为 1 至 999999 的整数。')
  function totals(){
    const list=cart.list(),pieces=list.reduce((n,i)=>n+i.qty,0)
    $('totals').textContent=(window.bywopRuCount?window.bywopRuCount(list.length,'item'):list.length+' '+t(list.length===1?'item':'items','款'))+
      ' · '+pieces+' '+t(pieces===1?'pc':'pcs','件')
    $('empty').hidden=!!list.length
    $('cartMessage').textContent=cart.persistent()?'':t('Storage is unavailable. This list lasts until you leave the page.','浏览器存储不可用，离开本页后清单将丢失。')
  }
  function render(){
    $('items').replaceChildren()
    cart.list().forEach((i,index)=>{
      const row=document.createElement('div')
      row.className='rfq-item'
      const name=document.createElement('div'), title=document.createElement('b'),code=document.createElement('small')
      title.textContent=cart.modelLabel(i.model) || (i.review?t('Please check fitment','请核对适配'):'OE '+i.oe)
      if(i.model || i.review)code.textContent=i.review?t('Your reference','输入编号')+' '+i.oe:cart.describe(i)
      name.append(title,code)
      const box=document.createElement('input')
      Object.assign(box,{type:'number',min:'1',max:'999999',value:i.qty,required:true})
      box.setAttribute('aria-label',t('Quantity','数量')+' · '+title.textContent)
      box.oninput=()=>{
        if(box.validity.valid && cart.quantity(index,Number(box.value)))totals()
        else $('cartMessage').textContent=quantityError
      }
      const del=document.createElement('button')
      del.type='button'
      del.textContent=t('Remove','移除')
      del.setAttribute('aria-label',del.textContent+' '+title.textContent)
      del.onclick=()=>{cart.remove(index);render()}
      row.append(name,box,del);$('items').append(row)
    })
    totals()
  }
  const prefilling=params.has('model') || params.has('oe')
  const accepted=!prefilling || cart.add({fromCatalog:true,model:params.get('model'),oe:params.get('oe'),refs:params.getAll('ref'),review:params.get('review')==='1',qty:params.get('qty')||1})
  if(prefilling && accepted){
    for(const k of ['model','oe','qty','ref','review'])params.delete(k)
    history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))
  }
  render()
  if(!accepted)$('cartMessage').textContent=invalid
  window.addEventListener('storage',()=>render())
  window.addEventListener('pageshow',e=>{if(e.persisted)render()})
  $('addPart').noValidate=true
  $('addPart').onsubmit=e=>{
    e.preventDefault()
    if(!$('qty').validity.valid||!cart.add({model:$('part').value,oe:$('oe').value,qty:$('qty').value})){
      $('cartMessage').textContent=invalid;return
    }
    e.target.reset();render();$('part').focus()
  }
  function ready(){
    if(!cart.count()){$('cartMessage').textContent=empty;$('part').focus();return false}
    for(const box of $('items').querySelectorAll('input'))if(!box.validity.valid){$('cartMessage').textContent=quantityError;box.focus();return false}
    return true
  }
  const draft=()=>[(window.bywopText||String)(t('Please quote the following parts.','您好，请为以下产品报价。')),
    ...cart.list().map(i=>[cart.modelLabel(i.model),cart.describe(i),'× '+i.qty].filter(Boolean).join('  '))].join('\n')
  async function copy(){
    if(!ready())return
    try{
      await navigator.clipboard.writeText(draft())
      $('draftMessage').textContent=t('List copied.','已复制询价清单。')
    }catch{
      $('manualCopy').hidden=false;$('manualCopy').value=draft();$('manualCopy').select()
      $('draftMessage').textContent=t('Copy the selected list.','请手动复制已选中的清单。')
    }
  }
  $('copy').onclick=copy
  for(const id of ['wa','mail']){
    $(id).onclick=()=>{
      if(!ready())return
      const prefix=id==='wa'?'https://wa.me/8613656694057?text=':'mailto:camilla@bywop.cn?subject=BYWOP%20RFQ&body='
      const link=prefix+encodeURIComponent(draft())
      if(link.length>1900){
        $('manualCopy').value=draft();$('manualCopy').hidden=false;$('manualCopy').select()
        $('draftMessage').textContent=t('This list is too long for a link. Copy it into your message or submit it here.','清单较长，请手动复制到消息中或在此提交询盘。')
      }else if(id==='wa')window.open(link,'_blank','noopener,noreferrer')
      else location.href=link
    }
  }

  const noPhoto=$('photoFile').textContent
  $('pickPhoto').onclick=()=>$('photo').click()
  $('photo').onchange=()=>{$('photoFile').textContent=$('photo').files[0]?.name||noPhoto}
  form.addEventListener('reset',()=>{$('photoFile').textContent=noPhoto})
  // Re-encode the photo so that EXIF location data and the original filename stay on the device.
  async function photo(file){
    if(!file)return null
    if(file.size>5*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('photo')
    const img=await createImageBitmap(file)
    const canvas=document.createElement('canvas')
    const ratio=Math.min(1,1400/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
    for(const quality of [.86,.72,.55,.38]){
      const data=canvas.toDataURL('image/jpeg',quality)
      if(data.length<699000)return data
    }
    throw Error('photo')
  }
  let requestId=crypto.randomUUID()
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=form.querySelector('button[type="submit"]')
    if(submit.disabled || !ready())return
    const bad=form.querySelector(':invalid')
    if(bad){$('sendMessage').textContent=bad.name==='consent'?consentError:formError;bad.focus();return}
    const items=cart.list()
    const body={...Object.fromEntries(new FormData(form)),items,requestId,consent:form.elements.consent.checked}
    submit.disabled=true
    $('sendMessage').textContent=t('Sending…','提交中…')
    try{
      try{body.attachment=await photo($('photo').files[0])}
      catch{$('sendMessage').textContent=t('Use a smaller JPG, PNG or WebP photo under 5 MB.','请改用尺寸较小、5 MB 以内的 JPG、PNG 或 WebP 照片。');return}
      const r=await fetch('/api/admin/users?quotes=submit',{
        method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body)
      })
      if(r.status===429){$('sendMessage').textContent=t('Too many requests. Please try again later or contact sales directly.','提交较频繁，请稍后再试或直接联系销售。');return}
      if(r.status===400 || r.status===413){$('sendMessage').textContent=t('Check the required fields, quantities and contact details.','请检查必填项、产品数量及联系方式。');return}
      if(!r.ok)throw Error('submit')
      const result=await r.json()
      if(!result.id)throw Error('receipt')
      $('sendMessage').textContent=''
      $('receipt').textContent=t('Reference number','询盘编号')+' '+result.id
      $('account').hidden=!result.member
      $('confirmation').hidden=false
      $('confirmation').focus()
      requestId=crypto.randomUUID()
      form.reset()
      if(JSON.stringify(cart.list())===JSON.stringify(items))cart.clear()
      $('manualCopy').hidden=true;$('draftMessage').textContent='';render()
    }catch{
      $('sendMessage').textContent=t('Unable to confirm delivery. Retry or contact sales directly.','暂时无法确认是否提交成功，请重试或直接联系销售。')
    }finally{submit.disabled=false}
  }
})()

