const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')
function get(k,d){try{return JSON.parse(localStorage.getItem('tote.'+k))??d}catch{return d}}
function put(k,v){localStorage.setItem('tote.'+k,JSON.stringify(v))}
const prefs=get('prefs',{count:30,auto:true,layout:0,live:true,pen:navigator.maxTouchPoints>1&&screen.width>=744,width:3,smooth:25})
const device=get('device',uid())
let db,statusText='仅本机',busy=false
function transact(fn,withReview=false){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction(withReview?['events','reviews']:['events'],'readwrite'),req=fn(tx.objectStore('events'),withReview?tx.objectStore('reviews'):null)
 tx.oncomplete=()=>resolve(req?.result)
 tx.onabort=()=>reject(tx.error)
 })
}
async function initialize(){
 put('device',device)
 db=await new Promise((resolve,reject)=>{
 const r=indexedDB.open('Tote1',4)
 r.onblocked=()=>{document.getElementById('app').textContent='请关闭其他 Töte 标签页，以完成本机记录升级。'}
 r.onupgradeneeded=e=>{
 r.result.createObjectStore('library')
 if(e.oldVersion<3)r.result.createObjectStore('reviews')
 if(e.oldVersion>=2)return
 const store=r.result.objectStoreNames.contains('events')?r.transaction.objectStore('events'):r.result.createObjectStore('events',{keyPath:'id'})
 store.createIndex('round','round')
 store.createIndex('pending','pending')
 const req=store.openCursor()
 req.onsuccess=()=>{const c=req.result;if(c){if(!c.value.synced)c.update({...c.value,pending:1});c.continue()}}
 }
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
 db.onversionchange=()=>db.close()
 await restoreLibrary()
 replay(await transact(s=>s.getAll()))
}
// First presentation counts towards coverage even if skipped. It never schedules a review.
async function recordExposure(item,mode){
 if(item.type==='letter'||encountered.has(item.id))return
 const event={id:uid(),device,seq:get('seq',0)+1,time:Date.now(),item:item.id,version:1,mode,skill:'exposure',round:uid(),reason:'shown',repeat:true,hint:true,layout:prefs.layout,ok:false,hard:false,wrong:null,ms:0,pending:1}
 put('seq',event.seq)
 encountered.add(item.id)
 try{await transact(store=>store.add(event))}
 catch{if(!seen.has(item.id))encountered.delete(item.id)}
}
async function sync(){
 if(!db||busy||resetting||!prefs.account||!canConnect)return
 busy=true
 try{
 statusText='正在同步'
 const token=sessionKey()
 if(!token)throw Error('请在设置重新登录')
 let more=true,changed=false
 while(more){
 const pending=await transact(s=>s.index('pending').getAll(1,50))
 const r=await apiRequest('/sync',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({version:get('version',0),events:pending,cursor:get('cursor',0)}),signal:AbortSignal.timeout(12000)})
 if(r.status===401){endSession();return}
 if(r.status===409){
 const reset=await r.json()
 if(reset.account!==prefs.account||!Number.isSafeInteger(reset.version)||reset.version<=get('version',0))throw Error('服务端进度版本异常，已保留本机数据。')
 await clearProgress(reset.version);changed=true;continue
 }
 if(!r.ok)throw Error('同步失败，请检查账户')
 const data=await r.json()
 if(data.account!==prefs.account||token!==sessionKey())throw Error('账户不匹配')
 if(data.libraryVersion>library.rev)await refreshLibrary()
 changed ||= data.events.some(e=>!pending.some(p=>p.id===e.id))
 await transact(s=>{for(const e of [...pending,...data.events])s.put({...e,pending:0,synced:true})})
 put('cursor',data.cursor)
 more=data.more||pending.length===50
 }
 if(changed)replay(await transact(s=>s.getAll()))
 statusText=await transact(s=>s.index('pending').count(1))?'有待同步记录':'已同步'
 }catch(e){statusText=e.message||'待同步'}
 finally{busy=false;if(document.getElementById('coverage'))document.getElementById('coverage').innerHTML=coverage();const el=document.getElementById('sync');if(el)el.textContent=statusText}
}
addEventListener('online',sync)
setInterval(()=>{if(!document.hidden)sync()},60000)
