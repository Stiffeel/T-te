prefs.autoplay??=true
const available=new Set(),clips=new Map(),speaker=new Audio()
let speech={configured:false},loading=null,audioEpoch=0,configEpoch=0
const canConnect=location.protocol!=='file:'&&window.isSecureContext
const auth=()=>({Authorization:'Bearer '+sessionStorage.getItem('token')})
function clearClips(){
 silence()
 for(const url of clips.values())URL.revokeObjectURL(url)
 clips.clear();available.clear()
}
function silence(){
 audioEpoch++;speaker.pause();speaker.removeAttribute('src');speaker.load()
}
function voicePanel(){
 return '<section id="speechPanel"><h3>Azure 语音</h3>'+toggle('autoplay','每题自动发音')+
 '<small id="voiceInfo" role="status"></small><div id="voiceForm"></div></section>'
}
function showConfig(message=''){
 if(!$('voiceInfo'))return
 const ok=canConnect&&sessionStorage.getItem('token')
 $('voiceInfo').textContent=message||(!canConnect?'请使用本机服务或 HTTPS 地址。':!ok?'连接账户后，在这里设置所有设备共用的语音。':speech.configured?'已绑定 · '+speech.region+' · '+speech.voice+' · 每天最多 '+speech.limit+' 字符':'尚未配置语音')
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
 const key=$('azureKey').value.trim(),region=$('region').value.trim().toLowerCase(),limit=+$('ceiling').value
 if(!key||!region||!Number.isInteger(limit)||limit<1||limit>100000)return alert('请填写密钥、区域和 1 至 100000 的每日上限。')
 body=JSON.stringify({key,region,limit,voice:$('voice').value})
 $('azureKey').value=''
 }
 $('voiceForm').inert=true;$('voiceInfo').textContent=remove?'移除中…':'正在通过 Azure 验证…'
 const epoch=++configEpoch
 try{
 const r=await fetch('/speech',{method:remove?'DELETE':'PUT',headers:{...auth(),'Content-Type':'application/json'},body,signal:AbortSignal.timeout(16000)})
 if(!r.ok)throw Error(r.status===429?'已达今日上限':'操作失败，请检查账户、区域、Key 和服务器网络。原配置未更改。')
 const result=await r.json()
 if(epoch!==configEpoch)return
 clearClips();speech=result;showConfig()
 $('voiceTest')?.remove()
 if(!remove&&$('voiceInfo')){
 $('voiceInfo').insertAdjacentHTML('afterend','<div id="voiceTest"></div>')
 pronounce(letters[0],$('voiceTest'),true)
 }
 }catch(e){if($('voiceInfo')){$('voiceInfo').textContent=e.message;$('voiceForm').inert=false}}
}
function loadAudio(){
 if(!canConnect||!sessionStorage.getItem('token'))return Promise.resolve()
 const epoch=++configEpoch
 loading=(async()=>{
 try{
 const opt={headers:auth(),signal:AbortSignal.timeout(6000)}
 const r=await fetch('/speech',opt)
 if(!r.ok)throw Error()
 const result=await r.json()
 if(epoch!==configEpoch)return
 if(result.revision!==speech.revision)clearClips()
 speech=result
 const a=await fetch('/available',opt)
 if(a.ok){
 const ids=await a.json()
 if(epoch!==configEpoch)return
 available.clear()
 for(const id of ids)available.add(id)
 }
 if(!$('azureKey'))showConfig()
 }catch{if($('voiceInfo'))$('voiceInfo').textContent='无法读取账户语音，请检查网络及登录状态。'}
 })()
 return loading
}
async function pronounce(item,host,force=false){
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
 if(!speech.configured&&!available.has(item.id)){
 host.textContent='语音未连接 · 可在设置中配置 Azure'
 return false
 }
 const button=document.createElement('button')
 const playLabel=letter?'重听字母':'重听发音'
 const text=document.createElement('small')
 host.replaceChildren(button,text)
 button.textContent='载入发音…';button.disabled=true
 let url=clips.get(item.id)
 try{
 if(!url){
 const r=await fetch('/audio/'+encodeURIComponent(item.id),{headers:auth(),signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error(r.status===429?'已达今日语音上限':'发音暂不可用')
 const blob=await r.blob()
 if(epoch!==audioEpoch||!host.isConnected)return false
 url=URL.createObjectURL(blob)
 if(clips.size>=12){const k=clips.keys().next().value;URL.revokeObjectURL(clips.get(k));clips.delete(k)}
 clips.set(item.id,url);available.add(item.id)
 }
 speaker.src=url
 button.disabled=false
 button.textContent=letter?'播放字母':'播放发音'
 if(letter)text.textContent='单字合成 · 音值待核验'
 async function play(){
 if(epoch!==audioEpoch||!host.isConnected)return
 try{
 speaker.currentTime=0;await speaker.play()
 button.textContent=playLabel
 }catch(e){
 if(epoch!==audioEpoch)return
 if(e.name==='NotAllowedError')button.textContent='轻触播放'
 else if(e.name!=='AbortError')text.textContent='无法播放，请重试'
 }
 }
 button.onclick=play
 if((force||prefs.autoplay)&&!document.hidden)await play()
 return true
 }catch(e){
 if(host.isConnected){button.remove();text.textContent=e.message==='已达今日语音上限'?e.message:'发音暂不可用'}
 return false
 }
}
