// Translate UI strings only. Never walk or translate vehicle data or user input.
;(function(root){
  function translator(messages,lang){
    const table=new Map(Object.entries(messages).map(([key,v])=>[key.toLowerCase(),v]))
    const word=s=>table.get(s.toLowerCase())
    const count=s=>Number(s.replace(/,/g,'')).toLocaleString(lang==='pt'?'pt-BR':'es-419')
    function text(source){
      if(!source||!table.size)return source
      const key=source.trim().replace(/\s+/g,' ')
      if(!/[A-Za-z]/.test(key))return source
      const core=key.replace(/^[←↗☆]+\s*|\s*[✓→↗×▾▴*]+$/gu,'')
      let value=word(key),m
      if(!value&&core!==key&&word(core))value=key.replace(core,()=>word(core))
      if(!value){
        if((m=key.match(/^Browse ([\d,]+) oil pump models, their OE numbers and compatible vehicles\.$/)))value=word('Oil pump models')+' · '+m[1]+' · '+word('Check OE references and vehicle applications')
        else if((m=key.match(/^([\d,]+) product models · ([\d,]+) OE numbers · (\d+) categories$/i)))
          value=[m[1]+' '+word('Product models').toLowerCase(),count(m[2])+' '+word('OE numbers').replace(/^N/,'n'),m[3]+' '+word('Categories').toLowerCase()].join(' · ')
        else if((m=key.match(/^OE cross-references (\(\d+\))$/)))value=word('Cross-reference OE numbers')+' '+m[1]
        else if((m=key.match(/^([\d,]+) (models|interchangeable OE numbers)(.*)$/i)))
          value=m[1]+' '+word(m[2])+m[3].replace('OE numbers',word('OE numbers')).replace('Check OE references and vehicle applications',word('Check OE references and vehicle applications'))
        else if((m=key.match(/^(\d+ \/ \d+) (processed\..*)$/)))value=m[1]+' '+(word(m[2])||m[2])
        else if((m=key.match(/^(Reference|Saved|OE references|Requested:|Remove) (.+)$/)))value=word(m[1])+' '+m[2]
        else if((m=key.match(/^(.+) quantity$/i)))value=word('Quantity')+' · '+m[1]
        else if((m=key.match(/^(.+) oil pumps$/i)))value=word('Oil pumps')+' · '+m[1]
        else if((m=key.match(/^(.+) · \d+ \/ \d+$/))&&word(m[1]))value=key.replace(m[1],word(m[1]))
        else if((m=key.match(/^(.+) (?:\||·|-) BYWOP$/)))value=text(m[1])+' | BYWOP'
        else if((m=key.match(/^(.+?)( · | )Oil pump(\b.*)$/)))value=m[1]+m[2]+word('Oil pump')+m[3]
      }
      return value?source.replace(source.trim(),()=>value):source
    }
    return text
  }
  if(typeof module!=='undefined'){module.exports=translator;return}
  const {lang}=root.BYWOPLanguages
  root.bywopText=translator(JSON.parse(document.getElementById('by-messages').textContent),lang)
  root.bywopLabel=(zh,en)=>lang==='zh'?zh:root.bywopText(en)
  document.documentElement.dataset.localeReady=lang
})(globalThis)

