// Translate UI strings only. Never walk or translate vehicle data or user input.
;(function(root){
  function translator(messages){
    const table=new Map(Object.entries(messages).map(([key,v])=>[key.toLowerCase(),v]))
    const word=s=>table.get(s.toLowerCase())
    function text(source){
      if(!source||!table.size)return source
      const key=source.trim().replace(/\s+/g,' ')
      if(!/[A-Za-z]/.test(key))return source
      const core=key.replace(/^[←↗☆]+\s*|\s*[✓→↗×▾▴*]+$/gu,'')
      let value=word(key),m
      if(!value&&core!==key&&word(core))value=key.replace(core,()=>word(core))
      if(!value){
        if((m=key.match(/^Browse ([\d,]+) oil pump models with OE numbers and fitted vehicles\.$/)))value=word('Oil pump models')+' · '+m[1]+' · '+word('Check OE references and vehicle applications')
        else if((m=key.match(/^Model (.+?)\. OE numbers: (.+?)\. Fits: (.*)\.$/)))value=word('Model')+' '+text(m[1])+'. '+word('OE numbers')+' · '+m[2]+'. '+word('Fits')+' · '+m[3]+'.'
        else if((m=key.match(/^([\d,]+) product models · ([\d,]+) OE numbers · (\d+) categories$/i)))
          value=[m[1]+' '+word('Product models'),m[2]+' '+word('OE numbers'),m[3]+' '+word('Categories')].join(' · ')
        else if((m=key.match(/^([\d,]+) (models|interchangeable OE numbers)(.*)$/i)))
          value=m[1]+' '+word(m[2])+m[3].replace('OE numbers',word('OE numbers')).replace('Check OE references and vehicle applications',word('Check OE references and vehicle applications'))
        else if((m=key.match(/^(\d+) products · (\d+) pcs$/)))value=m[1]+' '+word('Products')+' · '+m[2]+' '+word('Pieces')
        else if((m=key.match(/^(\d+) of (\d+) rows matched$/)))value=word('Matches')+' · '+m[1]+' / '+m[2]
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
  root.bywopText=translator(JSON.parse(document.getElementById('by-messages').textContent))
  root.bywopLabel=(zh,en)=>lang==='zh'?zh:root.bywopText(en)
  document.documentElement.dataset.localeReady=lang
})(globalThis)

