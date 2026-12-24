import {readFileSync,mkdirSync,existsSync,writeFileSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
const {AZURE_SPEECH_KEY:key,AZURE_SPEECH_REGION:region,VOICE:voice='kk-KZ-AigulNeural',MAX_CHARACTERS}=process.env
export const audioPath=x=>'audio/'+createHash('sha256').update(JSON.stringify([x.cy.normalize('NFC'),'kk-KZ',voice,'0%',1])).digest('hex')+'.mp3'
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const limit=Number(MAX_CHARACTERS)
 if(!Number.isSafeInteger(limit)||limit<=0||!key||!/^[a-z0-9]+$/.test(region||'')||!['kk-KZ-AigulNeural','kk-KZ-DauletNeural'].includes(voice))throw Error('检查 .env 配额、音色和凭据')
 const records=runInNewContext(readFileSync('bank.js','utf8')+';records')
 const queue=new Set(readFileSync('approved.local','utf8').trim().split(/\r?\n/))
 mkdirSync('audio',{recursive:true})
 let used=0
 for(const id of queue){
 const x=records.get(id)
 if(!x||x.type==='letter'||/[&<>]/.test(x.cy))throw Error('无效或未经支持的条目 '+id)
 const dest=audioPath(x)
 if(existsSync(dest))continue
 for(let retry=0;retry<3;retry++){
 if(used+x.cy.length>limit)throw Error('达到本次字符上限')
 used+=x.cy.length
 try{
 const r=await fetch('https://'+region+'.tts.speech.microsoft.com/cognitiveservices/v1',{method:'POST',signal:AbortSignal.timeout(20000),headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'Tote'},body:'<speak version="1.0" xml:lang="kk-KZ"><voice name="'+voice+'">'+x.cy+'</voice></speak>'})
 if(!r.ok)throw Error('Azure '+r.status)
 const data=Buffer.from(await r.arrayBuffer())
 if(!data.length)throw Error('空响应')
 writeFileSync(dest+'.part',data);renameSync(dest+'.part',dest);break
 }catch(e){if(retry===2)throw e;await delay(1000*2**retry)}
 }
 }
}
