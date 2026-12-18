'use strict'
const {footer}=require('./footer')
const news=require('./news')
const {getData}=require('./oedata')
const {codeCount}=require('./catalog')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
module.exports=async function english(req,res,head,base){
  const q=req.query
  let title,description,content,article=null,status=200,path='/en/'+q.page
  const contact='<div class="catalog-tools"><a href="/quote.html?lang=en">Request a quote ↗</a><a href="mailto:camilla@bywop.cn">camilla@bywop.cn</a><a href="https://wa.me/8613656694057" rel="noopener" target="_blank">WhatsApp ↗</a></div>'
  if(q.page==='about'){
    const products=await getData()
    const locale=require('../../languages').markets[req.publicLang||'en'].tag
    const area=(6500).toLocaleString(locale)+' m²'
    title='About BYWOP'
    description='Yuhuan Binyuan Machinery Co., Ltd. develops and manufactures oil pumps for passenger cars and light commercial vehicles in Yuhuan, Zhejiang, China.'
    content='<figure class="ab-hero"><img width="1200" height="720" src="/images/factory-v2/panorama-1200.jpg" alt="BYWOP machining workshop" style="width:100%;height:auto"></figure>'+
      '<div class="ab-stats">'+[['2013','Established'],[area,'Factory area'],[products.length,'Product models'],[codeCount(products).toLocaleString(locale),'OE references']].map(([n,k])=>'<div class="st"><b>'+n+'</b><span>'+k+'</span></div>').join('')+'</div>'+
      '<h2 class="sec">Manufacturing and quality control</h2><p class="lead">Our range includes complete oil pumps, housings, covers and gear sets. The workshop and inspection area bring together machining, parts cleaning, materials testing and dimensional inspection.</p>'+
      '<div class="gal">'+[['cleaning','Parts cleaning'],['material','Materials testing'],['bench','Inspection bench'],['cmm','Coordinate measurement']].map(([id,name])=>'<a href="/images/factory-v2/'+id+'-1200.jpg"><img loading="lazy" src="/images/factory-v2/'+id+'-640.jpg" alt="'+name+'">'+name+'</a>').join('')+'</div>'+
      require('./certificate').certificate(true,true)+
      '<h2 class="sec">Factory and sales</h2><p class="lead">Science and Technology Industrial Park, Kanmen, Yuhuan, Zhejiang, China<br>Export sales · <a href="tel:+8613656694057">+86 136 5669 4057</a></p>'
  }else if(q.page==='service'){
    title='Customer support'
    description='Check fitment, prepare an OE list, or contact the factory for samples and delivery information.'
    const faq=require('./faq')
    const answers=await faq.listAnswered()
    content=[
      ["Can I order using an OE number?","We can identify the pump using the OE number or VIN. Send the OE number, model year and engine displacement so we can confirm fitment before accepting the order."],
      ["What does a complete oil pump include?","Depending on the model, the assembly may include the housing, cover, gears or rotors, pressure relief valve and oil seal. Check the parts list for the exact contents and availability of individual components."],
      ["How are the pumps tested?","We inspect castings for visible defects and check the dimensions and finish of parts and assemblies. Laboratory tests cover oil pressure, flow, suction time and volumetric efficiency."],

      ['How can I check which pump fits?','Start with the OE number on your original part. Check the vehicle, year and engine before ordering. If several models match, send a photo and the engine code so we can check.'],
      ['Do I need the assembly, housing or cover?','Compare the mounting points and part number with your original component. Tell us whether the gears and cover are needed.'],
      ['How can I request a sample and check the minimum order quantity?','Send your part number, destination and required quantity. Sales will confirm sample availability, minimum quantities and lead time for each item.'],
      ['How do I check a purchasing list?','Use batch lookup to match the first worksheet of an XLSX file or paste the numbers. Review each match before adding products to a quote.']
    ].map(([question,answer])=>'<details class="info-faq"><summary>'+question+'</summary><p class="lead">'+answer+'</p></details>').join('')+
      '<div class="catalog-tools"><a href="/en/about#qualifications">Quality credentials</a><a href="/batch.html?lang=en">Batch lookup</a><a href="/en/parts/">Product catalog</a></div>'+
      '<h2 id="ask">Ask our team</h2><p class="lead">Your question and our reply may appear publicly below. Leave out personal details. For pricing or private requests, <a href="/quote.html?lang=en">request a quote</a>.</p>'+
      '<form id="support-form" class="info-faq" method="post" action="/service">'+
      '<label>Question<textarea name="question" maxlength="1000" rows="4" required placeholder="Include your OE number, vehicle and engine code if relevant."></textarea></label>'+
      '<label>Email for follow-up (optional, kept private)<input name="contact" maxlength="120" type="email" autocomplete="email"></label>'+
      '<button type="submit">Submit question</button><span role="status"></span></form><script defer src="/support.js"></script>'+
      (answers.length?'<h2>Answered questions</h2><p class="lead">Shown in the original language.</p>'+answers.map(row=>
       '<details class="info-faq" translate="no"><summary>'+esc(row.question)+'</summary><p class="lead">'+esc(row.answer)+'</p></details>').join(''):'')
  }else{
    title='Company news'
    const launch=require('./launch-news')(req.publicLang)
    description='News and updates from BYWOP.'
    if(q.id){
      const id=Number(q.id)
      article=id===launch.id?launch:Number.isSafeInteger(id)&&id>0?await news.getNewsWithIndexedImages(id).catch(()=>null):null
      if(!article){status=404;content='<p>Article unavailable.</p>'}
      else{
        path+='/'+id
        const blocks=article.blocks?.length?article.blocks:[{text:article.body}]
        title=article.title
        description=news.plainText(blocks.find(b=>b.text)?.text||article.body,200)
        content='<article translate="no"><h1>'+esc(title)+'</h1>'+
          (article===launch?'<p><time>'+launch.created_at.slice(0,10)+'</time> · BYWOP</p>':'')+blocks.map(b=>{
          const img=/^\/news\/img-\d+(?:-\d+)?\.jpg(?:\?v=\d+)?$/.test(b.src||'')?'<img loading="lazy" style="max-width:100%" alt="'+esc(b.caption||'')+'" src="'+esc(b.src)+'">':''
          return img+(b.text?'<p class="lead" style="white-space:pre-line">'+esc(news.plainText(b.text,50000))+'</p>':'')
        }).join('')+'</article>'
      }
      content+='<a href="/en/news">← All news</a>'
    }else{
      const entries=launch.includeIn(await news.listNews(60,false).catch(()=>[]))
      content=entries.length?entries.map(x=>x===launch?
        '<a translate="no" class="info-faq" style="display:flex;align-items:center;gap:14px" href="/en/news/'+launch.id+'">'+
        '<img width="96" height="72" src="'+launch.blocks[0].src+'" alt="'+esc(launch.caption)+'">'+
        '<span><time>'+launch.created_at.slice(0,10)+'</time><br><b>'+esc(launch.title)+'</b> →</span></a>':
        '<a translate="no" class="info-faq" href="/en/news/'+Number(x.id)+'">'+esc(x.title)+' →</a>').join(''):'<p>There are currently no articles to display.</p>'
    }
  }
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control','public,max-age=120,s-maxage=300')
  const intro=article?'':'<h1>'+esc(title)+'</h1><p class="lead">'+esc(description)+'</p>'
  const schema=article?news.articleSchema(article,base,req.publicLang):null
  return res.status(status).send(head(title+' | BYWOP',description,base+path,'',null,schema,'en')+
    '<main class="wrap catalog-wrap">'+intro+content+contact+'</main>'+footer('en')+'</body></html>')
}
