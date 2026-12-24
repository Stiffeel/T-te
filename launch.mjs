import {service} from './server.mjs'
import {execFile} from 'node:child_process'
const port=Number(process.env.PORT||8787)
const server=service('tote.sqlite',(process.env.TOTE_TOKENS||'').split(','))
server.listen(port,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+port
 console.log(url)
 if(process.platform==='win32')execFile('explorer.exe',[url],()=>{})
})
