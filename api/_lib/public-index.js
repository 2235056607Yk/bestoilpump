'use strict'
const {codeKey,markets}=require('../../languages')
const {references,applications,sourceApplications}=require('./fitment')
function normText(s){
  return String(s||'').toLowerCase().replace(/[（(）)，,、;；:：.!?\-_/]+/g,' ').replace(/\s+/g,' ').trim()
}
function compile(data){
  const codes=Object.create(null)
  const vehicles=data.map((item,i)=>{
    for(const code of new Set([item.model,...references(item)].map(codeKey).filter(Boolean))){
      (codes[code] ||= []).push(i)
    }
    const models=[...item.m||[],item.model]
    for(const lang of Object.keys(markets))models.push(...sourceApplications(item,lang))
    return [...new Set(models.map(normText).filter(Boolean))]
  })
  return {languages:Object.keys(markets),codes,vehicles}
}
// Keep persistent indexes and legacy lookups stable. Only prepare Russian display aliases
// on demand, once per public snapshot. The weak key releases them when content changes.
const aliases=new WeakMap()
function ruAliases(data){
  if(!aliases.has(data))aliases.set(data,data.map(item=>applications(item,'ru').map(normText)))
  return aliases.get(data)
}
module.exports={compile,normText,ruAliases}

