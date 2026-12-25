import {accounts} from './speech.mjs'
import {audioPath} from './audio.mjs'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createApi} from './api.mjs'
import {runInNewContext} from 'node:vm'
import {pathToFileURL} from 'node:url'
const read=name=>readFileSync(new URL(name,import.meta.url))
const records=runInNewContext(read('bank.js')+';records')
const types={json:'application/json',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
const files=new Set('index.html vocab.js library.js bank.js engine.js scheduler.js app.js review.js account.js playback.js storage.js phonetic.js general.js ink.js style.css icon.svg guest-voice.json app.webmanifest sw.js'.split(' '))
export function service(path,tokens,synthesize){
 const db=new DatabaseSync(path)
 db.exec(read('schema.sql').toString())
 const api=createApi({db,records,tokens,synthesize,origins:['https://stiffeel.github.io',...(process.env.TOTE_ORIGINS||'').split(',').filter(Boolean)],
 atomic(fn){
 db.exec('BEGIN IMMEDIATE')
 try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 },
 offline(item,load){const file=audioPath(item);return existsSync(file)&&(load?readFileSync(file):true)}
 })
 const server=createServer(async(req,res)=>{
 try{
 const name=req.url==='/'?'index.html':req.url.slice(1)
 if(files.has(name)&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
 return res.end(read(name))
 }
 if(!['health','session','account','reset','speech','available','ai','models','proofread','library','sync'].includes(name)&&!name.startsWith('audio/')){
 res.writeHead(404);return res.end()
 }
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;if(body.length>100000){res.writeHead(413);return res.end()}}
 const result=await api({name,method:req.method,authorization:req.headers.authorization,origin:req.headers.origin,body})
 res.writeHead(result.status,result.headers);res.end(result.body)
 }catch{res.writeHead(500);res.end()}
 })
 server.on('close',()=>db.close())
 return server
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT||8787)
 service('tote.sqlite',accounts()).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
}
