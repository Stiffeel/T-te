const canConnect=window.isSecureContext&&location.protocol!=='file:'
const staticPage=location.hostname.endsWith('.github.io')
const serviceBase=()=>prefs.api||(staticPage?'':location.origin)
function endpoint(value){
 if(!value)throw Error('请填写独立后端网址。GitHub Pages 本身不提供账户服务。')
 const url=new URL(value)
 if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||
 (url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname))))throw Error('请填写 HTTPS 服务根地址，不含路径。')
 return url.origin
}
const sessionKey=()=>get('session',null)||sessionStorage.getItem('token')
function apiRequest(path,options={},base=serviceBase()){
 if(!canConnect||!base)return Promise.reject(Error('未配置 HTTPS 服务'))
 return fetch(endpoint(base)+path,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),...options})
}
function accountPanel(){
 return '<section id="accountPanel"><h3>账户与同步</h3><small id="sync" role="status"></small><div id="accountForm"></div></section>'
}
function showAccount(){
 const form=$('accountForm')
 if(!form)return
 $('sync').textContent=statusText
 if(!canConnect){form.textContent='请通过 HTTPS 或电脑上的 Start-Tote.cmd 打开。';return}
 if(sessionKey()&&prefs.account&&serviceBase()){
 form.innerHTML='<small id="serviceName"></small><div class="tools">'+btn('立即同步','sync()')+btn('退出登录','logout()')+'</div>'
 $('serviceName').textContent=serviceBase()
 return
 }
 form.innerHTML='<label>服务地址<input type="url" id="serviceUrl" placeholder="https://…" autocapitalize="off" spellcheck="false"></label>'+
 '<small>'+(staticPage?'这里填写你部署的 Töte 后端地址，不能填 GitHub Pages 网址。':'本机服务可直接使用当前地址。')+' 仅连接自己信任的服务。</small>'+
 '<label>账户令牌<input type="password" id="loginKey" autocomplete="off" placeholder="个人令牌"></label>'+
 '<small>使用服务端 TOTE_TOKENS 中的个人令牌。本机默认令牌在 account.local 中，与 Azure 密钥不同。</small>'+
 '<label>在本设备保持登录 30 天<input type="checkbox" id="remember" checked></label>'+btn('连接账户','loginAccount()','primary')
 $('serviceUrl').value=serviceBase()
}
async function loginAccount(){
 const token=$('loginKey').value.trim(),remember=$('remember').checked,form=$('accountForm')
 form.inert=true
 try{
 const base=endpoint($('serviceUrl').value.trim())
 if(token.length<32||/[^\x21-\x7e]/.test(token))throw Error('请输入至少 32 位的个人令牌，检查是否复制了多余字符。')
 $('sync').textContent='正在检查服务…'
 const check=await apiRequest('/health',{},base)
 if(!check.ok||!check.headers.get('content-type')?.includes('json')||(await check.json()).service!=='tote')throw Error('此网址没有 Töte 后端，请检查服务地址。')
 if(base!==location.origin&&base!==prefs.api&&!confirm('确认连接到 '+base+' ？账户令牌和之后填写的 Azure 密钥将发送到该服务。'))return
 const r=await apiRequest('/session',{method:'POST',headers:{Authorization:'Bearer '+token}},base)
 if(!r.ok)throw Error(r.status===401?'令牌与此服务器不匹配。':'登录失败，请检查后端版本。')
 const data=await r.json()
 if(!/^[a-f0-9]{64}$/.test(data.session)||!data.account)throw Error('服务返回了无效会话。')
 if(prefs.account&&prefs.account!==data.account)throw Error('当前进度属于另一账户。请使用独立浏览器配置以免混合进度。')
 if(!prefs.account&&recent.length&&!confirm('把本机的学习记录合并到该账户？'))return
 if(!prefs.account)put('version',data.version)
 if(base!==prefs.api){
 put('cursor',0)
 await transact(store=>{
 const r=store.openCursor()
 r.onsuccess=()=>{
 const row=r.result
 if(row){row.update({...row.value,pending:1});row.continue()}
 }
 })
 }
 setPref('api',base);setPref('account',data.account)
 sessionStorage.removeItem('token')
 if(remember)put('session',data.session)
 else sessionStorage.setItem('token',data.session)
 statusText='已登录';showAccount();showConfig()
 await Promise.all([sync(),loadAudio()])
 }catch(e){if($('sync'))$('sync').textContent=e instanceof TypeError?'无法访问服务。请确认 HTTPS 地址、后端已部署且允许本站来源。':e.message}
 finally{form.inert=false}
}
function endSession(){
 put('session',null);sessionStorage.removeItem('token')
 forgetLibrary()
 configEpoch++;speech={configured:false};clearClips();loadAudio()
 statusText='请重新登录'
 showAccount();showConfig();$('voiceTest')?.remove()
}
async function logout(){
 if(busy)return alert('同步中，请稍后退出。')
 try{await apiRequest('/session',{method:'DELETE',headers:auth()})}catch{}
 endSession()
}
let resetting=false
async function clearProgress(version){
 await transact((store,history)=>{store.clear();history.clear()},true)
 for(const k of Object.keys(localStorage))if(k.startsWith('tote.retry.'))localStorage.removeItem(k)
 put('round',null);put('cursor',0);put('version',version)
 replay([])
 if(s||root.classList.contains('dashboard')){stop();s=null;home()}
}
function resetDialog(){
 const dialog=document.createElement('dialog')
 dialog.innerHTML='<h2>重置学习进度</h2><p>将永久清除'+(prefs.account?'此账户所有设备（包括未同步部分）':'此浏览器')+'的答题记录、复习进度和暂停的练习。保留词表、语音配置、OpenAI 配置与偏好。</p><label>输入“重置”确认<input autocomplete="off" placeholder="重置"></label><div class="tools"><button>取消</button><button class="bad" disabled>永久重置</button></div><small role="alert"></small>'
 document.body.append(dialog)
 const [cancel,submit]=dialog.querySelectorAll('button'),input=dialog.querySelector('input')
 dialog.onclose=()=>dialog.remove()
 dialog.oncancel=e=>{if(resetting)e.preventDefault()}
 cancel.onclick=()=>dialog.close()
 input.oninput=()=>submit.disabled=input.value!=='重置'
 submit.onclick=async()=>{
 if(input.value!=='重置'||resetting)return
 const notice=dialog.querySelector('small')
 if(busy){notice.textContent='正在同步，请稍后再试。';return}
 resetting=true;submit.disabled=cancel.disabled=input.disabled=true
 try{
 let version=get('version',0)
 if(prefs.account){
 if(!sessionKey())throw Error('请先登录该账户。')
 const r=await apiRequest('/reset',{method:'POST',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify({confirm:'重置学习进度',version})})
 if(!r.ok)throw Error('服务端未确认重置，请先登录并同步。')
 version=(await r.json()).version
 }
 await clearProgress(version)
 dialog.close();home()
 }catch(e){notice.textContent=e.message;submit.disabled=cancel.disabled=input.disabled=false}
 finally{resetting=false}
 }
 dialog.showModal()
}
