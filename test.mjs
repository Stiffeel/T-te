import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {randomBytes} from 'node:crypto'
import {service} from './server.mjs'
let code=['bank','engine','general','phonetic'].map(f=>readFileSync(f+'.js','utf8')).join('\n')
const {words,letters,parse,cells,align,forms,choices,cards,selectItem,replay,bucket,phonetic,general}=runInNewContext(code+';({words,letters,parse,cells,align,forms,choices,cards,selectItem,replay,bucket,phonetic,general})')
assert.equal(cells('قازاق').length,5)
assert.equal(cells('ٴتىل').length,3)
assert.equal(cells('كۇن').length,3)
assert.equal(parse('ٶ').join(''),'ٴو')
assert.equal(forms('ا').length,2)
assert.equal(forms('ق').length,4)
for(const layout of [phonetic,general])for(const w of [...words,...letters]){
 for(const c of parse(w.ar))assert(layout.join('').includes(c)||' .'.includes(c),c)
}
for(const w of words){
 for(let i=0;i<w.ar.length;i++){
 for(const t of [w.ar.slice(0,i)+w.ar.slice(i+1),w.ar.slice(0,i)+'ت'+w.ar.slice(i),w.ar])
 assert.equal(align(w.ar,t).filter(([a,b])=>a!==b).length,Number(t!==w.ar))
 }
}
const item=words[0].id,time=Date.now()-3*86400000
replay(Array.from({length:10},(_,i)=>({id:String(i),time,item,ok:true,skill:'copy'})))
assert.equal(cards.size,0)
replay([{id:'a',item,time,skill:'recognition',ok:true}])
assert.equal(bucket(words[0],'meaning'),'due')
replay([{id:'b',item,time:Date.now(),skill:'recognition',ok:true}])
assert.equal(bucket(words[0],'meaning'),'known')
let state={n:0,used:[],retry:[{id:item,at:4}]}
for(;state.n<500;state.n++){
 if(state.n===4)state.last=words[1].id
 const [x,why]=selectItem(words,'meaning',state)
 if(state.n===4)assert.equal(why,'retry')
 assert.notEqual(x.id,state.last);state.last=x.id
 assert.equal(new Set(choices(x,words).map(y=>y.ar)).size,4)
}
assert.equal(selectItem([words[0],words[1]],'meaning',{n:5,used:[words[1].id],retry:[]})[1],'known')
const uid=()=>randomBytes(16).toString('hex')
const a=uid(),b=uid(),server=service(':memory:',[a,b])
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port
const sync=async(token,events=[],cursor=0)=>fetch(url+'/sync',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({events,cursor})})
try{
 assert.equal((await fetch(url)).status,200)
 assert.equal((await sync('bad')).status,401)
 let event={id:uid(),round:uid(),time,seq:1,device:uid(),item,version:1,skill:'recognition',mode:'meaning',reason:'new',hint:false,hard:false,ok:true,repeat:false,ms:600,layout:0,wrong:null}
 await Promise.all([sync(a,[event]),sync(a,[event]),sync(a,[{...event,id:uid(),device:uid()}])])
 const result=await (await sync(a)).json()
 assert.equal(result.events.length,2)
 assert.equal((await (await sync(b)).json()).events.length,0)
 assert.equal((await (await sync(a,[],result.cursor)).json()).events.length,0)
 console.log('PASS',words.length,'words',letters.length,'letters, 500 selections, concurrent sync, cursor, deduplication and account isolation')
}finally{server.close()}

// Rebuild spaced evidence from the original per-question events on each device.
{
 const {mastery,replay,appendEvents,bucket,words,levelOf,dimensionDue,selectItem,dayMs}=runInNewContext(code+';({mastery,replay,appendEvents,bucket,words,levelOf,dimensionDue,selectItem,dayMs})')
 const w=words[0],start=Date.now()-2*dayMs
 const event=(mode,i,extra={})=>({id:mode+i,mode,item:w.id,skill:mode==='read'?'reading':'recognition',
 time:start+Math.floor(i/2)*dayMs+i,ms:1900,ok:true,...extra})
 const six=m=>Array.from({length:6},(_,i)=>event(m,i))
 const meaning=six('toZh').map((e,i)=>i%2?event('fromZh',i):e)
 const sound=six('toCy').slice(0,5),hearing=six('listen')
 const state=()=>mastery.get(w.id)
 replay([...meaning,...sound,...hearing].map(e=>({...e,time:start})))
 assert.equal(levelOf(state()),0)
 replay([...six('toZh'),...sound.map(e=>({...e,ms:3200})),...hearing.map((e,i)=>({...e,hint:i===0,repeat:i===1}))])
 assert.equal(levelOf(state()),0)
 replay(hearing)
 assert.equal(bucket(w,'listen'),'resting')
 assert.equal(bucket(w,'toCy'),'new')
 assert.equal(bucket(w,'join'),'new')
 assert.equal(bucket(w,'spell'),'new')
 const all=[...meaning,...sound,...hearing]
 replay(all.slice().reverse())
 assert.equal(levelOf(state()),3)
 assert.equal(bucket(w,'join'),'resting')
 assert.equal(bucket(w,'spell'),'new')
 const before=JSON.stringify(state())
 replay(all.slice())
 assert.equal(JSON.stringify(state()),before)
 const due=dimensionDue(w.id,'listen')
 assert.equal(due,hearing.at(-1).time+3*dayMs)
 assert.equal(bucket(w,'listen',due),'due')
 appendEvents([event('listen',7,{time:due})])
 assert.equal(state().hearing.due,due+7*dayMs)
 appendEvents([event('dictate',8,{skill:'recall',ok:false,time:due+1})])
 assert.equal(levelOf(state()),3)
 appendEvents([event('listen',9,{time:due+2,ok:false})])
 assert.equal(levelOf(state()),2)
 assert.equal(bucket(w,'listen',due+3),'weak')
 assert.equal(state().meaning.due,meaning.at(-1).time+3*dayMs)
 assert.equal(selectItem([w],'listen',{n:1,retry:[],used:[]})[0],w)
 replay([])
 assert.equal(mastery.size,0)
 console.log('PASS independent mastery, day limits, speed, hearing, spacing, lapses, replay and reset')
}
