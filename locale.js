// Translate UI strings only. Never walk or translate vehicle data or user input.
;(function(root){
  // Russian numbers require three forms, e.g. 1 модель, 2 модели, 5 моделей.
  const rules=new Intl.PluralRules('ru')
  const forms={
    model:{one:'модель',few:'модели',many:'моделей'},
    oe:{one:'номер OE',few:'номера OE',many:'номеров OE'},
    category:{one:'категория',few:'категории',many:'категорий'},
    item:{one:'позиция',few:'позиции',many:'позиций'}
  }
  function ruCount(raw,kind){
    const n=Number(String(raw).replace(/,/g,''))
    return n.toLocaleString('ru')+' '+forms[kind][rules.select(n)]
  }
  function ruLine(key){
    let m=key.match(/^([\d,]+) product models · ([\d,]+) OE numbers · ([\d,]+) categories$/i)
    if(m)return [ruCount(m[1],'model'),ruCount(m[2],'oe'),ruCount(m[3],'category')].join(' · ')
    m=key.match(/^([\d,]+) models · ([\d,]+) OE numbers$/i)
    if(m)return ruCount(m[1],'model')+' · '+ruCount(m[2],'oe')
    m=key.match(/^([\d,]+) models( · Check OE references and vehicle applications)?$/i)
    if(m)return ruCount(m[1],'model')+(m[2]?' · Номера OE и применяемость':'')
    m=key.match(/^Browse ([\d,]+) oil pump models, their OE numbers and compatible vehicles\.$/)
    if(m)return 'В каталоге '+ruCount(m[1],'model')+' масляных насосов. Сверьте номера OE и применяемость по автомобилю.'
    m=key.match(/^([\d,]+) interchangeable OE numbers$/i)
    if(m)return ruCount(m[1],'oe')+' взаимозаменяемых деталей'
  }
  function translator(messages,lang){
    const table=new Map(Object.entries(messages).map(([key,v])=>[key.toLowerCase(),v]))
    const word=s=>lang==='ru'&&Object.hasOwn(messages,s)?messages[s]:table.get(s.toLowerCase())
    const count=s=>Number(s.replace(/,/g,'')).toLocaleString(lang==='ru'?'ru':'es-419')
    function text(source){
      if(!source||!table.size)return source
      const key=source.trim().replace(/\s+/g,' ')
      if(!/[A-Za-z]/.test(key))return source
      const core=key.replace(/^[←↗☆]+\s*|\s*[✓→↗×▾▴*]+$/gu,'')
      let value=word(key),m
      if(!value&&core!==key&&word(core))value=key.replace(core,()=>word(core))
      if(!value&&lang==='ru'){
        const line=ruLine(core)
        if(line)value=key.replace(core,()=>line)
      }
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
  if(lang==='ru')root.bywopRuCount=ruCount
  root.bywopLabel=(zh,en)=>lang==='zh'?zh:root.bywopText(en)
  document.documentElement.dataset.localeReady=lang
})(globalThis)

