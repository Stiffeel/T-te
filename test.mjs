import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {randomBytes} from 'node:crypto'
import {service} from './server.mjs'
let code=['bank','engine','general','phonetic'].map(f=>readFileSync(f+'.js','utf8')).join('\n')
const {words,sentences,letters,parse,cells,align,forms,choices,cards,selectItem,replay,bucket,phonetic,general}=runInNewContext(code+';({words,sentences,letters,parse,cells,align,forms,choices,cards,selectItem,replay,bucket,phonetic,general})')
assert.equal(cells('قازاق').length,5)
assert.equal(cells('ٴتىل').length,3)
assert.equal(cells('كۇن').length,3)
assert.equal(parse('ٶ').join(''),'ٴو')
assert.equal(forms('ا').length,2)
assert.equal(forms('ق').length,4)
for(const layout of [phonetic,general])for(const w of [...words,...sentences,...letters]){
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
assert.equal(selectItem([words[0],words[1]],'meaning',{n:5,used:[],retry:[]})[1],'known')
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
 console.log('PASS',words.length,'words',sentences.length,'sentences',letters.length,'letters, 500 selections, concurrent sync, cursor, deduplication and account isolation')
}finally{server.close()}
