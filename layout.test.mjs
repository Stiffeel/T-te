// Run with npm run test:layout on a desktop with Playwright's browser installed.
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import {service} from './server.mjs'
import assert from 'node:assert/strict'
const {chromium,webkit}=createRequire(import.meta.url)('playwright-core')
const browser=await (process.env.BROWSER==='webkit'?webkit:chromium).launch({headless:true})
const server=service(':memory:',[])
server.listen(0,'127.0.0.1')
await once(server,'listening')
const dir='dist/layout'
mkdirSync(dir,{recursive:true})
const errors=[]
try{
 for(const [width,height] of [[402,874],[402,705],[1024,640],[1024,768],[1180,720],[1194,834],[1366,1024]]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:'+server.address().port)
 await page.waitForSelector('.dashboard')
 page.on('dialog',d=>d.accept())
 const views=['home','alphabet','stats']
 if(width>700)views.push('settings','special','letter','copy','toCy','fromZh','toZh','ink','blind','inkListen','read','mix','summary')
 for(const view of views){
 await page.evaluate(async key=>{
 if(key==='fromZh')window.appendEvents(words.slice(0,4).flatMap(w=>['listen','toCy','join'].map((mode,i)=>({item:w.id,mode,skill:'recognition',time:Date.now()+i,ms:1000,ok:true}))))
 if(key==='stats')window.appendEvents(words.slice(0,4).map((w,i)=>({item:w.id,time:Date.now()+i,skill:'handwriting',ok:false})))
 window.home()
 localStorage.removeItem('tote.round')
 if(['home','stats','special','settings'].includes(key))window[key]()
 else if(key==='alphabet')window.alphabet(1)
 else if(key==='summary'){
 await window.start('letter',-1,-1,1)
 await window.answer(false)
 await window.next()
 }else{
 if(key==='inkListen')await window.loadAudio()
 await window.start(key)
 }
 },view)
 if(['ink','blind','inkListen'].includes(view)){
 await page.waitForSelector('canvas')
 const paper=await page.evaluate(()=>{
 const [a,b]=Array.from(document.querySelectorAll('.inkSurface canvas'),c=>c.getBoundingClientRect())
 const sample=getComputedStyle(document.querySelector('.writing .reference'))
 const tools=document.querySelector('.paper .tools').getBoundingClientRect()
 return {same:['x','y','width','height'].every(k=>Math.abs(a[k]-b[k])<1),noSelect:sample.userSelect==='none'||sample.webkitUserSelect==='none',clear:tools.bottom<=b.top,ratio:b.width/b.height}
 })
 assert(paper.same&&paper.noSelect&&paper.clear&&Math.abs(paper.ratio-720/682)<0.01,JSON.stringify({width,height,view,paper}))
 }
 await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
 const overflow=await page.evaluate(()=>{
 const targets=document.querySelectorAll('html,body,main,.letterPane,.practiceBody,.settingsPane,.modeList,.catalog aside,.paper,.metrics')
 return Array.from(targets).filter(el=>el.clientHeight&&
 (el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2))
 .map(el=>[el.className||el.tagName,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
 })
 if(overflow.length)errors.push({view,width,height,overflow})
 await page.screenshot({path:dir+'/'+width+'x'+height+'-'+view+'.png'})
 if(view==='ink'){
 await page.evaluate(()=>{
 const canvas=document.querySelector('.inkSurface canvas:last-child')
 const rect=canvas.getBoundingClientRect()
 const pen={pointerId:8,pointerType:'pen',clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,pressure:.7}
 canvas.dispatchEvent(new PointerEvent('pointerdown',{...pen,buttons:1}))
 canvas.dispatchEvent(new PointerEvent('pointerup',pen))
 })
 await page.click('#shareInk')
 const image=page.locator('.inkPreview img')
 await image.waitFor({state:'visible'})
 assert.deepEqual(await image.evaluate(async img=>{
 await img.decode()
 return [img.naturalWidth,img.naturalHeight]
 }),[1600,1840])
 await page.screenshot({path:dir+'/'+width+'x'+height+'-share.png'})
 await page.click('.inkPreview .flat')
 }
 if(view==='copy'){
 await page.fill('#field','قازاق')
 await page.evaluate(()=>window.check())
 await page.waitForSelector('#feedback button')
 await page.click('#feedback button')
 await page.click('.previous')
 await page.waitForSelector('dialog .past')
 await page.screenshot({path:dir+'/'+width+'x'+height+'-review.png'})
 await page.click('dialog.history>.primary')
 }
 }
 await page.close()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
