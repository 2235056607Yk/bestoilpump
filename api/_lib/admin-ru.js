
'use strict'
// Localize only the authenticated page template. No account, enquiry or product
// fields are passed through this walk. The non-Russian template stays unchanged.
const {parse,serialize}=require('parse5')
const labels=require('./admin-ru.json')
function render(source){
  const tree=parse(source)
  function visit(node){
    const attr=name=>node.attrs?.find(a=>a.name===name)
    if(node.tagName==='html')attr('lang').value='ru'
    if(node.tagName==='script'){
      if(attr('id')?.value==='admin-labels'){
        node.childNodes[0].value=JSON.stringify(labels).replace(/</g,'\\u003c')
      }
      return
    }
    if(node.tagName==='style')return
    if(node.nodeName==='#text'){
      const key=node.value.trim()
      const label=labels[key]
      if(typeof label==='string')node.value=node.value.replace(key,()=>label)
      return
    }
    for(const name of ['alt','title','placeholder','aria-label']){
      const a=attr(name)
      if(a&&Object.hasOwn(labels,a.value))a.value=labels[a.value]
    }
    if(attr('href')?.value==='/app.html')attr('href').value='/ru/'
    if(attr('href')?.value==='/BYWOP-import.xlsx')attr('download').value='BYWOP-Шаблон-импорта.xlsx'
    for(const child of node.childNodes||[])visit(child)
  }
  visit(tree)
  return serialize(tree)
}

// Keep the original item and all identifier fields unchanged. This is a read projection only.
function item(d){
  const {name,position,models,displayModel}=require('./catalog').product(d,'ru')
  return {slug:d.s, model:d.model, oe:d.oe, name, position, models, displayModel}
}
function matches(d,q){
  const {name,position,models,displayModel}=item(d)
  return [name,position,displayModel,...models].some(value=>value?.toLowerCase().includes(q))
}
module.exports={render,item,matches}
