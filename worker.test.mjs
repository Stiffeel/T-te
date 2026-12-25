import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'

// Run the packaged worker against an isolated SQLite adapter without a live provider.
const code=readFileSync('dist/worker.mjs','utf8').replace("import {DurableObject} from 'cloudflare:workers'","class DurableObject {}")
const {ToteStore}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const db=new DatabaseSync(':memory:')
const ctx={storage:{sql:{exec(sql,...params){
 const rows=db.prepare(sql).all(...params.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v))
 return {toArray:()=>rows}
}},transactionSync(fn){db.exec('BEGIN');try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}}
const token=randomBytes(32).toString('hex')
const origin='https://stiffeel.github.io'
const app=new ToteStore(ctx,{TOTE_TOKENS:token,TOTE_ORIGINS:origin})
const call=(name,key,method='GET',json)=>app.fetch(new Request('https://test.invalid/'+name,{
 headers:{Origin:origin,Authorization:'Bearer '+key},method,body:JSON.stringify(json)}))
assert.equal((await call('health')).headers.get('Access-Control-Allow-Origin'),origin)
const {session}=await (await call('session',token,'POST')).json()
assert.equal((await call('account',session)).status,200)
assert.equal((await call('sync',session,'POST',{cursor:0,version:0,events:[]})).status,200)
const library=await (await call('library',session,'POST',{op:'create',kind:'book',rev:0,title:'课本'})).json()
assert.equal(library.chapters[0].title,'1')
const imported=await (await call('library',session,'POST',{op:'import',kind:'chapter',id:library.chapters[0].id,rev:1,rows:[{raw:'атамнан',cy:'атамнан',ar:'اتامنان',la:'atamnan',zh:'从我爷爷那里'}]})).json()
assert.equal(imported.words[0].cy,'атамнан')
assert.equal((await (await call('ai',session)).json()).model,'gpt-6.2-sol')
assert.equal((await call('reset',session,'POST',{version:0,confirm:'重置学习进度'})).status,200)
assert.equal((await call('sync',session,'POST',{cursor:0,version:0,events:[]})).status,409)
assert.equal((await call('session',session,'DELETE')).status,200)
assert.equal((await call('account',session)).status,401)
db.close()
console.log('PASS packaged Worker login, origin, sync, reset and revocation on local SQLite')
