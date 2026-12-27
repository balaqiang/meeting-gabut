import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const publishShots=process.argv.includes('--screenshots')
await mkdir('.test-output',{recursive:true})
if(publishShots)await mkdir('docs/screenshots',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  page.setDefaultTimeout(30000)
  await page.addInitScript(()=>{
    window.__THREE_DEVTOOLS__=new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe',({detail})=>{
      if(detail.isScene)window.stageScene=detail
    })
  })
  page.on('pageerror',e=>errors.push(String(e)))
  const click=selector=>page.locator(selector).click()
  const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:'.test-output/'+name+'.png'})}
  async function preview(name){
    if(!publishShots)return
    await page.waitForSelector('#toast.show',{state:'detached'})
    await page.mouse.move(2,2)
    await page.waitForTimeout(600)
    await page.screenshot({path:'docs/screenshots/'+name+'.png'})
  }
  async function checkLayout(width,height){
    await page.setViewportSize({width,height})
    const problems=await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('header button,footer button,#turn button')]
        .filter(b=>b.getClientRects().length)
      const issues=[]
      for(const [i,b] of buttons.entries()){
        const r=b.getBoundingClientRect(),name=b.id||b.dataset.dir
        if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)issues.push(name+' clipped')
        for(const other of buttons.slice(i+1)){
          const a=other.getBoundingClientRect()
          if(a.left<r.right-1&&a.right>r.left+1&&a.top<r.bottom-1&&a.bottom>r.top+1)
            issues.push(name+' overlaps '+(other.id||other.dataset.dir))
        }
      }
      return issues
    })
    assert.deepEqual(problems,[],width+'x'+height+' '+problems.join(', '))
  }
  async function changeVenue(id){
    await click('#rooms')
    await click('.venueRow [data-venue="'+id+'"]')
    await page.locator('body[data-venue="'+id+'"]').waitFor({state:'attached'})
    await page.keyboard.press('Escape')
    assert.equal(await page.isVisible('#jump'),id!=='theater')
  }
  await page.goto(process.env.URL||'http://localhost:3000/')
  await page.waitForURL(/\?r=/)
  const orig=page.url(),code=new URL(orig).searchParams.get('r')
  await page.locator('.self .ping').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await preview('teater')
  for(const venue of ['moon','mars']){
    await changeVenue(venue)
    await preview(venue==='moon'?'bulan':'mars')
    await click('#jump')
    await page.waitForFunction(()=>window.stageScene.getObjectByName('actor0')?.position.y>.15)
    for(const size of [[320,568],[360,740],[568,320],[667,375],[768,1024],[850,640],[390,844]])await checkLayout(...size)
    if(venue==='mars')await preview('ponsel')
    await page.setViewportSize({width:1366,height:768})
  }
  await changeVenue('theater')
  console.log('PASS — three venues, jumping and responsive controls')
  await click('#rooms');await click('#create')
  await click('.venueCard[data-venue=moon]')
  await click('#newLimitDec');await click('#confirmCreate')
  await page.waitForURL(u=>u.href!==orig)
  await page.locator('body[data-venue=moon]').waitFor({state:'attached'})
  await click('#rooms');await click('#join')
  await page.fill('#joinCode',code)
  await page.keyboard.press('Enter')
  await page.waitForURL(orig)
  await click('#avatar')
  await page.fill('#name','Lira')
  await click('.swatches:not(.tones) button:nth-child(3)')
  await click('.hair button:nth-child(2)')
  await click('#panel .gold')
  await page.locator('[data-name=Lira]').waitFor()
  await click('#pose');await click('#panel .option:last-child')
  await click('#camera');await click('[data-view="2"]')
  await shot('overhead')
  await click('#camera');await click('[data-view="1"]')
  await shot('pov')
  await click('#camera');await click('[data-view="3"]')
  await shot('spectate')
  await click('#camera');await click('[data-view="4"]')
  await page.mouse.move(410,230);await page.mouse.down()
  await page.mouse.move(556,330,{steps:7});await page.mouse.up()
  await page.mouse.wheel(0,-150)
  await shot('orbit')
  await click('#backPlay')
  await click('#wings')
  await page.waitForFunction(()=>+document.querySelector('.self').dataset.x>8.5,null,{timeout:30000})
  await shot('wing')
  await page.keyboard.press('e')
  await page.locator('.self[data-hold="8"]').waitFor()
  await shot('carry')
  await click('#wings')
  await page.waitForFunction(()=>+document.querySelector('.self').dataset.x<2.2,null,{timeout:30000})
  await page.keyboard.press('e')
  await page.locator('.self[data-hold="-1"]').waitFor()
  await shot('placed')
  await click('#invite')
  assert.equal(await page.inputValue('#share'),orig)
  await click('dialog .close')
  await page.setViewportSize({width:390,height:844})
  for(const id of ['avatar','board','users','pose','prop','camera','rooms']){
    await click('#'+id)
    await page.locator('#panel').waitFor()
    assert.ok(await page.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),id+' panel overflow')
    await page.keyboard.press('Escape')
  }
  await click('#guide');await click('dialog .close')
  await click('#prop');await shot('props')
  await click('.propGrid .option:nth-child(7)')
  await page.mouse.click(124,431)
  await click('#done')
  await click('#rooms');await shot('rooms')
  await click('#rooms')
  await click('#leave');await click('#exit')
  await click('#newRoom');await click('#confirmCreate');await page.waitForURL(/\?r=/)
  assert.deepEqual(errors,[])
  console.log('PASS — room creation, code join, appearance, gesture, camera, invite, mobile prop menu, exit, rejoin')
}finally{await browser.close()}
