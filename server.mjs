import {speechStore,accounts} from './speech.mjs'
import {audioPath} from './audio.mjs'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {pathToFileURL} from 'node:url'
const read=name=>readFileSync(new URL(name,import.meta.url))
const records=runInNewContext(read('bank.js')+';records')
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
const files=new Set('index.html bank.js engine.js scheduler.js app.js playback.js storage.js phonetic.js general.js ink.js style.css icon.svg app.webmanifest sw.js'.split(' '))
const id=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
const fields='id device seq time item version mode skill round reason repeat hint layout ok hard wrong ms'.split(' ')
function clean(e){
 if(!id(e.id)||!id(e.device)||!id(e.round)||!records.has(e.item)||e.wrong!==null&&!records.has(e.wrong)||
 !['ok','hard','hint','repeat'].every(k=>typeof e[k]==='boolean')||
 !['seq','time','ms','version','layout'].every(k=>Number.isSafeInteger(e[k])&&e[k]>=0)||
 !['mode','skill','reason'].every(k=>typeof e[k]==='string'&&/^[a-zA-Z]{1,24}$/.test(e[k])))throw Error()
 return Object.fromEntries(fields.map(k=>[k,e[k]]))
}
export function service(path,tokens,synthesize){
 const db=new DatabaseSync(path)
 db.exec(read('schema.sql').toString())
 const speech=speechStore(db,synthesize)
 const insert=db.prepare('INSERT OR IGNORE INTO events(account,id,payload) VALUES(?,?,?)')
 const pull=db.prepare('SELECT cursor,payload FROM events WHERE account=? AND cursor>? ORDER BY cursor LIMIT 101')
 const server=createServer(async(req,res)=>{
 function reply(code,data){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
 try{
 const name=req.url==='/'?'index.html':req.url.slice(1)
 if(files.has(name)&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
 return res.end(read(name))
 }
 if(!['account','sync','speech','available'].includes(name)&&!name.startsWith('audio/'))return reply(404,{})
 const token=tokens.find(t=>t.length>=32&&req.headers.authorization==='Bearer '+t)
 if(!token)return reply(401,{})
 const account=createHash('sha256').update(token).digest('hex')
 if(name==='speech'){
 if(req.method==='GET')return reply(200,speech.info(account))
 if(req.method==='DELETE'){speech.remove(account);return reply(200,{configured:false})}
 if(req.method!=='PUT')return reply(405,{})
 let raw=''
 for await(const part of req){raw+=part;if(raw.length>1024)return reply(413,{})}
 try{return reply(200,await speech.save(account,token,JSON.parse(raw)))}
 catch(e){return reply(e.message==='limit'?429:422,{})}
 }
 const config=speech.info(account)
 if(name.startsWith('audio/')){
 if(req.method!=='GET')return reply(405,{})
 const item=records.get(decodeURIComponent(name.slice(6)))
 if(!item)return reply(404,{})
 let data
 try{data=await speech.audio(account,token,item)}catch(e){return reply(e.message==='limit'?429:502,{})}
 if(!data&&!existsSync(audioPath(item)))return reply(404,{})
 res.writeHead(200,{'Content-Type':'audio/mpeg','Cache-Control':'private, no-store'})
 return res.end(data||readFileSync(audioPath(item)))
 }
 if(name==='available')return reply(200,[...records.values()].filter(x=>config.configured?speech.has(account,x,config.voice):existsSync(audioPath(x))).map(x=>x.id))
 if(name==='account')return reply(200,{account})
 if(req.method!=='POST')return reply(405,{})
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;if(body.length>100000)return reply(413,{})}
 const {cursor,events}=JSON.parse(body)
 if(!Number.isSafeInteger(cursor)||cursor<0||!Array.isArray(events)||events.length>50)throw Error()
 const rows=events.map(clean)
 db.exec('BEGIN IMMEDIATE')
 try{
 for(const row of rows)insert.run(account,row.id,JSON.stringify(row))
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 const page=pull.all(account,cursor),more=page.length>100
 if(more)page.pop()
 reply(200,{account,cursor:page.at(-1)?.cursor??cursor,more,events:page.map(r=>JSON.parse(r.payload))})
 }catch{reply(400,{})}
 })
 server.on('close',()=>db.close())
 return server
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT||8787)
 service('tote.sqlite',accounts()).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
}
