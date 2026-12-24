import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {azure} from './speech.mjs'
const region='eastasia'
const url='https://eastasia.tts.speech.microsoft.com/cognitiveservices/voices/list'
const hints={
 'azure-400':'请求参数或发音人不受支持。',
 'azure-401':'请检查语音资源的 KEY 1 / KEY 2 和区域是否同属 East Asia。',
 'azure-403':'Azure 拒绝访问，请核对资源网络限制、密钥认证和订阅状态。',
 'azure-429':'Azure 限流或额度不足，请稍后再试。',
 network:'无法连接 Azure，请检查电脑网络。',
 timeout:'Azure 连接超时。',
 empty:'响应中的音频为空。',
 'not-audio':'返回内容不是 MP3。'
}
async function check(){
 if(process.argv.includes('--network')){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8000)})
 console.log('未携带密钥的连通性检查',r.status)
 return
 }
 if(!process.stdin.isTTY)throw Error('terminal')
 const hidden=new Writable({write(chunk,encoding,done){done()}})
 console.log('Töte · Azure Speech 检查（eastasia）')
 console.log('请粘贴 Azure Speech 密钥并按回车。输入不会回显，只发往微软，不保存。')
 const rl=createInterface({input:process.stdin,output:hidden,terminal:true,historySize:0})
 let key
 try{key=(await rl.question('')).trim()}finally{rl.close()}
 if(!/^[-_a-zA-Z0-9.+=/]{16,256}$/.test(key)){console.log('结果  KEY-FORMAT · 请重新复制完整的 KEY 1 或 KEY 2。');return}
 console.log('正在检查密钥与发音人…')
 const r=await fetch(url,{headers:{'Ocp-Apim-Subscription-Key':key},redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('azure-'+r.status)
 const voices=await r.json()
 const found=['kk-KZ-AigulNeural','kk-KZ-DauletNeural'].filter(name=>voices.some(v=>v.ShortName===name))
 console.log('语音列表  HTTP 200 · '+(found.join(' / ')||'未找到两位哈萨克语发音人'))
 if(!found.length)return
 const input=createInterface({input:process.stdin,output:process.stdout})
 let answer
 try{answer=await input.question('用 1 个字符验证合成会消耗 Azure 额度。输入 Y 并回车继续，直接回车跳过。 ')}finally{input.close()}
 if(answer.trim().toUpperCase()!=='Y')return
 const bytes=await azure({key,region,voice:found[0]},'а')
 console.log('结果  OK · '+found[0]+' 单字合成成功，收到 '+bytes.length+' 字节 MP3。')
}
check().catch(e=>{
 const code=/^azure-[45]\d\d$/.test(e.message)||Object.hasOwn(hints,e.message)?e.message:e.name==='TimeoutError'?'timeout':'network'
 console.log('结果  '+code+' · '+(hints[code]||'请反馈此错误码。'))
 process.exitCode=1
})
