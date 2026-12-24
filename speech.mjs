import {randomBytes,hkdfSync,createCipheriv,createDecipheriv} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'

export function accounts(){
 const configured=process.env.TOTE_TOKENS?.split(',').map(t=>t.trim()).filter(Boolean)
 if(configured?.length)return configured
 if(!existsSync('account.local'))writeFileSync('account.local',randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
 return [readFileSync('account.local','utf8').trim()]
}

function derive(token,account){
 return hkdfSync('sha256',token,account,'Tote Azure speech v1',32)
}
function seal(key,token,account){
 const nonce=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',derive(token,account),nonce)
 const data=Buffer.concat([cipher.update(key,'utf8'),cipher.final()])
 return Buffer.concat([nonce,cipher.getAuthTag(),data])
}
function open(blob,token,account){
 const cipher=createDecipheriv('aes-256-gcm',derive(token,account),blob.slice(0,12))
 cipher.setAuthTag(blob.slice(12,28))
 return Buffer.concat([cipher.update(blob.slice(28)),cipher.final()]).toString('utf8')
}
const voices=['kk-KZ-AigulNeural','kk-KZ-DauletNeural']
async function azure({region,key,voice},text){
 const url='https://'+region+'.tts.speech.microsoft.com/cognitiveservices/v1'
 const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
 headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'Tote'},
 body:'<speak version="1.0" xml:lang="kk-KZ"><voice name="'+voice+'">'+text+'</voice></speak>'})
 if([401,403].includes(r.status))throw Error('azure-auth')
 if(!r.ok||!r.headers.get('content-type')?.startsWith('audio/'))throw Error('speech')
 const bytes=Buffer.from(await r.arrayBuffer())
 if(!bytes.length)throw Error('empty')
 return bytes
}
export function speechStore(db,synthesize=azure){
 const pending=new Map(),saving=new Set()
 const get=account=>db.prepare('SELECT * FROM speech WHERE account=?').get(account)
 const read=(account,text,voice)=>db.prepare('SELECT data FROM clips WHERE account=? AND text=? AND voice=?').get(account,text,voice)?.data
 const store=(account,text,voice,data)=>db.prepare('INSERT OR REPLACE INTO clips VALUES(?,?,?,?)').run(account,text,voice,data)
 function charge(account,n,limit){
 const date=new Date().toISOString().slice(0,10)
 const used=db.prepare('SELECT used FROM quota WHERE account=? AND day=?').get(account,date)?.used||0
 if(used+n>limit)throw Error('limit')
 db.prepare('INSERT OR REPLACE INTO quota VALUES(?,?,?)').run(account,date,used+n)
 }
 function info(account){
 const row=get(account)
 return row?{configured:true,region:row.region,voice:row.voice,limit:row.ceiling,revision:row.revision}:{configured:false}
 }
 async function save(account,token,{key,region,voice,limit}){
 if(typeof key!=='string'||!/^[-_a-zA-Z0-9.+=/]{16,256}$/.test(key)||typeof region!=='string'||! /^[a-z][a-z0-9]{1,39}$/.test(region)||!voices.includes(voice)||!Number.isInteger(limit)||limit<1||limit>100000||saving.has(account))throw Error('invalid')
 saving.add(account)
 try{
 charge(account,1,limit)
 const sample=await synthesize({region,key,voice},'а')
 db.prepare('INSERT OR REPLACE INTO speech VALUES(?,?,?,?,?,?)').run(account,seal(key,token,account),region,voice,limit,randomBytes(12).toString('hex'))
 store(account,'а',voice,sample)
 return info(account)
 }finally{saving.delete(account)}
 }
 function remove(account){
 if(saving.has(account))throw Error('busy')
 db.prepare('DELETE FROM speech WHERE account=?').run(account)
 db.prepare('DELETE FROM clips WHERE account=?').run(account)
 }
 async function audio(account,token,item){
 const row=get(account)
 if(!row)return null
 const text=item.cy.normalize('NFC')
 if(!/^[\p{Script=Cyrillic} .!?,-]+$/u.test(text))throw Error('unsupported')
 const hit=read(account,text,row.voice)
 if(hit)return hit
 const k=row.revision+'/'+text
 if(pending.has(k))return pending.get(k)
 charge(account,text.length,row.ceiling)
 const job=synthesize({...row,key:open(row.secret,token,account)},text).then(bytes=>{
 if(get(account)?.revision!==row.revision)throw Error('changed')
 store(account,text,row.voice,bytes)
 return bytes
 }).finally(()=>pending.delete(k))
 pending.set(k,job)
 return job
 }
 return {info,save,remove,audio,has:(account,item,voice)=>!!read(account,item.cy.normalize('NFC'),voice)}
}
