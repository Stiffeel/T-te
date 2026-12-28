const mark='ٴ'
function parse(s){
 return Array.from(s.normalize('NFC').replace(/[ٵٶٷ]/gu,c=>mark+'اوۇ'['ٵٶٷ'.indexOf(c)]))
}
const cells=s=>parse(s).filter(c=>c!==mark)
function forms(c){
 if(c.startsWith(mark)&&c.length>1)return forms(c.slice(1)).map(form=>mark+form)
 if(c.length>1)return [c,'ـ'+c]
 return 'ادرزوۇۆۋە'.includes(c)?[c,'ـ'+c]:[c,'ـ'+c,c+'ـ','ـ'+c+'ـ']
}
function align(expected,actual){
 const a=parse(expected),b=parse(actual),d=Array.from({length:a.length+1},()=>[])
 for(let i=0;i<=a.length;i++)for(let j=0;j<=b.length;j++)
 d[i][j]=!i?j:!j?i:Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!==b[j-1]))
 let i=a.length,j=b.length,out=[]
 while(i||j){
 if(i&&j&&d[i][j]===d[i-1][j-1]+(a[i-1]!==b[j-1]))out.unshift([a[--i],b[--j]])
 else if(i&&d[i][j]===d[i-1][j]+1)out.unshift([a[--i],''])
 else out.unshift(['',b[--j]])
 }
 return out
}
function shuffle(a){
 a=a.slice()
 for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
const isMeaning=m=>m==='fromZh'||m==='toZh'
const separateSkill=m=>isMeaning(m)||m==='toCy'||m==='listen'
const skill=m=>separateSkill(m)?m:({copy:'copy',flash:'recall',dictate:'recall',spell:'recall',ink:'trace',blind:'handwriting',inkListen:'inkListen',read:'reading'}[m]||'recognition')
const median=a=>{a.sort((x,y)=>x-y);return a.length?(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2:null}
const cards=new Map(),encountered=new Set(),seen=new Set(),recent=[],errors=new Map()
const fsrsEngine=globalThis.ToteFSRS?.fsrs({request_retention:0.9,enable_fuzz:false})
// Rebuild the three independent dimensions from synced evidence, including older records.
const mastery=new Map(),dayMs=86400000,intervals=[3,7,14,30,60,120]
const dimensions=['meaning','sound','hearing']
const dimension=m=>isMeaning(m)?'meaning':m==='read'||m==='reading'||m==='toCy'?'sound':m==='listen'?'hearing':null
function levelOf(state){
 return dimensions.filter(k=>state?.[k]?.due).length
}
function trackMastery(e){
 const key=dimension(e.mode)
 if(!key)return
 let state=mastery.get(e.item)
 if(!state){state={};mastery.set(e.item,state)}
 const d=state[key]??={samples:[],due:0,step:0}
 const sample={day:Math.floor(e.time/dayMs),mode:e.mode,ms:e.ms,ok:e.ok&&!e.hard}
 const a=d.samples,n=key==='sound'?5:6
 // At most two observations per UTC day, even across synced devices.
 const today=a.filter(v=>v.day===sample.day)
 if(today.length>=2)a.splice(a.indexOf(today.find(v=>v.mode===sample.mode)||today[0]),1)
 a.push(sample)
 if(a.length>n)a.shift()
 if(!e.ok){
 d.due=0;d.step=0
 return
 }
 if(d.due){
 if(e.time>=d.due){
 if(!e.hard&&(e.mode!=='toCy'||e.ms<=3000))d.step=Math.min(d.step+1,intervals.length-1)
 d.due=e.time+intervals[d.step]*dayMs
 }
 return
 }
 if(a.length<n||!sample.ok||new Set(a.map(v=>v.day)).size<3)return
 if(a.filter(v=>v.ok).length<n-1||!a.slice(-2).every(v=>v.ok))return
 if(key==='meaning'&&['fromZh','toZh'].some(m=>a.filter(v=>v.mode===m&&v.ok).length<2))return
 if(key==='hearing'&&!a.slice(-3).every(v=>v.ok))return
 if(key==='sound'){
 const times=a.filter(v=>v.mode==='toCy'&&v.ok).map(v=>v.ms)
 if(times.length<2||median(times)>3000)return
 }
 d.due=e.time+intervals[0]*dayMs
}
function dimensionDue(id,m){
 const state=mastery.get(id)
 if(!state)return 0
 if((m==='join'||m==='fromCy')&&levelOf(state)===3)return Math.min(...dimensions.map(k=>state[k].due))
 return state[dimension(m)]?.due||0
}
// Eligibility for meaning questions is independent of long-term mastery.
// Count the same evidence on replay and on a live answer.
const foundations=new Map()
let meaningBank=null
function trackFoundation(e){
 if(!e.ok||e.hard||e.reason==='retry')return
 const sound=['listen','dictate','inkListen'].includes(e.mode)
 if(!sound&&!['toCy','fromCy','join','spell','flash','blind'].includes(e.mode))return
 const counts=foundations.get(e.item)||{audio:0,visual:0,ready:false}
 if(counts.ready)return
 counts[sound?'audio':'visual']++
 counts.ready=counts.audio>0&&counts.visual>0&&counts.audio+counts.visual>=3
 foundations.set(e.item,counts)
 if(counts.ready)meaningBank=null
}
function replay(events){
 foundations.clear();meaningBank=null
 mastery.clear()
 cards.clear();encountered.clear();seen.clear();recent.length=0;errors.clear()
 appendEvents(events.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id)))
}
function appendEvents(events){
 for(const e of events){
 if(e.item.startsWith('sentence-'))continue
 encountered.add(e.item)
 if(e.skill==='exposure')continue
 const k=e.item+'/'+(separateSkill(e.mode)?e.mode:e.skill)
 seen.add(e.item)
 if(e.wrong)errors.set(e.item+'/'+e.wrong,(errors.get(e.item+'/'+e.wrong)||0)+1)
 recent.push(e);if(recent.length>500)recent.shift()
 if(['copy','trace'].includes(e.skill)||e.hint||e.repeat)continue
 trackFoundation(e)
 trackMastery(e)
 let c=cards.get(k)||{level:0,due:0}
 if(e.time<c.due){
 if(dimension(e.mode)&&!e.ok){c.weak=true;c.due=e.time+600000}
 continue
 }
 if(fsrsEngine){
 const {Rating,createEmptyCard}=globalThis.ToteFSRS
 const now=new Date(e.time)
 const card=fsrsEngine.next(c.card||createEmptyCard(now),now,!e.ok?Rating.Again:e.hard?Rating.Hard:Rating.Good).card
 cards.set(k,{card,due:card.due.getTime(),weak:!e.ok||e.hard})
 continue
 }
 let level=e.ok?Math.min(6,c.level+(e.hard?0:1)):0
 cards.set(k,{level,weak:!e.ok||e.hard,due:e.time+(e.ok?[1,1,3,7,14,30,60][level]*86400000:600000)})
 }
}
function bucket(x,m,now=Date.now()){
 const due=dimensionDue(x.id,m)
 if(due)return due<=now?'due':'resting'
 const c=cards.get(x.id+'/'+skill(m))
 return !c?'new':c.weak?'weak':c.due<=now?'due':'known'
}
function selectItem(pool,m,s){
 const now=Date.now()
 const retry=s.retry.find(r=>r.at<=s.n&&(!r.mode||r.mode===m)&&pool.some(x=>x.id===r.id)&&r.id!==s.last&&dimensionDue(r.id,m)<=now)
 if(retry){s.retry.splice(s.retry.indexOf(retry),1);return [records.get(retry.id),'retry']}
 const used=new Set(s.used),groups=new Map()
 for(const x of pool){
 if(x.id===s.last&&pool.length>1)continue
 const b=bucket(x,m,now)
 if(!groups.has(b))groups.set(b,{fresh:[],repeat:[]})
 groups.get(b)[used.has(x.id)?'repeat':'fresh'].push(x)
 }
 // Preserve the shuffled mode cycle. Weights only choose the word within this mode.
 const weights={weak:35,known:30,new:20,due:13,resting:2}
 const active=[...groups.keys()].filter(b=>b!=='resting')
 let keys=active.filter(b=>groups.get(b).fresh.length)
 if(!keys.length)keys=active
 if(groups.has('resting')&&(!keys.length||Math.random()<0.02))keys=['resting']
 if(groups.get('due')?.fresh.length>20)keys=['due']
 let roll=Math.random()*keys.reduce((sum,k)=>sum+weights[k],0)
 const b=keys.find(k=>(roll-=weights[k])<0)||keys.at(-1)
 const group=groups.get(b),items=group.fresh.length?group.fresh:group.repeat
 return [items[Math.floor(Math.random()*items.length)],b]
}
function choiceSet(x,mode,position=-1){
 const letter=['letter','hearLetter'].includes(mode)
 const pool=letter?letters:words
 if(mode==='hearLetter'&&position<0)position=shuffle(forms(x.ar).map((_,i)=>i))[0]
 const legal=mode==='hearLetter'?pool.filter(y=>forms(y.ar)[position]):pool
 const options=mode==='listen'&&!hasChoices(x)?closestOptions(x,pool):isMeaning(mode)?meaningChoices(x,mode):choices(x,legal,mode!=='toCy'&&!letter)
 const labels=options.map(y=>mode==='toZh'?y.zh:mode==='toCy'?y.cy:mode==='hearLetter'?forms(y.ar)[position]:y.ar)
 if(labels.length!==4||labels.some(v=>!v)||new Set(labels.map(v=>parse(v).join(''))).size!==4)throw Error('无法生成唯一选项')
 return {options,labels}
}
const neighbors=new Map(),nearIndex=new Map()
// Any pair within two edits has a common subsequence after at most two deletions.
// For long words at least one of the first three four-letter blocks stays intact.
function deletionKeys(text){
 const keys=new Set([text])
 for(let i=0;i<text.length;i++){
 const shorter=text.slice(0,i)+text.slice(i+1)
 keys.add(shorter)
 for(let j=i;j<shorter.length;j++)keys.add(shorter.slice(0,j)+shorter.slice(j+1))
 }
 return keys
}
// Match equivalent spellings and common separators in imported Chinese glosses.
const glosses=new Map()
function indexGloss(w){
 const parts=(w.zh||'').normalize('NFKC').toLowerCase().split(/[,、;|/]+/u).map(t=>t.replace(/[\s\p{P}]/gu,'')).filter(Boolean)
 glosses.set(w,parts)
}
function meaningWords(){
 if(meaningBank)return meaningBank
 // Merge possible senses of a spelling to avoid ambiguous four-way choices.
 const senses=new Map()
 for(const w of words){
 if(!senses.has(w.ar))senses.set(w.ar,new Set())
 for(const part of glosses.get(w))senses.get(w.ar).add(part)
 }
 const ready=words.filter(w=>foundations.get(w.id)?.ready&&glosses.get(w).length)
 const fallback=new Map()
 // Reserve three compatible alternatives per target. Rebuild only on unlock or library edits.
 if(ready.length>=4)for(const x of ready){
 const group=[x],used=new Set(senses.get(x.ar))
 for(const w of ready){
 const parts=senses.get(w.ar)
 if([...parts].some(part=>used.has(part)))continue
 group.push(w)
 for(const part of parts)used.add(part)
 if(group.length===4){fallback.set(x,group);break}
 }
 }
 return meaningBank={senses,ready,fallback}
}
function meaningChoices(x,mode){
 const {senses,ready,fallback}=meaningWords()
 if(!fallback.has(x))throw Error('该词还不能用于释义辨析')
 const used=new Set(senses.get(x.ar))
 const nearby=mode==='fromZh'?closeWords(x):[]
 const picked=[x]
 function take(candidates){
 for(const {y} of candidates){
 if(!foundations.get(y.id)?.ready||!glosses.get(y).length)continue
 const parts=senses.get(y.ar)
 if([...parts].some(part=>used.has(part)))continue
 picked.push(y)
 for(const part of parts)used.add(part)
 if(picked.length===4)break
 }
 }
 if(nearby.length)take(shuffle(nearby).sort((a,b)=>a.distance-b.distance))
 if(picked.length<4){
 const rest=shuffle(ready).map(y=>({y,score:mode==='toZh'?
 (x.theme&&y.theme===x.theme?0:1):nearDistance(x.ar,y.ar,Math.max(x.ar.length,y.ar.length))*100+Math.abs(x.ar.length-y.ar.length)}))
 take(rest.sort((a,b)=>a.score-b.score))
 }
 return shuffle(picked.length===4?picked:fallback.get(x))
}
function resetChoices(){
 meaningBank=null
 glosses.clear()
 neighbors.clear();nearIndex.clear()
 function add(key,w){
 if(!nearIndex.has(key))nearIndex.set(key,[])
 nearIndex.get(key).push(w)
 }
 for(const w of words){
 indexGloss(w)
 const text=w.ar
 if(text.length<=13)for(const key of deletionKeys(text))add(key,w)
 if(text.length>=10)for(let i=0;i+4<=text.length;i++)add('#'+text.slice(i,i+4),w)
 }
}
function candidatesNear(text){
 const keys=text.length<12?deletionKeys(text):[0,4,8].map(i=>'#'+text.slice(i,i+4))
 const found=new Set()
 for(const key of keys)for(const w of nearIndex.get(key)||[])found.add(w)
 return found
}
if(typeof words!=='undefined')resetChoices()
// Banded edit distance. For four-way choices we only need exact values up to two.
function nearDistance(a,b,limit=2){
 if(Math.abs(a.length-b.length)>limit)return limit+1
 let prev=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
 const row=[i]
 let best=limit+1
 for(let j=Math.max(1,i-limit);j<=Math.min(b.length,i+limit);j++){
 row[j]=Math.min((row[j-1]??(limit+1))+1,(prev[j]??(limit+1))+1,prev[j-1]+Number(a[i-1]!==b[j-1]))
 best=Math.min(best,row[j])
 }
 if(best>limit)return limit+1
 prev=row
 }
 return prev[b.length]
}
function closeWords(x){
 if(!neighbors.has(x)){
 const list=new Map()
 for(const y of candidatesNear(x.ar)){
 const key=y.ar
 if(list.has(key)||Math.abs(key.length-x.ar.length)>2)continue
 const distance=nearDistance(x.ar,key)
 if(distance&&distance<=2)list.set(key,{y,distance})
 }
 neighbors.set(x,[...list.values()])
 }
 return neighbors.get(x)
}
const hasChoices=x=>closeWords(x).length>=3
function closestOptions(x,pool){
 const distinct=new Map()
 for(const w of shuffle(pool))if(w.ar!==x.ar)distinct.set(w.ar,w)
 const top=[...distinct.values()].map(w=>({w,d:nearDistance(x.ar,w.ar,Math.max(x.ar.length,w.ar.length))})).sort((a,b)=>a.d-b.d)
 return shuffle([x,...top.slice(0,3).map(v=>v.w)])
}
function choices(x,pool,strict=false){
 const near=['بپتني','جچح','درز','سش','عف','قكگڭ','وۆۇۋ','ىياە','لما','ەھح']
 const candidates=strict?closeWords(x):pool.filter(y=>y!==x&&y.ar!==x.ar).map(y=>({y,distance:x.type==='letter'?(near.some(g=>g.includes(x.ar)&&g.includes(y.ar))?0:1):nearDistance(x.ar,y.ar)}))
 const score=({y,distance})=>distance*10+Math.abs(x.ar.length-y.ar.length)-Math.min(4,errors.get(x.id+'/'+y.id)||0)
 return shuffle([x,...shuffle(candidates).sort((a,b)=>score(a)-score(b)).slice(0,3).map(c=>c.y)])
}
// Keep the first surface form. Only the comparison key is normalized.
function splitVocabulary(text){
 const unique=new Map()
 let total=0
 for(const match of text.matchAll(/[\p{L}\p{M}]+/gu)){
 const raw=match[0]
 if(!/[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Latin}]/u.test(raw)||!/\p{L}/u.test(raw.replaceAll(mark,'')))continue
 const key=raw.normalize('NFC').toLowerCase()
 if(!unique.has(key))unique.set(key,raw)
 total++
 }
 return {items:[...unique.values()],total}
}
