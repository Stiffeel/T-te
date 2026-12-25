const mark='ٴ'
function parse(s){
 return Array.from(s.normalize('NFC').replace(/[ٵٶٷ]/gu,c=>mark+'اوۇ'['ٵٶٷ'.indexOf(c)]))
}
const cells=s=>parse(s).filter(c=>c!==mark)
function forms(c){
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
const skill=m=>isMeaning(m)?m:({copy:'copy',flash:'recall',dictate:'recall',spell:'recall',ink:'trace',blind:'handwriting',read:'reading'}[m]||'recognition')
const median=a=>{a.sort((x,y)=>x-y);return a.length?(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2:null}
const cards=new Map(),encountered=new Set(),seen=new Set(),recent=[],errors=new Map()
const fsrsEngine=globalThis.ToteFSRS?.fsrs({request_retention:0.9,enable_fuzz:false})
function replay(events){
 cards.clear();encountered.clear();seen.clear();recent.length=0;errors.clear()
 appendEvents(events.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id)))
}
function appendEvents(events){
 for(const e of events){
 if(e.item.startsWith('sentence-'))continue
 encountered.add(e.item)
 if(e.skill==='exposure')continue
 const k=e.item+'/'+e.skill
 seen.add(e.item)
 if(e.wrong)errors.set(e.item+'/'+e.wrong,(errors.get(e.item+'/'+e.wrong)||0)+1)
 recent.push(e);if(recent.length>500)recent.shift()
 if(['copy','trace'].includes(e.skill)||e.hint||e.repeat)continue
 let c=cards.get(k)||{level:0,due:0}
 if(e.time<c.due)continue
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
function bucket(x,m){
 const c=cards.get(x.id+'/'+skill(m))
 return !c?'new':c.weak?'weak':c.due<=Date.now()?'due':'known'
}
function selectItem(pool,m,s){
 const retry=s.retry.find(r=>r.at<=s.n&&pool.some(x=>x.id===r.id)&&r.id!==s.last)
 if(retry){s.retry.splice(s.retry.indexOf(retry),1);return [records.get(retry.id),'retry']}
 let candidates=shuffle(pool).filter(x=>x.id!==s.last||pool.length===1)
 const fresh=candidates.filter(x=>!s.used.includes(x.id))
 if(fresh.length)candidates=fresh
 const target=candidates.filter(x=>bucket(x,m)==='due').length>20?'due':['new','weak','due','weak','new','known','due','weak','new','weak'][s.n%10]
 for(const b of [target,'due','weak','new','known']){
 const x=candidates.find(x=>bucket(x,m)===b)
 if(x)return [x,b]
 }
}
function choiceSet(x,mode,position=-1){
 const letter=['letter','hearLetter'].includes(mode)
 const pool=letter?letters:words
 if(mode==='hearLetter'&&position<0)position=shuffle(forms(x.ar).map((_,i)=>i))[0]
 const legal=mode==='hearLetter'?pool.filter(y=>forms(y.ar)[position]):pool
 const options=isMeaning(mode)?meaningChoices(x,mode):choices(x,legal,mode!=='toCy'&&!letter)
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
function meaningChoices(x,mode){
 const used=new Set(glosses.get(x)),written=new Set([x.ar])
 // Other entries for the same spelling or gloss must not be alternate correct answers.
 for(const w of words){
 if(w.ar===x.ar)for(const part of glosses.get(w))used.add(part)
 if(glosses.get(w).some(part=>glosses.get(x).includes(part)))written.add(w.ar)
 }
 const nearby=mode==='fromZh'?closeWords(x):[]
 const picked=[x]
 function take(candidates){
 for(const {y} of candidates){
 const parts=glosses.get(y)
 if(written.has(y.ar)||!parts.length||parts.some(part=>used.has(part)))continue
 picked.push(y);written.add(y.ar)
 for(const part of parts)used.add(part)
 if(picked.length===4)break
 }
 }
 if(nearby.length)take(shuffle(nearby).sort((a,b)=>a.distance-b.distance))
 if(picked.length<4){
 const rest=shuffle(words).filter(y=>!written.has(y.ar)).map(y=>({y,score:mode==='toZh'?
 (x.theme&&y.theme===x.theme?0:1):nearDistance(x.ar,y.ar,Math.max(x.ar.length,y.ar.length))*100+Math.abs(x.ar.length-y.ar.length)}))
 take(rest.sort((a,b)=>a.score-b.score))
 }
 return shuffle(picked)
}
function resetChoices(){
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
