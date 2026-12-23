'use strict'
const {codeKey}=require('../../languages')
const {references,applications}=require('./fitment')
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
    for(const lang of ['zh','en','es','pt'])models.push(...applications(item,lang))
    return [...new Set(models.map(normText).filter(Boolean))]
  })
  return {codes,vehicles}
}
module.exports={compile,normText}

