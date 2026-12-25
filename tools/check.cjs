'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {server}=require('./preview.cjs')
const {chromium}=require('playwright-core')
const {markets,link}=require('../languages')
const codes=Object.keys(markets)
const reportDir=path.resolve(__dirname,'../../four-language-build')
const labels={
  zh:['询价清单','请填写必填','询盘已提交','加入询价单','唯一匹配','询盘编号'],
  en:['Request a quote','Please complete','Request received','Add to quote','One match','Reference number'],
  es:['Solicitar cotización','Complete los campos','Solicitud de cotización recibida','Agregar a la cotización','Una coincidencia','Número de solicitud'],
  ru:['Запросить цену','Заполните обязательные поля','Запрос получен','Добавить в запрос','Одно совпадение','Номер запроса']
}
async function run(base){
  const b=await chromium.launch({channel:'chrome',headless:true})
  fs.mkdirSync(reportDir,{recursive:true})
  const results=[]
  try{
    for(const [i,code] of codes.entries()){
      const {prefix,tag}=markets[code],l=labels[code]
      const ctx=await b.newContext({locale:'fr-FR',reducedMotion:'reduce',viewport:{width:1380,height:900}})
      const page=await ctx.newPage(),errors=[],posts=[]
      let failNext=false
      page.setDefaultTimeout(8000)
      page.on('pageerror',e=>{errors.push(e.message);console.log('JS',e.message)})
      await page.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url())
        if(u.origin!==base)return route.abort()
        if(req.method()==='POST'){
          if(u.pathname!=='/api/admin/users'||u.searchParams.get('quotes')!=='submit')return route.abort()
          if(failNext){failNext=false;return route.fulfill({status:429,json:{}})}
          posts.push(req.postDataJSON())
        }
        return route.continue()
      })
      const loc=s=>page.locator(s)
      async function go(route){
        const r=await page.goto(base+route,{waitUntil:'domcontentloaded'})
        assert.equal(r.status(),200,route)
        await loc('.bn-lang select').waitFor({state:'attached'})
      }
      async function language(){
        assert.equal(await loc('html').getAttribute('lang'),tag,page.url())
        assert.equal(await loc('.bn-lang select').inputValue(),tag)
        assert.deepEqual(await loc('.bn-lang option').allTextContents(),['English','简体中文','Español (Latinoamérica)','Русский'])
        assert.equal(await loc('link[hreflang="es-419"]').count(),0)
        assert((await loc('link[hreflang="es"]').getAttribute('href')).includes('/es-419/'))
        assert.equal(await loc('link[hreflang]').count(),5)
        assert.equal(await loc('link[hreflang="ru"]').count(),1)
        assert.equal(await loc('link[hreflang="x-default"]').getAttribute('href'),await loc('link[hreflang="en"]').getAttribute('href'))
        const body=await loc('body').evaluate(node=>{
          const copy=node.cloneNode(true)
          copy.querySelectorAll('script,style,select,.cert-langs,[translate=no],.fit').forEach(x=>x.remove())
          return copy.textContent
        })
        assert(!/\{[nb]\}|undefined|NaN/.test(body))
        if(code!=='zh')assert(!/[\u4e00-\u9fff]/.test(body),body.match(/.{0,14}[\u4e00-\u9fff].{0,20}/)?.[0])
        if(['es','ru'].includes(code))assert(!/Request a quote|Products &|Contact us|No match|Search results|Sign up|My account|Product catalog|Add to quote|Privacy and|Vehicle models|Country \/|OE references|Manufacturing|Your list|Quantity|Save product|Submit request|Reference number|Batch lookup|About us|No products found|Keep me signed|Password recovery|Create account|Your question/i.test(body),body.slice(0,240))
      }
      const shot=file=>page.screenshot({path:path.join(reportDir,tag+'-'+file+'.png')})
      try{
        console.log(tag,'search, product, RFQ')
        for(const query of ['646041','BY-1030']){
          await go(markets[code].home)
          await language()
          await loc('#q').fill(query)
          await loc('#searchForm button.btn').click()
          const detail=loc('#matches h3 a').filter({hasText:/\bBY-1030$/}).first()
          await detail.waitFor()
          const target=new URL(await detail.getAttribute('href'),base)
          assert.equal(target.pathname,prefix+'/oe/by-1030/')
          if(query==='646041')assert.equal(target.hash,'#ref-646041')
          await detail.click()
          await loc('a.primary-quote').waitFor()
          await language()
          assert.equal(await loc('a.primary-quote').innerText(),l[3])
          assert((await loc('.oe-info').textContent()).includes('0646132'))
          await loc('a.primary-quote').click()
          await loc('#items b').waitFor()
          await language()
          assert.equal(await loc('.rfq h1').innerText(),l[0])
          assert.equal(await loc('#items b').innerText(),'BY-1030')
          assert.equal(await loc('#items small').innerText(),'OE 646041')
          const btn=loc('#sendQuote button[type=submit]'),prev=posts.length
          await btn.click()
          assert((await loc('#sendMessage').innerText()).includes(l[1]))
          await loc('[name=name]').fill('Local QA')
          await loc('[name=email]').fill('local@example.invalid')
          await loc('[name=country]').fill('BR')
          await btn.click()
          assert.equal(posts.length,prev)
          assert(await loc('#sendMessage').innerText())
          await loc('[name=consent]').check()
          if(query==='BY-1030'){
            failNext=true
            await btn.click()
            await page.waitForFunction(()=>document.getElementById('sendMessage').textContent.includes('。')||document.getElementById('sendMessage').textContent.includes('.'))
            assert.equal(await loc('#items b').innerText(),'BY-1030')
            assert.match(await loc('#sendMessage').innerText(),/频繁|Too many|Demasiadas|Слишком много/)
            assert.equal(posts.length,prev)
          }
          await btn.click()
          await loc('#confirmation').waitFor()
          assert.equal(await loc('#confirmation strong').innerText(),l[2])
          assert.equal(await loc('#receipt').innerText(),l[5]+' LOCAL-DEMO-1030')
          assert.deepEqual(posts.at(-1).items,[{model:'BY-1030',oe:'646041',qty:1}])
          assert.equal(posts.length,prev+1)
          if(query==='646041')await shot('receipt')
        }
        console.log(tag,'batch, mobile, language switch')
        await go(prefix+'/batch.html')
        await loc('#file').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer:Buffer.from('OE,Qty\n0646132,7')})
        await loc('#output').waitFor()
        assert.equal(await loc('#rows td').nth(4).textContent(),'0646132')
        const file=await page.evaluate(()=>Array.from(new Uint8Array(BatchSheet.write([['OE','Qty'],['0646132','7']]))))
        await loc('#file').setInputFiles({name:'local.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(file)})
        await loc('#output').waitFor()
        assert.equal(await loc('#rows td').nth(4).textContent(),'0646132')
        await loc('#numbers').fill('646041,2\nBY-1030,3\n0646132,1\nXYZ987654321')
        await loc('#match').click()
        await loc('#output').waitFor()
        assert((await loc('#status').innerText()).includes(l[4]))
        assert.deepEqual((await loc('#status').innerText()).match(/\d+/g),['4','2','1','1'])
        assert((await loc('#rows').textContent()).includes('0646132'))
        await loc('#add').click()
        await loc('#list').click()
        await loc('#items b').waitFor()
        assert.equal(await loc('#items input').first().inputValue(),'3')
        await language()
        await page.setViewportSize({width:390,height:844})
        await go(prefix+'/oe/by-1030/')
        await language()
        await loc('.bn-mobile summary').click()
        assert(await loc('.bn-mobile .bn-drop').isVisible())
        assert.equal(await loc('.bn-mobile a').first().getAttribute('href'),prefix+'/parts/')
        await shot('mobile')
        await page.keyboard.press('Escape')
        const other=markets[codes[(i+1)%4]]
        await loc('.bn-lang select').selectOption(other.tag)
        await page.waitForURL(url=>url.pathname===other.prefix+'/oe/by-1030/')
        await loc('a.primary-quote').waitFor()
        assert.equal(await loc('html').getAttribute('lang'),other.tag)
        assert((await loc('h1').textContent()).includes('BY-1030'))
        await loc('.bn-lang select').selectOption(tag)
        await page.waitForURL(url=>url.pathname===prefix+'/oe/by-1030/')
        await loc('a.primary-quote').waitFor()
        for(const p of ['/','/about','/service','/news','/privacy.html','/parts/','/oe/','/batch.html','/quote.html','/login','/register','/recovery.html']){
          await go(link(p,code))
          await language()
          const width=await page.evaluate(()=>document.documentElement.scrollWidth)
          assert(width<=391,tag+p+' page width '+width)
        }
        await go(prefix+'/parts/?f0=646041')
        const field=loc('.catalog-filter input').first()
        await field.fill('646041')
        await loc('#catalogResults a').first().waitFor()
        assert((await loc('#catalogResults a').first().getAttribute('href')).includes(prefix+'/oe/by-1030/'))
        await go(markets[code].home+'?q=ZZZZXXLOCAL0000')
        await loc('#matches a').first().waitFor()
        assert((await loc('#matches a').first().getAttribute('href')).includes(prefix+'/quote.html?oe=ZZZZXXLOCAL0000'))
        await language()
        await go(prefix+'/quote.html?model=BY-1030&oe=0646132&qty=2')
        await loc('#items b').waitFor()
        await loc('#items input').first().fill('0')
        await loc('#sendQuote button[type=submit]').click()
        assert(await loc('#cartMessage').innerText())
        await loc('#items input').first().fill('3')
        await loc('#photo').setInputFiles({name:'local.txt',mimeType:'text/plain',buffer:Buffer.from('local')})
        assert.equal(await loc('#photoFile').textContent(),'local.txt')
        assert.deepEqual(errors,[])
        results.push({tag,queries:['646041','BY-1030'],simulatedReceipts:posts.length,batch:'Paste + CSV + XLSX, 0646132 preserved',rateLimit:true,emptyState:true,mobile:true,switched:other.tag})
      }catch(e){console.log(tag,page.url(),e.message.slice(0,300),e.stack.split('\n').find(s=>s.includes('check.cjs')));await shot('failure');process.exitCode=1}
      finally{await ctx.close()}
    }
    for(const locale of ['zh-CN','en-US','es-MX','ru-RU','pt-BR','ja-JP']){
      const tag='en'
      const auto=await b.newPage({locale})
      await auto.route('**/*',r=>new URL(r.request().url()).origin===base&&r.request().method()==='GET'?r.continue():r.abort())
      await auto.goto(base+'/',{waitUntil:'commit'})
      await auto.locator('html[lang="'+tag+'"] .bn-lang select').waitFor({state:'attached',timeout:6000})
      await auto.close()
    }
    const p=await b.newPage({locale:'fr-FR'})
    p.setDefaultTimeout(6000)
    await p.route('**/*',r=>new URL(r.request().url()).origin===base&&r.request().method()==='GET'?r.continue():r.abort())
    for(const [old,next] of [['/','/'],['/en/','/'],['/de/oe/by-1030/','/en/oe/by-1030/'],['/pt/parts/','/en/parts/'],['/pt-BR/oe/by-1030/','/en/oe/by-1030/'],['/ru-RU/oe/by-1030/','/ru/oe/by-1030/'],['/es/about#qualifications','/es-419/about'],['/en/oe/by-1030/?locale=es','/es-419/oe/by-1030/'],['/en/oe/by-1030/?locale=ja','/en/oe/by-1030/'],['/quote.html?lang=zh','/quote.html'],['/batch.html?lang=pt','/en/batch.html'],['/about?lang=ru','/ru/about'],['/about','/about']]){
      await p.goto(base+old,{waitUntil:'commit'})
      await p.waitForURL(u=>u.pathname===next&&(!u.searchParams.has('locale')),{waitUntil:'domcontentloaded'})
      await p.locator('.bn-lang select').waitFor({state:'attached'})
      console.log(old,'=>',new URL(p.url()).pathname)
    }
    fs.writeFileSync(path.join(reportDir,'browser.json'),JSON.stringify(results,null,2))
    assert.equal(results.length,4)
  }finally{await b.close()}
}
const app=server().listen(0,'127.0.0.1',async()=>{
  try{await run('http://127.0.0.1:'+app.address().port)}
  catch(e){console.error(e.message.slice(0,480),e.stack.split('\n').filter(l=>l.includes('check.cjs')));process.exitCode=1}
  finally{app.close()}
})

