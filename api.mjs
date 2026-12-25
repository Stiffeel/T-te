import {libraryStore} from './library.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {speechStore} from './speech.mjs'
const digest=value=>createHash('sha256').update(value).digest('hex')
function feedback(e){
 const code=/^azure-[45]\d\d$/.test(e.message)||['limit','invalid','network','timeout','empty','not-audio','quota-store','storage','encryption'].includes(e.message)?e.message:'provider'
 return {reason:['azure-401','azure-403'].includes(code)?'credentials':code==='invalid'?'format':code==='limit'?'limit':'provider',code}
}
const fresh=()=>randomBytes(32).toString('hex')
export function createApi({db,records,tokens,atomic,synthesize,offline=()=>null,origins=[]}){
const id=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
const fields='id device seq time item version mode skill round reason repeat hint layout ok hard wrong ms'.split(' ')
const library=libraryStore(db,records,atomic)
function clean(e,account){
 if(!id(e.id)||!id(e.device)||!id(e.round)||!library.item(account,e.item)||e.wrong!==null&&!library.item(account,e.wrong)||
 !['ok','hard','hint','repeat'].every(k=>typeof e[k]==='boolean')||
 !['seq','time','ms','version','layout'].every(k=>Number.isSafeInteger(e[k])&&e[k]>=0)||
 !['mode','skill','reason'].every(k=>typeof e[k]==='string'&&/^[a-zA-Z]{1,24}$/.test(e[k])))throw Error()
 return Object.fromEntries(fields.map(k=>[k,e[k]]))
}

 const speech=speechStore(db,synthesize)
 const insert=db.prepare('INSERT OR IGNORE INTO events(account,id,payload) VALUES(?,?,?)')
 const pull=db.prepare('SELECT cursor,payload FROM events WHERE account=? AND cursor>? ORDER BY cursor LIMIT 101')
 const masters=new Map(tokens.filter(t=>t.length>=32).map(t=>[digest(t),t]))
 function revision(account){return db.prepare('SELECT version FROM resets WHERE account=?').get(account)?.version||0}
 return async function api({name,method,authorization,origin,body}){
 const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'}
 const reply=(status,data={})=>({status,headers,body:JSON.stringify(data)})
 if(origin&&origins.includes(origin)){
 headers['Access-Control-Allow-Origin']=origin
 headers['Access-Control-Allow-Headers']='Authorization, Content-Type'
 headers['Access-Control-Allow-Methods']='GET, POST, PUT, DELETE, OPTIONS'
 }
 if(method==='OPTIONS')return reply(200)
 if(name==='health')return reply(200,{service:'tote',version:1})
 try{
 const auth=authorization?.match(/^Bearer (.+)$/)?.[1]
 if(!auth)return reply(401)
 const hash=digest(auth)
 const account=masters.has(hash)?hash:db.prepare('SELECT account FROM sessions WHERE keyhash=? AND expires>?').get(hash,Date.now())?.account
 const token=masters.get(account)
 if(!token)return reply(401)
 if(name==='session'&&method==='POST'&&masters.has(hash)){
 const session=fresh()
 db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),account,Date.now()+30*86400000)
 return reply(200,{session,account,version:revision(account)})
 }
 if(name==='session'&&method==='DELETE'){
 db.prepare('DELETE FROM sessions WHERE keyhash=?').run(hash)
 return reply(200)
 }
 if(name==='account')return reply(200,{account,version:revision(account)})
 if(name==='reset'&&method==='POST'){
 const {version,confirm}=JSON.parse(body)
 if(confirm!=='重置学习进度'||version!==revision(account))return reply(409)
 atomic(()=>{
 db.prepare('DELETE FROM events WHERE account=?').run(account)
 db.prepare('INSERT OR REPLACE INTO resets VALUES(?,?)').run(account,version+1)
 })
 return reply(200,{version:version+1})
 }
 if(['library','ai','proofread','models'].includes(name))return library.route(account,token,name,method,body,reply)
 if(name==='speech'){
 if(method==='GET')return reply(200,speech.info(account))
 if(method==='DELETE'){speech.remove(account);return reply(200,{configured:false})}
 if(method!=='PUT'||body.length>1024)return reply(400)
 try{return reply(200,await speech.save(account,token,JSON.parse(body)))}
 catch(e){return reply(e.message==='limit'?429:422,feedback(e))}
 }
 if(name.startsWith('audio/')&&method==='GET'){
 const item=library.item(account,decodeURIComponent(name.slice(6)))
 if(!item)return reply(404)
 let data
 try{data=await speech.audio(account,token,item)||offline(item,true)}catch(e){return reply(e.message==='limit'?429:502,feedback(e))}
 if(!data)return reply(404)
 return {status:200,headers:{...headers,'Content-Type':'audio/mpeg'},body:data}
 }
 if(name==='available'){
 const config=speech.info(account)
 return reply(200,[...records.values()].filter(x=>config.configured?speech.has(account,x,config.voice):offline(x,false)).map(x=>x.id))
 }
 if(name!=='sync'||method!=='POST')return reply(404)
 const {cursor,events,version=0}=JSON.parse(body)
 if(version!==revision(account))return reply(409,{version:revision(account),account})
 if(!Number.isSafeInteger(cursor)||cursor<0||!Array.isArray(events)||events.length>50)throw Error()
 const rows=events.filter(e=>!String(e?.item).startsWith('sentence-')).map(e=>clean(e,account))
 if(rows.length)atomic(()=>{for(const row of rows)insert.run(account,row.id,JSON.stringify(row))})
 const page=pull.all(account,cursor),more=page.length>100
 if(more)page.pop()
 return reply(200,{account,libraryVersion:library.version(account),cursor:page.at(-1)?.cursor??cursor,more,events:page.map(r=>JSON.parse(r.payload)).filter(e=>!e.item.startsWith('sentence-'))})
 }catch{return reply(400)}
 }
}
