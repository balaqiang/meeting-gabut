import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
await mkdir('.test-output',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--mute-audio']})
try{
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,deviceScaleFactor:1})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const tap=s=>p.locator(s).tap()
  const shot=async n=>{await p.waitForTimeout(440);await p.screenshot({path:'.test-output/touch'+n+'.png'})}
  await p.goto(process.env.URL||'http://localhost:3000/')
  await p.locator('.tag.self').waitFor()
  await tap('#rooms');await tap('#create')
  await shot('Create')
  await tap('.venueCard[data-venue="moon"]');await tap('#confirmCreate')
  await p.locator('body[data-venue=moon]').waitFor({state:'attached'})
  await tap('#avatar');await shot('Avatar');await tap('.acc button:last-child');await tap('#panel .gold')
  await tap('#jump')
  await p.setViewportSize({width:667,height:375})
  await tap('#rooms');await shot('Rooms')
  await tap('.venueRow [data-venue="mars"]')
  await p.locator('body[data-venue=mars]').waitFor({state:'attached'})
  await tap('#panel .close')
  await tap('#camera');await tap('[data-view="3"]')
  assert.equal(await p.isVisible('#jump'),false)
  await tap('#backPlay')
  await p.setViewportSize({width:390,height:844})
  await tap('#jump')
  await p.locator('#toast.show').waitFor({state:'detached'})
  const client=await p.context().newCDPSession(p)
  const stick=await p.locator('#stick').boundingBox()
  const x=stick.x+stick.width*.9,y=stick.y+stick.height/2
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  try{await p.waitForFunction(()=>Number(document.querySelector('.tag.self').dataset.x)>.1)}
  finally{await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
  await shot('Move')
  assert.deepEqual(errors,[])
  console.log('PASS mobile taps, portrait and landscape, avatar, jump, camera and joystick')
}finally{await browser.close()}
