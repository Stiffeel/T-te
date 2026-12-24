const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')
function get(k,d){try{return JSON.parse(localStorage.getItem('tote.'+k))??d}catch{return d}}
function put(k,v){localStorage.setItem('tote.'+k,JSON.stringify(v))}
const prefs=get('prefs',{count:30,auto:true,layout:0,live:true,pen:navigator.maxTouchPoints>1&&screen.width>=744,width:3,smooth:25})
const device=get('device',uid())
let db,statusText='仅本机',busy=false
function transact(fn){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('events','readwrite'),req=fn(tx.objectStore('events'))
 tx.oncomplete=()=>resolve(req?.result)
 tx.onabort=()=>reject(tx.error)
 })
}
async function initialize(){
 put('device',device)
 db=await new Promise((resolve,reject)=>{
 const r=indexedDB.open('Tote1',2)
 r.onupgradeneeded=()=>{
 const store=r.result.objectStoreNames.contains('events')?r.transaction.objectStore('events'):r.result.createObjectStore('events',{keyPath:'id'})
 store.createIndex('round','round')
 store.createIndex('pending','pending')
 const req=store.openCursor()
 req.onsuccess=()=>{const c=req.result;if(c){if(!c.value.synced)c.update({...c.value,pending:1});c.continue()}}
 }
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
 replay(await transact(s=>s.getAll()))
}
async function sync(){
 if(!db||busy||!prefs.account||location.protocol==='file:')return
 busy=true
 try{
 statusText='正在同步'
 const token=sessionStorage.getItem('token')
 if(!token)throw Error('请在设置重新登录')
 let more=true,changed=false
 while(more){
 const pending=await transact(s=>s.index('pending').getAll(1,50))
 const r=await fetch('/sync',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({events:pending,cursor:get('cursor',0)}),signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('同步失败，请检查账户')
 const data=await r.json()
 if(data.account!==prefs.account)throw Error('账户不匹配')
 changed ||= data.events.some(e=>!pending.some(p=>p.id===e.id))
 await transact(s=>{for(const e of [...pending,...data.events])s.put({...e,pending:0,synced:true})})
 put('cursor',data.cursor)
 more=data.more||pending.length===50
 }
 if(changed)replay(await transact(s=>s.getAll()))
 statusText=await transact(s=>s.index('pending').count(1))?'有待同步记录':'已同步'
 }catch(e){statusText=e.message||'待同步'}
 finally{busy=false;const el=document.getElementById('sync');if(el)el.textContent=statusText}
}
addEventListener('online',sync)
setInterval(()=>{if(!document.hidden)sync()},60000)
