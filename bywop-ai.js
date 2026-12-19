'use strict'
window.bywopAI=function(form,q,lang,hide){
  const messages={
    title:['AI 选型','AI search','Búsqueda con IA','Busca com IA'],
    hint:['例：雪佛兰 Astra 1.4 用哪款机油泵？','Which oil pump fits a Chevy Astra 1.4?','¿Qué bomba de aceite le sirve a un Chevrolet Astra 1.4?','Qual bomba de óleo serve no Chevrolet Astra 1.4?'],
    info:['开启后，提交的车型描述将交给 DeepSeek 解析。请勿输入个人信息或 VIN。','DeepSeek processes the description you submit. Omit personal data and VINs.','DeepSeek procesa la descripción que envías. No incluyas datos personales ni el VIN.','A DeepSeek processa a descrição enviada. Não inclua dados pessoais nem o VIN.'],
    found:['以下是目录中的候选型号，请核对 OE 和适配信息。','Catalog suggestions. Check the OE number and fitment.','Opciones del catálogo. Confirma el número OE y la compatibilidad.','Opções do catálogo. Confira o número OE e a aplicação.'],
    none:['没有符合全部条件的记录，请核对车型或改用 OE 号。','No match for all details. Check the vehicle or try the OE number.','No hay coincidencias con todos los datos. Revisa el vehículo o usa el número OE.','Nenhum item corresponde a todos os dados. Confira o veículo ou use o número OE.'],
    clarify:['请补充品牌、车型、发动机或 OE 号。','Add the make, vehicle model, engine or OE number.','Indica la marca, el modelo, el motor o el número OE.','Informe a marca, o modelo, o motor ou o número OE.'],
    private:['请移除联系方式、VIN 或其他敏感信息。','Remove contact details, VINs and other sensitive data.','Retira los datos de contacto, el VIN y otros datos sensibles.','Remova dados de contato, VIN e outros dados sensíveis.'],
    limited:['今日 AI 查询次数已用完，请使用普通搜索。','Daily AI limit reached. Use standard search.','Se alcanzó el límite diario de IA. Usa la búsqueda normal.','Limite diário da IA atingido. Use a busca normal.'],
    offline:['AI 暂不可用，请关闭 AI 后使用普通查询。','AI is unavailable. Turn it off to use standard search.','IA no disponible. Desactívala para usar la búsqueda normal.','IA indisponível. Desative-a para usar a busca normal.']
  }
  const label=k=>messages[k]?.[({zh:0,en:1,es:2,pt:3})[lang]??1]
  const bar=document.createElement('div'),btn=document.createElement('button'),tip=document.createElement('span')
  const placeholder=q.placeholder
  bar.className='ai-mode'
  btn.type='button'
  btn.id='aiToggle'
  btn.setAttribute('aria-pressed','false')
  btn.textContent=label('title')
  tip.textContent=label('info')
  tip.hidden=true
  bar.append(btn,tip)
  form.before(bar)
  const active=()=>btn.getAttribute('aria-pressed')==='true'
  btn.onclick=()=>{
    hide()
    btn.setAttribute('aria-pressed',String(!active()))
    tip.hidden=!active()
    q.placeholder=active()?label('hint'):placeholder
    q.focus()
  }
  async function search(kw,signal){
    const r=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:kw,lang,ai:true}),signal})
    if(!r.ok)return {ai:r.status===429?'limited':'offline',results:[]}
    return r.json()
  }
  return {active,label,search}
}
