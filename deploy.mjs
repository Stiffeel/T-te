import {readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {createInterface} from 'node:readline/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const check=process.argv.includes('--check')
function run(command,output){
 return new Promise((resolve,reject)=>{
 const child=spawn(command,{shell:true,stdio:'inherit',env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'}})
 child.on('error',reject)
 child.on('close',code=>code===0?resolve():reject(Error('部署工具未完成，请保留窗口中的报错。')))
 })
}
async function main(){
 const token=readFileSync('account.local','utf8').trim()
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('本机令牌格式不符，请勿重新生成或发送令牌。')
 const name='tote-sync-'+createHash('sha256').update('worker-name:'+token).digest('hex').slice(0,10)
 await import('./cloud.mjs')
 const npx=process.platform==='win32'?'npx.cmd':'npx'
 const cli=npx+' --yes wrangler@4'
 console.log('本机检查通过，已生成 Töte 后端。')
 if(check)return
 console.log('将在你的 Cloudflare 账户部署 '+name+'，使用 Workers 和 SQLite Durable Objects。')
 console.log('将上传后端，并把个人令牌保存为 Cloudflare Secret，不会上传本机练习历史。请确认使用免费计划；若要求付费请停止。')
 const rl=createInterface({input:process.stdin,output:process.stdout})
 let answer
 try{answer=await rl.question('按回车继续，输入 N 退出。')}finally{rl.close()}
 if(answer.trim())return
 console.log('将复用 Cloudflare 登录。若询问注册 workers.dev 子域名，请输入 Y，再按提示取一个名字。')
 mkdirSync('.wrangler',{recursive:true})
 const file='.wrangler/setup-'+randomBytes(8).toString('hex')+'.json'
 const output=file+'.jsonl'
 let log=''
 writeFileSync(file,JSON.stringify({TOTE_TOKENS:token}),{flag:'wx',mode:0o600})
 try{
 await run(cli+' deploy --name '+name+' --secrets-file '+file,output)
 try{log=readFileSync(output,'utf8')}catch{}
 }finally{rmSync(file,{force:true});rmSync(output,{force:true})}
 const url=log.match(new RegExp('https://'+name+'[.][a-z0-9-]+[.]workers[.]dev\\b','i'))?.[0]
 if(!url){console.log('部署命令已完成，请查看上方的 workers.dev 服务地址。');return}
 console.log('正在检查服务，请稍等。')
 for(let i=0;i<12;i++){
 try{
 const r=await fetch(url+'/health',{redirect:'error',headers:{Origin:'https://stiffeel.github.io'},signal:AbortSignal.timeout(5000)})
 if(r.ok&&(await r.json()).service==='tote'&&r.headers.get('access-control-allow-origin')==='https://stiffeel.github.io'){
 writeFileSync('service.local',url)
 console.log('\n服务已就绪！\n服务地址  '+url+'\n地址已保存到 service.local。个人令牌在 account.local，请勿发送给他人。')
 return
 }
 }catch{}
 await delay(3000)
 }
 console.log('Cloudflare 返回了地址，但暂未通过连接检查。请保留此窗口。\n'+url)
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
