'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const {chromium}=require('playwright-core')
const {server}=require('./preview.cjs')
const {markets,link}=require('../languages')
const headings={en:'Past awards and association records',zh:'历年荣誉与协会记录',es:'Reconocimientos anteriores y afiliaciones',ru:'Архив наград и документов об участии в ассоциациях'}
const out=path.resolve(__dirname,'../../four-language-build')
async function check(base){
  const b=await chromium.launch({channel:'chrome'})
  try{
    for(const [code,{tag}] of Object.entries(markets)){
      const page=await b.newPage({locale:tag,reducedMotion:'reduce'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',r=>r.request().url().startsWith(base+'/')&&r.request().method()==='GET'?r.continue():r.abort())
      page.setDefaultTimeout(5500)
      const find=selector=>page.locator(selector)
      for(const width of [1366,375]){
        await page.setViewportSize({width,height:860})
        for(const route of ['/','/about']){
          const r=await page.goto(base+link(route,code)+'#honors')
          assert.equal(r.status(),200)
          const group=find('#honors'), cards=find('.honor-item'), dialog=find('#honorView')
          assert.equal(await find('#honorsTitle').textContent(),headings[code])
          assert.equal(await find('#qualifications').count(),1)
          assert.equal(await cards.count(),5)
          await group.scrollIntoViewIfNeeded()
          await group.evaluate(el=>Promise.all([...el.querySelectorAll('img')].map(img=>{img.loading='eager';return img.decode()})))
          assert(await group.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
          const filename=tag+'-'+(route==='/'?'home':'about')+'-'+width+'.png'
          await group.screenshot({path:path.join(out,'honors-'+filename)})
          await cards.first().click()
          for(let j=0;j<5;j++){
            await dialog.locator('img').evaluate(img=>img.decode())
            assert.equal(await find('#honorTitle').textContent(),await cards.nth(j).locator('[data-full-title]').textContent())
            assert.equal(new URL(await find('#honorView img').getAttribute('src'),base).pathname,await cards.nth(j).getAttribute('href'))
            await find('#honorView [data-zoom-toggle]').click()
            assert.equal(await find('#honorView [data-zoom-toggle]').getAttribute('aria-pressed'),'true')
            if(j===0&&route==='/'&&width===375)await page.screenshot({path:path.join(out,'zoom-'+filename)})
            await find('#honorView [data-zoom-toggle]').click()
            await find('#honorView [data-next]').click()
          }
          await page.keyboard.press('ArrowLeft')
          assert.equal(await find('#honorView [data-ref]').textContent(),'CCQE001612088')
          await page.keyboard.press('Escape')
          assert(!await dialog.isVisible())
          await find('.cert-action').click()
          assert(await find('#certView').isVisible())
          await page.keyboard.press('Escape')
          console.log('OK',filename)
        }
      }
      assert.deepEqual(errors,[])
      await page.close()
    }
  }finally{await b.close()}
}
require('node:fs').mkdirSync(out,{recursive:true})
const app=server()
app.listen(0,'127.0.0.1',()=>check('http://127.0.0.1:'+app.address().port)
  .catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.close()))
