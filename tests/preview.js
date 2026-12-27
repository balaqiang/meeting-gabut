import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage()
  page.on('console',msg=>console.log(msg.text().slice(0,350)))
  page.on('pageerror',e=>console.error(e))
  for(const [width,height,name] of [[1440,900,'preview'],[390,844,'mobile']]){
    await page.setViewportSize({width,height})
    await page.goto(process.env.URL||'http://localhost:3000/')
    await page.waitForTimeout(1350)
    await page.screenshot({path:name+'.png'})
  }
}finally{await browser.close()}
