import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {service} from './server.mjs'
import {runInNewContext} from 'node:vm'
const dir=mkdtempSync(join(tmpdir(),'tote-'))
const db=join(dir,'tote.sqlite')
const uid=()=>randomBytes(32).toString('hex')
const a=uid(),b=uid(),key=uid(),requests=[]
const cfg={region:'eastasia',voice:'kk-KZ-AigulNeural',key,limit:1000}
const records=runInNewContext(readFileSync('bank.js','utf8')+';records')
let server
async function start(){
 // Transport contract test only. No Azure call or playable audio.
 server=service(db,[a,b],async(config,text)=>{
 if(config.key!==key)throw Error('azure-429')
 assert.equal(config.key,key)
 requests.push(text)
 await new Promise(resolve=>setTimeout(resolve,5))
 return Buffer.from('test-payload')
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
}
async function stop(){
 server.close()
 await once(server,'close')
 server=null
}
function call(token,path='speech',method='GET',body){
 return fetch('http://127.0.0.1:'+server.address().port+'/'+path,{method,headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)})
}
const clip=id=>'audio/'+encodeURIComponent(id)
try{
 await start()
 assert.equal((await call('bad')).status,401)
 assert.equal((await call(a,'speech','PUT',{...cfg,region:'evil.test/'})).status,422)
 const limited=await call(a,'speech','PUT',{...cfg,key:uid()})
 assert.deepEqual(await limited.json(),{reason:'provider',code:'azure-429'})
 assert.equal((await call(a,'speech','PUT',cfg)).status,200)
 await stop()
 assert(!readFileSync(db).includes(key))
 await start()
 const info=await (await call(a)).json()
 assert(info.configured)
 assert(!JSON.stringify(info).includes(key))
 assert.equal((await (await call(b)).json()).configured,false)
 assert.equal((await call(b,clip('letter-ب'))).status,404)
 const responses=await Promise.all([call(a,clip('letter-ب')),call(a,clip('letter-ب'))])
 for(const response of responses)assert.equal(response.status,200)
 assert.deepEqual(requests,['а','бі'])
 for(const item of records.values()){
 const response=await call(a,clip(item.id))
 assert.equal(response.status,200,item.id)
 await response.arrayBuffer()
 }
 assert(requests.includes('ұұ')&&requests.includes('ее'))
 assert(requests.includes('ті'))
 assert(!requests.includes('т'))
 assert.equal(requests.length,new Set([...records.values()].map(item=>item.cue||item.cy)).size)
 assert.equal((await (await call(a,'available')).json()).length,records.size)
 assert.equal((await call(a,'speech','PUT',{...cfg,limit:1})).status,429)
 assert.equal((await call(a,'speech','DELETE')).status,200)
 assert.equal((await (await call(a)).json()).configured,false)
 assert.equal((await call(a,clip('letter-ب'))).status,404)
 console.log('PASS cross-session config, encrypted persistence, isolation, limit, deletion and '+records.size+' speech routes')
}finally{
 if(server)await stop()
 rmSync(dir,{recursive:true,force:true})
}
