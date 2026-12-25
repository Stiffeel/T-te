function speechNotice(code){
 return ({
 'azure-400':'Azure 400 · 合成参数或发音人不受支持，请换另一位发音人。',
 'azure-401':'Azure 401 · 请核对同一语音资源的 KEY 1 或 KEY 2 与区域短名。',
 'azure-403':'Azure 403 · 访问被拒绝，请检查资源的网络限制和密钥认证设置。',
 'azure-404':'Azure 404 · 未找到对应服务，请核对区域。',
 'azure-415':'Azure 415 · 合成请求格式不受支持。',
 'azure-429':'Azure 429 · 语音服务限流或额度不足，稍后再试或换发音人。',
 timeout:'服务端连接 Azure 超时，请稍后重试。',
 network:'服务端无法连接 Azure，请核对区域与网络。',
 empty:'Azure 返回了空音频。',
 'not-audio':'Azure 返回的内容不是可识别的 MP3。',
 'quota-store':'无法读取服务端字符额度，请检查数据库。',
 encryption:'合成成功，密钥加密失败，请检查后端版本。',
 storage:'合成成功，配置写入失败，请检查数据库。',
 limit:'已达到 Töte 今日字符上限。'
 })[code]||(/^azure-[45]\d\d$/.test(code)?'Azure 返回 '+code.slice(6)+'，请稍后重试。':'')
}
prefs.autoplay??=true
const available=new Set(),clips=new Map(),speaker=new Audio()
let unblock=null
let speech={configured:false},loading=null,audioEpoch=0,configEpoch=0

const auth=()=>({Authorization:'Bearer '+sessionKey()})
function clearClips(){
 silence()
 for(const url of clips.values())URL.revokeObjectURL(url)
 clips.clear();available.clear()
}
function silence(){
 unblock?.(false);unblock=null;audioEpoch++;speaker.onended=null;speaker.pause();speaker.removeAttribute('src');speaker.load()
}
function voicePanel(){
 return '<section id="speechPanel"><h3>Azure 语音</h3>'+toggle('autoplay','练习中非静音题自动发音')+toggle('answerAudio','显示答案时自动朗读单词')+
 '<small id="voiceInfo" role="status"></small><div id="voiceForm"></div></section>'
}
function showConfig(message=''){
 if(!$('voiceInfo'))return
 const ok=canConnect&&serviceBase()&&sessionKey()
 $('voiceInfo').textContent=message||(!canConnect?'请使用本机服务或 HTTPS 地址。':!ok?(guestClips.size?'访客使用内置发音，进度仅保存在本机。登录后可配置自己的语音。':'内置发音尚未就绪，请联网刷新。'):speech.configured?'已绑定 · '+speech.region+' · '+speech.voice+' · 每天最多 '+speech.limit+' 字符':'尚未配置语音')
 $('voiceForm').innerHTML=ok?'<details '+(!speech.configured?'open':'')+'><summary>'+(speech.configured?'更换配置':'配置 Azure Speech')+'</summary>'+
 '<label>区域<input maxlength="40" id="region" placeholder="如 eastasia" autocapitalize="off" spellcheck="false"></label>'+
 '<label>API Key<input type="password" id="azureKey" placeholder="仅用于服务端合成" autocomplete="off" maxlength="256"></label>'+
 select('voice','发音人',[['kk-KZ-AigulNeural','Aigul'],['kk-KZ-DauletNeural','Daulet']],speech.voice)+
 '<label>每日字符上限<input id="ceiling" type="number" min="1" max="100000"></label>'+
 '<small>保存时会合成一个字母验证配置。新发音会消耗 Azure 额度，重播使用缓存。每日按 UTC 重置。</small>'+
 btn('验证并保存到我的账户','changeVoice(false)','primary')+'</details>'+(speech.configured?btn('移除账户语音配置','changeVoice(true)','flat'):''):''
 if(ok){$('region').value=speech.region||'';$('ceiling').value=speech.limit||1500}
}
async function changeVoice(remove){
 if(remove&&!confirm('移除该账户在所有设备上的密钥和服务器语音缓存？'))return
 let body
 if(!remove){
 const key=$('azureKey').value.trim(),region=$('region').value.trim().toLowerCase().replace(/\s+/g,''),limit=+$('ceiling').value
 if(!key||!region||!Number.isInteger(limit)||limit<1||limit>100000)return alert('请填写密钥、区域和 1 至 100000 的每日上限。')
 body=JSON.stringify({key,region,limit,voice:$('voice').value})
 $('azureKey').value=''
 }
 $('voiceForm').inert=true;$('voiceInfo').textContent=remove?'移除中…':'正在通过 Azure 验证…'
 const epoch=++configEpoch
 try{
 const r=await apiRequest('/speech',{method:remove?'DELETE':'PUT',headers:{...auth(),'Content-Type':'application/json'},body,signal:AbortSignal.timeout(16000)})
 if(!r.ok){
 const {reason,code}=await r.json()
 if(speechNotice(code))throw Error(speechNotice(code))
 throw Error(({credentials:'Azure 拒绝此密钥或区域，请核对同一 Speech 资源的两个值。',format:'请检查密钥格式、区域短名和每日上限。',limit:'已达到今日字符上限。',provider:'服务端未能合成语音，请检查区域、网络与语音资源状态。'})[reason]||'请重新登录后再试。')
 }
 const result=await r.json()
 if(epoch!==configEpoch)return
 clearClips();speech=result;showConfig();if($('voiceForm'))$('voiceForm').inert=false
 $('voiceTest')?.remove()
 if(!remove&&$('voiceInfo')){
 $('voiceInfo').insertAdjacentHTML('afterend','<div id="voiceTest"></div>')
 pronounce(letters[0],$('voiceTest'),true)
 }
 }catch(e){if($('voiceInfo')){$('voiceInfo').textContent=e.message;$('voiceForm').inert=false}}
}
// Only the public built-in bank is packaged. Never fetch private audio as a guest.
const guestClips=new Map()
let guestRequest=null
function loadGuestAudio(){
 if(guestRequest)return guestRequest
 guestRequest=(async()=>{
 try{
 const r=await fetch('guest-voice.json',{credentials:'omit',signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error('voice pack')
 const pack=await r.json()
 for(const item of records.values()){
 const clip=pack[item.id]
 if(item.id.startsWith('private-')||!clip||clip[0]!==(item.cue||item.cy))continue
 guestClips.set(item.id,'data:audio/mpeg;base64,'+clip[1])
 }
 }catch{guestRequest=null}
 if(!sessionKey()&&$('voiceInfo'))showConfig()
 })()
 return guestRequest
}
const guestClip=item=>guestClips.has(item.id)&&!sessionKey()&&guestClips.get(item.id)
const canHear=item=>!!guestClip(item)||(navigator.onLine===false?clips.has(item.id):speech.configured||available.has(item.id))
function loadAudio(){
 if(!sessionKey())return loading=loadGuestAudio()
 if(!canConnect)return Promise.resolve()
 const epoch=++configEpoch
 loading=(async()=>{
 try{
 const opt={headers:auth(),signal:AbortSignal.timeout(6000)}
 const r=await apiRequest('/speech',opt)
 if(!r.ok)throw Error()
 const result=await r.json()
 if(epoch!==configEpoch)return
 if(result.revision!==speech.revision)clearClips()
 speech=result
 const a=await apiRequest('/available',opt)
 if(a.ok){
 const ids=await a.json()
 if(epoch!==configEpoch)return
 available.clear()
 for(const id of ids)available.add(id)
 }
 if(!$('azureKey')?.value&&!$('voiceForm')?.inert)showConfig()
 }catch{if($('voiceInfo'))$('voiceInfo').textContent='无法读取账户语音，请检查网络及登录状态。'}
 })()
 return loading
}
async function pronounce(item,host,force=false,required=false,output=speaker,onEnd=null){
 if(!host||!host.isConnected)return false
 if(loading&&!speech.configured)await loading
 if(!host.isConnected)return false
 const epoch=audioEpoch
 const letter=item.type==='letter'
 if(!force&&!prefs.autoplay&&!available.has(item.id)&&speech.configured){
 const request=document.createElement('button')
 request.textContent=letter?'播放字母':'播放发音'
 request.onclick=()=>pronounce(item,host,true)
 host.replaceChildren(request)
 return true
 }
 const packaged=guestClip(item)
 if(!packaged&&!speech.configured&&!available.has(item.id)){
 host.textContent=!sessionKey()?'内置发音未加载，请联网刷新。':'语音未连接 · 可在设置中配置 Azure'
 return false
 }
 const button=document.createElement('button')
 const playLabel=letter?'重听字母':'重听发音'
 const text=document.createElement('small')
 if(letter)button.className='letterReplay'
 host.replaceChildren(button,text)
 button.textContent='载入发音…';button.disabled=true
 let url=packaged||clips.get(item.id)
 try{
 if(!url){
 const r=await apiRequest('/audio/'+encodeURIComponent(item.id),{headers:auth(),signal:AbortSignal.timeout(15000)})
 if(!r.ok){
 const {code}=await r.json()
 button.remove();text.textContent=speechNotice(code)||'发音暂不可用'
 return false
 }
 const blob=await r.blob()
 if(epoch!==audioEpoch||!host.isConnected)return false
 url=URL.createObjectURL(blob)
 if(clips.size>=12){const k=clips.keys().next().value;URL.revokeObjectURL(clips.get(k));clips.delete(k)}
 clips.set(item.id,url);available.add(item.id)
 }
 output.onended=onEnd
 output.src=url
 button.disabled=false
 button.textContent=letter?'播放字母':'播放发音'
 let waiting
 if(required)waiting=new Promise(resolve=>{unblock=resolve})
 function complete(ok){if(epoch===audioEpoch&&required){unblock?.(ok);unblock=null}}
 async function play(){
 if(epoch!==audioEpoch||!host.isConnected)return
 try{
 if(onEnd)clearTimeout(timeout)
 output.currentTime=0;await output.play()
 button.textContent=playLabel;complete(true)
 }catch(e){
 if(epoch!==audioEpoch)return
 if(e.name==='NotAllowedError')button.textContent='轻触播放'
 else {text.textContent='无法播放，请重试';complete(false)}
 }
 }
 button.onclick=play
 if((force||prefs.autoplay)&&!document.hidden&&(!reviewDialog||output!==speaker))await play()
 if(required){if(output.paused)text.textContent='请点播放后作答。';return waiting}
 return true
 }catch(e){
 if(host.isConnected){button.remove();text.textContent=e.message==='已达今日语音上限'?e.message:'发音暂不可用'}
 return false
 }
}
const effectAudio=new Audio()
function effectPanel(){
 return '<h3>答对提示音</h3><small>选择本机短音效，最长 2 秒、最大 256 KB。仅保存在本设备。</small>'+
 '<label>选择音效<input type="file" id="effectFile" accept="audio/*"></label>'+
 toggle('effect','答对时播放')+btn('试听','playEffect(true)')+'<small id="effectInfo" role="status"></small>'
}
function bindEffect(){
 const info=$('effectInfo'),field=$('effectFile'),toggleBox=field.closest('.settingsPane').querySelector('input[type=checkbox]')
 const saved=get('correctClip')
 toggleBox.disabled=!saved
 info.textContent=saved?.name||'尚未选择音效'
 field.onchange=()=>{
 const file=field.files[0]
 if(!file)return
 if(!file.type.startsWith('audio/')||file.size>262144){info.textContent='请选择 256 KB 以内的音频。';return}
 const reader=new FileReader()
 reader.onerror=()=>{info.textContent='读取失败，请重试。'}
 reader.onload=()=>{
 const probe=new Audio()
 probe.onerror=()=>{info.textContent='无法播放此文件，请尝试 MP3 或 WAV。'}
 probe.onloadedmetadata=()=>{
 if(!(probe.duration>0&&probe.duration<=2)){info.textContent='请选择不超过 2 秒的音效。';return}
 try{
 put('correctClip',{name:file.name,src:reader.result})
 toggleBox.disabled=false;toggleBox.checked=true;setPref('effect',true)
 info.textContent=file.name
 }catch{info.textContent='本机存储空间不足。'}
 }
 probe.src=reader.result;probe.load()
 }
 reader.readAsDataURL(file)
 }
}
async function playEffect(preview=false){
 const clip=get('correctClip')
 if(!clip)return
 if(effectAudio.src!==clip.src)effectAudio.src=clip.src
 effectAudio.currentTime=0
 try{await effectAudio.play()}catch{if(preview&&$('effectInfo'))$('effectInfo').textContent='无法播放该音效。'}
}
