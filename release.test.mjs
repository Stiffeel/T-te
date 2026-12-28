import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {service} from './server.mjs'

const read=f=>readFileSync(f,'utf8')
const warm=";appendEvents(words.flatMap(w=>['listen','toCy','join'].map((mode,i)=>({item:w.id,mode,skill:'recognition',time:100+i,ok:true,ms:1700}))))"
const {choiceSet,forms,letters,words,align,hasChoices,preserveMarks}=runInNewContext(read('bank.js')+'\n'+read('engine.js')+warm+';({choiceSet,forms,letters,words,align,hasChoices,preserveMarks})')
for(const [cy,cue] of Object.entries({й:'иии',е:'ее',у:'ууу',ұ:'ұұ'}))assert.equal(letters.find(l=>l.cy===cy).cue,cue)
for(const x of letters){
 for(let pos=-1;pos<forms(x.ar).length;pos++){
 const {options,labels}=choiceSet(x,'hearLetter',pos)
 assert.equal(new Set(labels).size,4)
 assert(options.includes(x))
 assert.equal(new Set(options.map((y,i)=>forms(y.ar).indexOf(labels[i]))).size,1)
 labels.forEach((v,i)=>assert(forms(options[i].ar).includes(v)))
 }
}
assert.equal(preserveMarks('بۇل ۇي جاڭا.','Бұл үй жаңа.'),'بۇل ٴۇي جاڭا.')
assert(words.every(x=>x.type==='word'&&!x.ar.includes(' ')))
assert.equal(words.filter(hasChoices).length>=50,true)
for(const x of words){
 for(const mode of ['fromZh','toZh']){
 const {options,labels}=choiceSet(x,mode)
 assert.equal(labels[options.indexOf(x)],mode==='toZh'?x.zh:x.ar)
 assert.equal(new Set(labels).size,4)
 assert.equal(new Set(options.map(w=>w.zh)).size,4)
 if(mode==='fromZh'&&hasChoices(x))for(const y of options)assert(align(x.ar,y.ar).filter(([a,b])=>a!==b).length<=2)
 }
 assert.equal(new Set(choiceSet(x,'listen').labels).size,4)
 if(hasChoices(x))for(const mode of ['join','listen','fromCy']){
 const {options,labels}=choiceSet(x,mode)
 assert.equal(new Set(labels).size,4)
 assert.equal(options.filter(y=>y===x).length,1)
 for(const y of options)assert(align(x.ar,y.ar).filter(([a,b])=>a!==b).length<=2)
 }
 const {options,labels}=choiceSet(x,'toCy',-1)
 assert.equal(labels[options.indexOf(x)],x.cy)
 assert.equal(new Set(labels).size,4)
}
console.log('PASS all legal letter positions, four distinct letters and Cyrillic choices')

{
 const {words,resetChoices,choiceSet}=runInNewContext(read('bank.js')+'\n'+read('engine.js')+warm+';({words,resetChoices,choiceSet})')
 const x=words[0]
 const duplicates=[{...x,ar:'اناب',zh:'妈妈、母亲'}, {...x,ar:'انات',zh:'母 亲。'}, {...x,zh:'妈妈'}]
 words.push(...duplicates)
 resetChoices()
 for(const mode of ['fromZh','toZh'])for(let i=0;i<20;i++){
 const {options,labels}=choiceSet(x,mode)
 assert.equal(new Set(labels).size,4)
 assert(options.every(w=>!duplicates.includes(w)))
 }
}
console.log('PASS meaning choices exclude duplicate spellings and overlapping imported glosses')

// Compare the indexed candidates with full edit-distance alignment, including long entries.
{
 const {words,resetChoices,closeWords,align}=runInNewContext(read('bank.js')+'\n'+read('engine.js')+';({words,resetChoices,closeWords,align})')
 const sample='ٴابپتجچحخدرزسشعفقكگڭ'
 for(let n=9;n<=17;n++){
 const ar=sample.slice(0,n)
 for(const v of [ar,ar.slice(1)+'ب',ar.slice(0,5)+'ي'+ar.slice(6),ar.slice(2)])words.push({ar:v})
 }
 resetChoices()
 for(const w of words){
 const values=new Set(closeWords(w).map(c=>c.y.ar))
 for(const y of words){
 const distance=align(w.ar,y.ar).filter(([a,b])=>a!==b).length
 assert.equal(values.has(y.ar),distance>0&&distance<=2,w.ar+' '+y.ar)
 }
 }
 console.log('PASS indexed distractors match exhaustive alignment')
}
const master=randomBytes(32).toString('hex')
const server=service(':memory:',[master],async()=>Buffer.from('transport-only'))
server.listen(0,'127.0.0.1')
await once(server,'listening')
try{
 const base='http://127.0.0.1:'+server.address().port
 const origin='https://stiffeel.github.io'
 const call=(path,token='',method='GET',body)=>fetch(base+'/'+path,{headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},method,body:JSON.stringify(body)})
 for(const file of read('sw.js').split('assets=')[1].split(']')[0].slice(1).replaceAll("'","").split(','))assert.equal((await call(file)).status,200,file)
 const preflight=await call('session','','OPTIONS')
 assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
 assert.equal((await fetch(base+'/health',{headers:{Origin:'https://example.org'}})).headers.get('access-control-allow-origin'),null)
 const {session}=await (await call('session',master,'POST')).json()
 const other=(await (await call('session',master,'POST')).json()).session
 assert.notEqual(session,other)
 const uid=()=>randomBytes(16).toString('hex')
 const event={id:uid(),round:uid(),time:Date.now(),seq:1,device:uid(),item:words.find(x=>x.cy==='тіл').id,version:1,skill:'recognition',mode:'toCy',reason:'new',hint:false,hard:false,ok:true,repeat:false,ms:600,layout:0,wrong:null}
 const sync=(key,events,version=0)=>call('sync',key,'POST',{events,version,cursor:0})
 assert.equal((await sync(session,[event])).status,200)
 assert.equal((await call('speech',session,'PUT',{voice:'kk-KZ-AigulNeural',region:'eastasia',limit:20,key:uid()})).status,200)
 assert.equal((await call('reset',session,'POST',{version:0})).status,409)
 const synced=(await (await sync(other,[])).json()).events
 assert.equal(synced.length,1)
 assert.equal(words.find(w=>w.id===synced[0].item).ar,'ٴتىل')
 const exposure={...event,id:uid(),round:uid(),item:words[0].id,seq:2,skill:'exposure',reason:'shown',hint:true,repeat:true,ok:false,ms:0}
 assert.equal((await sync(session,[{...event,id:uid(),item:'sentence-old'},exposure])).status,200)
 const full=(await (await sync(other,[])).json()).events
 assert.equal(full.length,2)
 const state=runInNewContext(read('bank.js')+'\n'+read('engine.js')+';replay(events);({encountered,seen,recent,cards})',{events:full})
 assert.equal(state.encountered.size,2)
 assert(state.encountered.has(exposure.item))
 assert(!state.seen.has(exposure.item))
 assert.equal(state.recent.length,1)
 assert.equal(state.cards.size,1)
 console.log('PASS synced exposure counts toward coverage only')
 assert.equal((await call('reset',session,'POST',{version:0,confirm:'重置学习进度'})).status,200)
 assert.equal((await sync(other,[event])).status,409)
 assert.deepEqual((await (await sync(other,[],1)).json()).events,[])
 assert((await (await call('speech',other)).json()).configured)
 assert.equal((await call('session',session,'DELETE')).status,200)
 assert.equal((await call('account',session)).status,401)
 console.log('PASS offline shell, Pages CORS, two logins, reset confirmation, stale-device rejection, voice retained, session revocation')
}finally{server.close()}

// Feed recorded event shapes into the real ink handler and count drawing operations.
const win=new EventTarget(),doc=new EventTarget()
doc.createElement=()=>({getContext:()=>({drawImage(){}})})
runInNewContext(read('engine.js')+'\n'+read('ink.js'),{window:win,document:doc,devicePixelRatio:2,AbortController,
 ResizeObserver:class{observe(){}disconnect(){}},prefs:{pen:true,width:3,smooth:25,taper:0},put:()=>{},locked:false,toggle:()=>''})
for(let page=0;page<50;page++){
 let dots=0,strokes=0
 const g={setTransform(){},drawImage(){},strokeRect(){},fillText(){},measureText:()=>({width:100}),moveTo(){},lineTo(){},quadraticCurveTo(){},beginPath(){},setLineDash(){},arc(){},fill(){dots++},stroke(){strokes++},clearRect(){dots=strokes=0}}
 const c=Object.assign(new EventTarget(),{clientWidth:720,getContext:()=>g,getBoundingClientRect:()=>({left:0,top:0,width:720,height:682}),setPointerCapture(){throw Error('capture unavailable')},hasPointerCapture:()=>false})
 const buttons=Array.from({length:5},()=>({setAttribute(){}}))
 const main=new EventTarget(),host={closest:()=>main,querySelectorAll:s=>s==='button'?buttons:s==='canvas'?[c,c]:[],replaceChildren(){}}
 const ink=win.makeInk(host,'قازاق',false)
 const point={pointerType:'pen',pointerId:1,clientX:70,clientY:120,timeStamp:1,pressure:.4,buttons:1,preventDefault(){}}
 c.onpointerdown({...point,pointerType:'touch'})
 assert.equal(dots,0)
 c.onpointerdown(point)
 c.onpointerdown({...point,timeStamp:2,clientX:71})
 assert.equal(dots,2)
 c.onpointermove({...point,clientX:72,timeStamp:3})
 assert.equal(strokes,1)
 win.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1,clientX:72,clientY:120}))
 assert.equal(ink.active(),false)
 buttons[2].onclick();assert.equal(dots,1)
 assert.equal(buttons[3].disabled,false)
 buttons[3].onclick();assert.equal(dots,2)
 buttons[4].onclick();assert.equal(dots,0)
 buttons[2].onclick();assert.equal(dots,2)
 const fire=(target,type,props={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props))
 assert.equal(fire(main,'selectstart'),false)
 // Pen moves still reach us outside the canvas after capture failure/loss.
 c.onpointerdown({...point,timeStamp:10})
 fire(c,'lostpointercapture',{pointerId:1})
 assert(ink.active())
 const before=strokes
 fire(win,'pointermove',{pointerId:1,pointerType:'pen',buttons:1,pressure:.4,clientX:72,clientY:122})
 assert.equal(strokes,before+1)
 fire(win,'pointercancel',{pointerId:1,pointerType:'touch'})
 assert(ink.active())
 fire(win,'pointerup',{pointerId:1,clientX:74,clientY:123})
 assert(!ink.active())
 const prev=dots
 c.onpointermove({...point,target:c,timeStamp:11,buttons:0,pressure:0})
 assert.equal(dots,prev)
 c.onpointermove({...point,target:c,timeStamp:12})
 assert.equal(dots,prev+1)
 fire(win,'pointercancel',{pointerId:1})
 const stylus={touchType:'stylus',identifier:5,clientX:80,clientY:8,force:.5}
 const touch=(type,p=stylus)=>fire(c,type,{changedTouches:[p]})
 touch('touchstart',{...stylus,touchType:'direct'})
 assert.equal(dots,prev+1)
 assert.equal(touch('touchstart'),false)
 touch('touchmove',{...stylus,clientY:25})
 touch('touchend')
 assert.equal(dots,prev+2)
 assert(!ink.active())
 // Both orderings must produce one stroke per gesture.
 touch('touchstart')
 c.onpointerdown({...point,clientX:80,clientY:8,timeStamp:performance.now()})
 touch('touchend')
 assert.equal(dots,prev+3)
 c.onpointerdown({...point,clientX:80,clientY:8,timeStamp:performance.now()})
 touch('touchstart')
 fire(win,'pointerup',{pointerId:1,clientX:75,clientY:120})
 touch('touchend')
 assert.equal(dots,prev+4)
 assert(!ink.active())
 // A missing stylus end must not swallow a later pen stroke at the same spot.
 touch('touchstart')
 c.onpointerdown({...point,clientX:81,clientY:8,timeStamp:performance.now()+90})
 assert.equal(dots,prev+6)
 ink.finishStroke()
 buttons[2].onclick();assert.equal(dots,prev+5)
 buttons[2].onclick();assert.equal(dots,prev+4)
 buttons[3].onclick();buttons[3].onclick();assert.equal(dots,prev+6)
 ink.destroy()
 assert.equal(fire(main,'selectstart'),true)
 assert.equal(touch('touchstart'),true)
}
console.log('PASS 50 ink pages, rapid taps, missed down, capture loss, Pencil touch fallback, selection suppression, palm filtering, undo, redo, reversible clear')

// Replay the same noisy pen stream through each preset, measuring the actual
// Canvas path commands rather than just checking that slider values changed.
{
 const tool=Array.from({length:5},()=>({setAttribute(){}}))
 const presets=['跟手','钢笔','更稳'].map(textContent=>({textContent,setAttribute(){}}))
 const paths=[],dots=[]
 const ctx={setTransform(){},drawImage(){},strokeRect(){},fillText(){},measureText:()=>({width:100}),moveTo(){},lineTo(){},beginPath(){},setLineDash(){},
 arc(x,y,r){dots.push([x,y,r])},fill(){},stroke(){},clearRect(){paths.length=0;dots.length=0},
 quadraticCurveTo(cx,cy,x,y){paths.push([x,y,this.lineWidth])}}
 const c=Object.assign(new EventTarget(),{clientWidth:720,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:720,height:682})})
 const host={querySelectorAll:s=>s==='button'?[...tool,...presets]:s==='canvas'?[c,c]:[],replaceChildren(){}}
 const ink=win.makeInk(host,null,true)
 function write(preset){
 preset.onclick()
 const point={pointerType:'pen',pointerId:45,clientX:12,clientY:100,timeStamp:1,pressure:.5,buttons:1,preventDefault(){}}
 c.onpointerdown(point)
 for(let i=1;i<=80;i++)c.onpointermove({...point,clientX:12+i*2,clientY:i%2?101:99,timeStamp:1+4*i,pressure:i%2?.2:.8})
 c.onpointermove({...point,timeStamp:330,clientX:230})
 assert(paths.at(-1)[0]>224,'fast strokes must stay within 6 CSS pixels of the nib')
 ink.finishStroke()
 assert.deepEqual(paths.at(-1).slice(0,2),[230,100])
 assert.equal(dots.length,1)
 const sample=paths.slice(10,75)
 const tip=paths.at(-1)[2]
 const jitter=sample.reduce((sum,p)=>sum+Math.abs(p[1]-100),0)/sample.length
 const widths=sample.map(p=>p[2])
 const spread=Math.max(...widths)-Math.min(...widths)
 const before=JSON.stringify(paths)
 presets[0].onclick()
 tool[2].onclick();assert.equal(paths.length,0)
 tool[3].onclick();assert.equal(JSON.stringify(paths),before)
 tool[2].onclick()
 return {jitter,spread,tip}
 }
 const [quick,pen,steady]=presets.map(write)
 assert(steady.jitter<pen.jitter&&pen.jitter<quick.jitter&&pen.jitter<.3)
 assert(pen.tip<steady.tip&&steady.tip<quick.tip)
 assert(steady.spread<pen.spread&&pen.spread<quick.spread)
 ink.destroy()
 console.log('PASS pen presets, end position, stable undo/redo and simulated mean jitter (px)',[quick,pen,steady].map(p=>p.jitter.toFixed(3)))
}

// Gate both prompts and distractors. Include legacy events with generic skill names.
{
 const {words,choiceSet,replay,appendEvents,meaningWords,resetChoices}=runInNewContext(read('bank.js')+'\n'+read('engine.js')+';({words,choiceSet,replay,appendEvents,meaningWords,resetChoices})')
 let n=0
 const event=(w,mode,extra={})=>({item:w.id,id:String(++n),time:n,ok:true,ms:1000,skill:'recognition',mode,...extra})
 const foundation=w=>['listen','toCy','join'].map(m=>event(w,m))
 const events=words.slice(0,3).flatMap(foundation)
 const fourth=words[3]
 events.push(...['fromCy','join','spell','toZh'].map(m=>event(fourth,m)))
 for(const flag of [{hint:true},{repeat:true},{ok:false},{reason:'retry'},{hard:true}])events.push(event(fourth,'listen',flag))
 events.push(event(words[4],'dictate'),event(words[4],'fromCy'))
 replay(events)
 assert.equal(meaningWords().ready.length,3)
 assert.equal(meaningWords().fallback.size,0)
 const final=event(fourth,'dictate')
 appendEvents([final])
 assert.equal(meaningWords().fallback.size,4)
 for(const m of ['toZh','fromZh']){
 for(const w of words.slice(0,4))assert(choiceSet(w,m).options.every(y=>words.indexOf(y)<4))
 assert.throws(()=>choiceSet(words[4],m))
 }
 appendEvents([event(words[4],'blind')])
 assert.equal(meaningWords().ready.length,5)
 replay([...events,final].reverse())
 assert.equal(meaningWords().fallback.size,4)
 words.splice(0,1);resetChoices()
 assert.equal(meaningWords().fallback.size,0)
 replay([])
 assert.equal(meaningWords().ready.length,0)
 console.log('PASS meaning gate, both directions, valid evidence, mixed history, library changes and reset')
}
