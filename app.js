const $=id=>document.getElementById(id),root=$('app')
const paths={
 share:'M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3',
 listen:'M3 16v-4a9 9 0 0 1 18 0v4M3 13h4v8H5a2 2 0 0 1-2-2zm18 0h-4v8h2a2 2 0 0 0 2-2z',
 keyboard:'M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 16h8',
 dictation:'M3 10v4m4-8v12m4-15v18m4-14v10m4-7v4',
 menu:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 settings:'M9 3l1-2h4l1 2 3 2 2 0 2 4-2 2v3l2 2-2 4-3-1-2 1-1 3h-4l-1-3-3-1-2 1-2-4 2-2v-3L2 9l2-4h3z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 home:'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
 book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 stats:'M5 20V10m7 10V4m7 16v-7',
 letter:'M2 5h12M8 2v3M5 7q2 6 8 8M12 5Q10 13 3 16m10 5 4-11 5 11m-7-4h5',
 pen:'M3 3l14 4 4 9-5 5-9-4zM3 3l8 8m4 8 5-5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 time:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 8v4l3 2m3-9 2-2',
 read:'M3 5h18M8 12h13M5 19h16',
 review:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
 back:'M20 12H4l7-7m-7 7 7 7'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const ar=s=>'<bdi class="ar" dir="rtl" lang="kk-Arab">'+s.replaceAll(mark,'<i class="softMark">'+mark+'</i>')+'</bdi>'
const btn=(s,f,c='')=>'<button class="'+c+'" onclick="'+f+'">'+s+'</button>'
const aux=x=>'<small>'+(prefs.cy?x.cy:'')+' '+(prefs.la&&x.la?x.la:'')+'</small>'
const nav=i=>'<nav>'+['首页','全部训练','字母表','设置'].map((s,j)=>btn(icon(['home','menu','book','settings'][j])+s,['home()','special()','alphabet()','settings()'][j],i===j?'active':'')).join('')+'</nav>'
const header=(s,f='home()',r='')=>'<header><button aria-label="返回" class="flat" onclick="'+f+'">'+icon('back')+'</button><h3>'+s+'</h3><span>'+r+'</span></header>'
const pct=a=>a.length?Math.round(a.filter(e=>e.ok).length/a.length*100)+'%':'—'
const statsRow=a=>'<div class="stats">'+a.map(([v,l])=>'<div><strong>'+v+'</strong><small>'+l+'</small></div>').join('')+'</div>'
const toggle=(k,l)=>'<label>'+l+'<input type="checkbox" '+(prefs[k]?'checked':'')+' onchange="setPref(\''+k+'\',this.checked)"></label>'
const select=(k,l,a,v)=>'<label>'+l+'<select id="'+k+'">'+a.map(([id,n])=>'<option value="'+id+'" '+(String(id)===String(v)?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'
function setPref(k,v){prefs[k]=v;put('prefs',prefs)}
let s,x,m,reason,started,locked,timeout,clock,ink,assisted=false
let revealedMs=null,answerPlayback=null
function page(html,view=''){
 if(reviewDialog){reviewDialog.close();reviewDialog=null}
 silence();root.className=view;delete root.dataset.mode;root.innerHTML=html;scrollTo(0,0)
}
function stop(){
 silence()
 clearTimeout(timeout);clearInterval(clock);ink?.destroy();ink=null
}
function adaptiveCard(saved){
 const continuing=saved?.mode==='mix'&&!saved.scope&&!(saved.target>=0)
 const count=continuing?saved.count:prefs.count&&Math.max(prefs.count,prefs.mix.length)
 const label=prefs.mix.length+' 种题型 · 每题 '+prefs.seconds+' 秒 · '+(count?count+' 题':'不限题数')
 const secondary=saved&&!continuing?btn('继续 · '+(saved.scope?'本章':'')+names[saved.mode],'resume()','resumeOther'):''
 return '<div class="hero"><div class="row"><h2>自适应训练</h2>'+btn('题型设置 ›','trainingSettings()','mixSettings')+'</div><p>'+label+'</p><div class="heroActions">'+
 btn(continuing?'继续混合训练 · 已答 '+saved.n+' 题':'开始混合训练',continuing?'resume()':"start('mix')",'startMix')+secondary+'</div></div>'
}
function dueCount(entries){
 const due=new Set(),now=Date.now(),active=new Set([...letters,...words])
 for(const [key,c] of entries){
 const cut=key.lastIndexOf('/'),id=key.slice(0,cut),k=key.slice(cut+1)
 if(!active.has(records.get(id)))continue
 const mode=k==='reading'?'read':k
 const scheduled=dimensionDue(id,mode)
 if((scheduled||c.due)<=now)due.add(scheduled?id+'/'+dimension(mode):key)
 }
 return due.size
}
function home(){
 stop();s=null
 const saved=get('round'),cs=[...cards.entries()],today=recent.filter(e=>!e.hint&&new Date(e.time).toDateString()===new Date().toDateString()&&(e.skill==='recognition'||separateSkill(e.skill))&&!e.repeat)
 page('<header><h1>Töte</h1>'+btn(icon('stats')+'查看进度','stats()','flat progressLink')+'</header><small>今日学习</small>'+
 statsRow([[cs.length?dueCount(cs):'—','待复习'],[cs.length?weakItems().length:'—','薄弱项目'],[pct(today),'识别准确率']])+
 adaptiveCard(saved)+'<div class="tiles">'+
 prefs.pins.map(k=>btn(icon(tile[k]?.[0]||'book')+'<h3>'+names[k]+'</h3><small>'+(tile[k]?.[1]||'专项训练')+'</small>',"start('"+k+"')")).join('')+'</div>'+nav(0),'dashboard')
}
// Replace discontinued vocabulary questions in saved sessions without losing results.
const previous=get('round')
const retiredMode=k=>k==='sentence'||k==='transfer'
if(retiredMode(previous?.mode))put('round',null)
else if(previous){
 if(retiredMode(previous.actual)||previous.current?.startsWith('sentence-'))Object.assign(previous,{current:null,actual:null,elapsed:0,helped:false})
 if(previous.mode==='time')previous.mode='mix'
 if(previous.mode==='mix'&&!previous.limit){if(previous.timed)previous.count=prefs.count;delete previous.left;previous.elapsed=0}
 for(const k of ['mode','actual'])if(previous[k]==='meaning')previous[k]='join'
 put('round',previous)
}
const counts=[[10,'10 题'],[30,'30 题'],[60,'60 题'],[0,'无限']]
function settings(){
 page(header('设置')+'<div class="preferences"><div class="settingsPane"><h3>练习与输入</h3><div class="settingLinks">'+btn(icon('book')+'我的词表','openLibrary()')+btn('首页、题型与答对音效','trainingSettings()')+'</div>'+toggle('cy','西里尔文')+toggle('la','2021 拉丁转写')+toggle('auto','选择正确后自动继续')+toggle('live','显示实时连写')+toggle('hints','英文键位提示')+toggle('pen','仅触控笔落墨')+select('count','每组题数',counts,prefs.count)+select('layout','输入方式',[[0,'拼音对照'],[1,'通用布局'],[2,'系统输入法']],prefs.layout)+
 '</div><div class="settingsPane">'+accountPanel()+'<section>'+btn('重置学习进度','resetDialog()','bad')+'</section><small>Töte 1.10</small></div><div class="settingsPane">'+voicePanel()+'</div></div>'+nav(3),'settingsPage')
 showAccount();showConfig()
 for(const k of ['layout','count'])$(k).onchange=e=>setPref(k,+e.target.value)
}
function wordPreview(importing=false){
 page(header(importing?'导入词汇':'词表分词预览','openLibrary()')+
 '<small>按空白和标点在本机分词，保留第一次出现的写法和完整词形。'+(importing?'粘贴后自动发送新词给 OpenAI 校对，按用量计费。每次最多 250 词，最后确认入库。':'仅预览，不上传、不入库。')+'</small>'+
 '<div class="wordColumns"><label>粘贴托特文、西里尔文或拉丁文<textarea id="sourceWords" maxlength="200000" dir="auto" spellcheck="false" autocorrect="off" autocomplete="off"></textarea></label>'+
 '<label><span id="wordTotal" aria-live="polite">去重结果</span><textarea readonly dir="auto" id="wordOutput"></textarea></label></div>'+
 '<div class="tools">'+btn('清空','clearWords()')+(importing?btn('继续','prepareImport()','primary'):btn('全选结果',"$('wordOutput').focus();$('wordOutput').select()",'primary'))+'</div>','wordPreview')
 const source=$('sourceWords')
 // Some mobile keyboards omit inputType on the input event after a paste.
 let pasting=false
 source.onpaste=()=>{pasting=true;setTimeout(()=>{pasting=false},0)}
 source.oninput=event=>{
 const {items,total}=splitVocabulary(source.value)
 $('wordTotal').textContent='共 '+total+' 次 · 去重后 '+items.length+' 词'
 $('wordOutput').value=items.join('\n')
 if(importing&&items.length&&(pasting||event?.inputType==='insertFromPaste'))return prepareImport()
 }
}
function clearWords(){
 $('sourceWords').value=''
 $('sourceWords').oninput()
}
function playExample(i){silence();pronounce(words[i],$('sound'),true)}
function matchesLetter(w,l){
 if(w.type==='letter')return w.id===l.id
 // The high hamza marks the word, not the location of each front vowel.
 if(l.combination||'аәоөұүыі'.includes(l.cy))return w.cy.toLowerCase().includes(l.cy)
 return w.ar.includes(l.ar)
}
function alphabet(i=0,play=false){
 const l=alphabetItems[i]
 const examples=words.filter(w=>matchesLetter(w,l)).slice(0,2)
 page(header('字母表')+'<div class="letterPane"><section class="letterDetail center"><div class="letterFocus">'+btn(ar(l.ar),'alphabet('+i+',true)','letterPlay')+ '<small>'+l.cy+(l.combination?' · 组合':'')+'</small><div class="sound" id="sound"></div></div>'+
 '<div class="letterForms" dir="rtl">'+forms(l.ar).map(form=>btn(ar(form),'alphabet('+i+',true)','letterPlay')).join('')+'</div>'+
 '<div class="examples" dir="rtl">'+examples.map(w=>btn(ar(w.ar),'playExample('+words.indexOf(w)+')','flat')).join('')+'</div></section>'+
 '<section class="alphabet">'+alphabetItems.map((l,j)=>btn(ar(l.ar)+(l.combination?'<small>'+l.cy+'</small>':''),'alphabet('+j+',true)',j===i?'good':'')).join('')+'</section></div>'+
 '<small class="markNote">'+ar(mark)+'　标在词首，表示软元音。</small>'+nav(2),'alphabetPage')
 if(play)pronounce(l,$('sound'),true)
}
const isWriting=mode=>['ink','blind','inkListen'].includes(mode)
const auditory=mode=>['listen','dictate','hearLetter','inkListen'].includes(mode)
const names={dictate:'听音拼写',hearLetter:'听音选字母',listen:'听音选词',mix:'自适应训练',letter:'字母识别',join:'拆字选连写',copy:'看词拼写',flash:'闪现默打',read:'整词直读',ink:'临摹手写',blind:'观察后默写',inkListen:'听音手写',toCy:'托特文选西里尔文',fromCy:'西里尔文选托特文',spell:'西里尔文默写',fromZh:'汉语选托特文',toZh:'托特文选汉语',weak:'薄弱项'}
const groups=[
 ['听音训练',['dictate','hearLetter','listen']],
 ['看词与字形',['copy','letter','join','flash']],
 ['文字转换',['toCy','fromCy','spell']],
 ['释义辨析',['fromZh','toZh']],
 ['手写与阅读',['ink','blind','inkListen','read']],
 ['综合训练',['mix','weak']]]
const tile={
 letter:['letter','辨认连接形'],hearLetter:['listen','独立形和连接形'],copy:['keyboard','看连写词 · 无声'],dictate:['dictation','只听发音写单词'],
 fromZh:['book','看释义选单词'],toZh:['book','看单词选释义'],
 toCy:['book','看词四选一'],ink:['pen','对照字形临摹'],fromCy:['book','看词四选一'],
 listen:['listen','只听发音选词'],spell:['keyboard','输入托特文'],blind:['pen','凭记忆手写'],inkListen:['pen','听发音写单词'],join:['letter','辨认完整词形'],
 read:['read','朗读后自评'],flash:['keyboard','凭记忆输入'],weak:['review','重练易错项']
}
const mixTypes=Object.keys(tile).filter(k=>k!=='weak'&&!isWriting(k))
const defaultPins=['toCy','fromCy','listen','flash','spell','blind','dictate','read']
if(!prefs.pins||(!prefs.customPins&&prefs.pins.join()==='letter,hearLetter,copy,dictate,toCy,ink,sentence,fromCy'))prefs.pins=defaultPins.slice()
prefs.pins=prefs.pins.filter(k=>Object.hasOwn(tile,k))
if(!prefs.pins.length)prefs.pins=defaultPins.slice()
prefs.mix=prefs.mix?.filter(k=>mixTypes.includes(k))
if(!prefs.mix?.length)prefs.mix=['letter','join','copy','hearLetter','read','dictate','flash',...(prefs.cy?['toCy']:[])]
if(!Number.isFinite(prefs.seconds)||prefs.seconds<=0)prefs.seconds=20
prefs.answerAudio??=true
function trainingSettings(){
 const list=(key,keys)=>keys.map(k=>'<label>'+names[k]+'<input type="checkbox" value="'+k+'" '+(prefs[key].includes(k)?'checked':'')+' onchange="updateTypes(\''+key+'\',this)"></label>').join('')
 page(header('训练偏好','settings()')+'<div class="preferences trainingPrefs">'+
 '<div class="settingsPane"><h3>自适应训练 · 混合题型</h3>'+select('secondsPerItem','每题倒计时',[5,10,15,20,30,45,60,90].map(t=>[t,t+' 秒']),prefs.seconds)+
 '<small>同一组随机混排，每轮各出一次。每组至少覆盖一轮。无可用语音时跳过听力题。释义辨析只用已练过听音和字形的词。</small>'+list('mix',mixTypes)+'</div>'+
 '<div class="settingsPane"><h3>首页快捷练习</h3><small>仅调整首页入口，不影响自适应题型。最多 8 项。</small>'+list('pins',Object.keys(tile))+'</div>'+
 '<div class="settingsPane">'+effectPanel()+'</div></div>'+nav(3),'settingsPage')
 $('secondsPerItem').onchange=e=>setPref('seconds',+e.target.value)
 bindEffect()
}
function updateTypes(key,input){
 const list=prefs[key].filter(k=>k!==input.value)
 if(input.checked)list.push(input.value)
 if(!list.length||key==='pins'&&list.length>8){
 input.checked=!input.checked
 return alert(!list.length?'请至少保留一种练习。':'首页最多显示 8 项，请先取消一项。')
 }
 if(key==='pins')prefs.customPins=true
 setPref(key,list)
}
function special(){
 const list=groups.map(([title,keys])=>'<section><h3>'+title+'</h3><div>'+keys.map(k=>btn(names[k],"start('"+k+"',-1,-1,+$('count').value)")).join('')+'</div></section>').join('')
 page(header('全部训练','home()',btn('我的词表','openLibrary()','flat'))+'<div class="catalog"><div class="modeList">'+list+'</div><aside><h3>自选训练</h3>'+
 select('count','每组题数',counts,prefs.count)+select('mode','题型',Object.entries(names),'join')+
 select('target','目标字母',[[-1,'全部'],...letters.map((l,i)=>[i,l.ar])],-1)+select('pos','字母连接形',[[-1,'随机'],[0,'独立'],[1,'末形'],[2,'首形'],[3,'中形']],-1)+
 btn('开始自选训练',"start($('mode').value,+$('target').value,+$('pos').value,+$('count').value)",'primary')+
 '<small>看词拼写答题前静音。听音拼写只播放单词，提交后显示拼写。</small></aside></div>'+nav(1),'catalogPage')
}
const meaning=item=>item.type==='letter'?'':'<div class="meaning">'+item.zh+'</div>'
const weakTitle=k=>separateSkill(k)?names[k]:skillTitles[k]
const skillTitles={recognition:'识别',recall:'独立再现',copy:'看词拼写',reading:'阅读自评',handwriting:'观察后默写',inkListen:'听音手写'}
function wordIds(){
 const ids=new Set(coreWords.map(w=>w.id))
 for(const {word} of library.members)if(records.get(word)?.type==='word')ids.add(word)
 return ids
}
function coverage(){
 const ids=wordIds()
 let n=0,familiar=0
 for(const id of ids)if(encountered.has(id)){
 n++
 if(levelOf(mastery.get(id))===3)familiar++
 }
 return '<div class="row"><span>已见词 '+n+' / '+ids.size+'</span><strong>'+Math.round(n/ids.size*1000)/10+'%</strong>'+btn('已熟悉 '+familiar+' ›','showMastery()','flat masteryLink')+'</div><progress aria-label="词库覆盖率" value="'+n+'" max="'+ids.size+'"></progress>'
}
function showMastery(){
 const dialog=document.createElement('dialog')
 dialog.className='weakDetails'
 dialog.setAttribute('aria-label','单词熟悉度')
 const stages=['初见','学习中','基本熟悉','已熟悉']
 const groups=stages.map(()=>[])
 for(const id of wordIds()){
 if(!encountered.has(id))continue
 const n=levelOf(mastery.get(id))
 groups[n||Number(seen.has(id))].push(records.get(id))
 }
 dialog.innerHTML='<div class="row"><h2>单词熟悉度</h2>'+btn('关闭','this.closest(\'dialog\').close()','flat')+'</div><small>各项独立降频，三项达标后计为已熟悉。拼写单独复习。</small><div class="masteryTabs"></div><div class="weakList"></div>'
 const tabs=dialog.querySelector('.masteryTabs'),list=dialog.querySelector('.weakList')
 function show(index){
 Array.from(tabs.children).forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
 list.innerHTML=''
 list.scrollTop=0
 let offset=0
 function more(){
 const batch=groups[index].slice(offset,offset+50)
 list.insertAdjacentHTML('beforeend',batch.map(w=>{
 const state=mastery.get(w.id)
 const details=dimensions.map((key,i)=>{
 const d=state?.[key]
 const label=d?.due?(d.due<=Date.now()?'待复习':'✓ '+Math.ceil((d.due-Date.now())/dayMs)+' 天后'):d?'练习中':'未测'
 return '<small>'+['释义','字 → 音','音 → 字'][i]+'<br>'+label+'</small>'
 }).join('')
 return '<div><div class="row">'+ar(w.ar)+'<small>'+escapeHTML(w.cy)+' · '+escapeHTML(w.zh)+'</small></div><div class="masteryRow">'+details+'</div></div>'
 }).join(''))
 offset+=batch.length
 if(offset<groups[index].length){
 const button=document.createElement('button')
 button.textContent='查看更多'
 button.onclick=()=>{button.remove();more()}
 list.appendChild(button)
 }
 }
 if(groups[index].length)more()
 else list.textContent='暂无单词'
 }
 stages.forEach((title,i)=>{
 const tab=document.createElement('button')
 tab.innerHTML=title+'<br>'+groups[i].length
 tab.onclick=()=>show(i)
 tabs.appendChild(tab)
 })
 const initial=groups.findLastIndex(a=>a.length)
 show(initial<0?3:initial)
 dialog.onclose=()=>dialog.remove()
 root.appendChild(dialog)
 dialog.showModal()
}
function weakItems(){
 const active=new Set([...letters,...words]),byItem=new Map()
 for(const [key,c] of cards){
 if(!c.weak)continue
 const cut=key.lastIndexOf('/'),item=records.get(key.slice(0,cut))
 if(isMeaning(key.slice(cut+1))&&!meaningWords().fallback.has(item))continue
 if(!active.has(item)||dimensionDue(item.id,key.slice(cut+1)))continue
 if(!byItem.has(item))byItem.set(item,{item,skills:[],due:c.due})
 const entry=byItem.get(item)
 entry.skills.push(key.slice(cut+1))
 entry.due=Math.min(entry.due,c.due)
 }
 for(const {item,skills} of byItem.values())skills.sort((a,b)=>cards.get(item.id+'/'+a).due-cards.get(item.id+'/'+b).due)
 return [...byItem.values()].sort((a,b)=>a.due-b.due)
}
function weakMode(item){
 if(item.type==='letter')return 'letter'
 const key=weakItems().find(w=>w.item===item).skills.find(k=>!auditory(k)||canHear(item))
 if(separateSkill(key)||key==='inkListen')return key
 return ({recall:'spell',reading:'read',handwriting:'blind'})[key]||(hasChoices(item)?'join':'toCy')
}
function weakPanel(){
 const list=weakItems()
 if(!list.length)return '<div class="weakPanel"><strong>薄弱项</strong><small>暂无需要加强的字母或单词</small></div>'
 const preview=list.slice(0,3).map(({item,skills})=>'<span>'+ar(item.ar)+'<small>'+weakTitle(skills[0])+'</small></span>').join('')
 return btn('<span class="row"><strong>薄弱项 · '+list.length+'</strong><span>查看全部 ›</span></span><span class="weakPreview">'+preview+'</span>','showWeakItems()','weakPanel')
}
function showWeakItems(){
 const dialog=document.createElement('dialog')
 dialog.className='weakDetails'
 dialog.setAttribute('aria-label','全部薄弱项')
 dialog.innerHTML='<div class="row"><h2>薄弱项</h2>'+btn('关闭','this.closest(\'dialog\').close()','flat')+'</div><small>按复习时间排列，包含答错或标记为困难的项目。</small><div class="weakList">'+weakItems().map(({item,skills})=>
 '<div><div class="row">'+ar(item.ar)+'<strong>'+skills.map(weakTitle).join(' · ')+'</strong></div><small>'+escapeHTML(item.cy)+(item.zh?' · '+escapeHTML(item.zh):'')+'</small></div>').join('')+'</div>'
 dialog.onclose=()=>dialog.remove()
 root.appendChild(dialog)
 dialog.showModal()
}
function progressContent(){
 const results=Object.entries(skillTitles).map(([k,title])=>{
 const a=recent.filter(e=>(e.skill===k||k==='recognition'&&separateSkill(e.skill))&&!e.repeat),ms=median(a.filter(e=>e.ok).map(e=>e.ms))
 return '<div class="metric"><div><h3>'+title+'</h3><small>'+(a.length?a.length+' 题 · '+(ms?'中位 '+(ms/1000).toFixed(1)+' 秒':'暂无正确记录'):'数据不足')+'</small></div><strong>'+pct(a)+'</strong></div>'
 }).join('')
 return '<div id="coverage">'+coverage()+'</div>'+weakPanel()+'<small>最近 '+recent.length+' 次作答 · '+statusText+'</small><div class="metrics">'+results+'</div>'+
 btn('再练薄弱项',"start('weak')",'primary')
}
function stats(){
 page(header('学习进度')+progressContent()+nav(-1),'progressPage')
}
function refreshProgress(){
 if(!$('coverage'))return
 const dialog=root.querySelector('.weakDetails')
 if(dialog){dialog.onclose=()=>{dialog.remove();refreshProgress()};return}
 stats()
}
const silent=m=>isMeaning(m)||['copy','toCy','fromCy','spell','read','join'].includes(m)||(!prefs.autoplay&&!auditory(m)&&m!=='letter')
const splitLetters=text=>parse(text).map(c=>c===mark?ar(c):'<span>'+ar(c)+'</span>').join('')
function pool(mode){
 let a=mode==='letter'?letters:words
 if(auditory(mode))a=(mode==='hearLetter'?letters:words).filter(canHear)
 if(mode==='weak')a=weakItems().filter(w=>w.skills.some(k=>!auditory(k)||canHear(w.item))).map(entry=>entry.item)
 if(s.scope){
 const ids=chapterIds(s.scope)
 a=a.filter(y=>ids.has(y.id))
 }
 if(isMeaning(mode))a=a.filter(w=>meaningWords().fallback.has(w))
 if(['fromCy','join'].includes(mode))a=a.filter(hasChoices)
 if(s.target>=0)a=a.filter(y=>matchesLetter(y,letters[s.target]))
 if(['letter','hearLetter'].includes(mode)&&s.pos>=0)a=a.filter(y=>forms(y.ar)[s.pos])
 return a
}
function noMaterial(mode){
 if(isMeaning(mode)||mode==='mix'&&prefs.mix.every(isMeaning)){
 const n=meaningWords().ready.length
 return '先练听音选词和文字转换。每个词独立答对 3 次，两类各至少 1 次。已有 '+n+' 个词达标，需能组成 4 个不同选项。'
 }
 return mode==='mix'?'暂无可用题型，请检查语音连接或调整训练偏好。':'当前没有符合条件的材料。'
}
function eligibleModes(){
 return prefs.mix.filter(k=>mixTypes.includes(k)&&pool(k).length)
}
async function start(mode,target=-1,pos=-1,count=prefs.count,scope=null){
 if(mode==='weak'&&loading&&!speech.configured){const pageNode=root.firstChild;await loading;if(!pageNode.isConnected)return}
 if(auditory(mode)||mode==='mix'&&prefs.mix.some(auditory)&&!speech.configured){
 const pageNode=root.firstChild
 if(loading)await loading
 if(!pageNode.isConnected)return
 if(mode!=='mix'&&!speech.configured&&!(mode==='hearLetter'?letters:words).some(canHear)){
 if(!sessionKey())return alert('内置发音未加载，请联网刷新后重试。')
 if(confirm('听力训练需要语音服务，是否前往设置连接账户并配置 Azure？')){settings();$('accountPanel').scrollIntoView()}
 return
 }
 }
 const saved=get('round')
 if(saved&&!confirm('结束暂停的「'+names[saved.mode]+'」，开始新的「'+names[mode]+'」？已提交记录会保留。'))return
 const timed=mode==='mix'
 s={id:uid(),mode,target,pos,timed,count,scope,n:0,historyStart:0,used:[],retry:get('retry.'+mode,[]),limit:prefs.seconds*1000}
 if(mode==='mix'?!eligibleModes().length:!pool(mode).length){s=null;return alert(noMaterial(mode))}
 next()
}
function resume(){
 s=get('round')
 if(!s)return home()
 s.timed=s.mode==='mix'
 if(s.timed)s.limit=prefs.seconds*1000
 s.historyStart??=s.n
 return next()
}
function save(){put('round',s)}
function pause(){
 if(!s||s.saving||reviewDialog||ink?.active()||ink?.dirty()&&!locked&&!confirm('退出会清空本题笔迹。继续吗？'))return
 if(!locked&&started)s.elapsed=revealedMs??(performance.now()-started)
 save();home()
}
async function next(){
 stop();choiceView=null;revealedMs=null;answerPlayback=null;locked=false;started=0;assisted=!!s?.helped
 if(!s)return
 if(auditory(s.mode)&&!speech.configured){
 if(loading)await loading
 if(!s)return
 if(!pool(s.mode).length){home();return alert('暂无可用发音，请联网刷新后再继续听力练习。')}
 }
 s.timed=s.mode==='mix'
 if(s.count&&s.n>=s.count)return summary()
 let mode=s.mode
 if(s.scope&&!library.chapters.some(c=>c.id===s.scope&&c.enabled&&library.books.some(b=>b.id===c.book&&b.enabled))){
 home();return alert('本章已暂停、移除或尚未同步，请先打开「我的词表」。')
 }
 if(s.current&&!records.has(s.current)){
 if(!privateSession()){home();return alert('请先登录词表所属账户。')}
 s.current=null;s.elapsed=0;assisted=s.helped=false
 }
 if(s.current?.startsWith('private-')&&!words.includes(records.get(s.current))){
 s.current=null;s.elapsed=0;assisted=s.helped=false
 }
 if(mode==='mix'){
 if(loading&&!speech.configured&&prefs.mix.some(auditory)&&!eligibleModes().length){const round=s;await loading;if(s!==round)return}
 const allowed=eligibleModes()
 if(!allowed.length){home();return alert(noMaterial(mode))}
 if(s.current&&(!allowed.includes(s.actual)||!pool(s.actual).some(y=>y.id===s.current))){
 s.current=null;s.elapsed=0;assisted=s.helped=false
 }
 s.activeModes=allowed
 if(s.count&&s.n===0)s.count=Math.max(s.count,allowed.length)
 if(!s.current){
 const signature=allowed.join(',')
 if(!s.bag?.length||signature!==s.signature||!s.bag.every(k=>allowed.includes(k))){
 s.bag=shuffle(allowed)
 s.signature=signature
 // Keep the first draw of a new cycle different from the last question.
 const end=s.bag.length-1
 if(end>0&&s.bag[end]===s.actual)[s.bag[0],s.bag[end]]=[s.bag[end],s.bag[0]]
 }
 mode=s.bag.pop()
 }
 }else if(!pool(mode).length){
 if(isMeaning(mode)){put('round',null);home();return alert(noMaterial(mode))}
 return summary()
 }
 // A saved question may predate the stricter distractor rules.
 if(s.current&&(isMeaning(s.actual)?!pool(s.actual).some(w=>w.id===s.current):['join','fromCy'].includes(s.actual)&&!hasChoices(records.get(s.current)))){
 s.current=null;s.elapsed=0;assisted=s.helped=false
 }
 if(s.current){x=records.get(s.current);m=s.actual;reason=s.reason}
 else{
 ;[x,reason]=selectItem(pool(mode),mode,s)
 m=mode==='weak'?weakMode(x):mode
 Object.assign(s,{current:x.id,actual:m,reason});save()
 }
 const position=(s.n+1)+' / '+(s.count||'∞')
 const counter=s.timed?'<span id="seconds" role="timer" aria-label="本题剩余时间"></span>':position
 const mixInfo=s.timed?'<small>混合 '+s.activeModes.length+' 种 · '+position+'</small>':''
 const excluded=s.timed?prefs.mix.filter(k=>!s.activeModes.includes(k)):[]
 const warning=excluded.length?'<small class="mixWarning">暂不可用 · '+excluded.map(k=>names[k]).join('、')+'</small>':''
 const writing=isWriting(m)
 const skipButton=btn('跳过','skip()','flat')
 const skipRow=writing?'':'<div class="row" id="skip"><div id="guide" class="center"></div>'+skipButton+'</div>'
 page('<header class="exerciseHead"><div>'+btn('暂停','pause()','flat')+(writing?'<span id="skip">'+skipButton+'</span>':'')+previousButton()+'</div><h3>'+mixInfo+names[m]+'</h3><span>'+counter+'</span>'+(s.timed?'<progress id="timeBar" aria-label="本题剩余时间" max="'+s.limit+'"></progress>':'')+'</header>'+warning+(!s.timed&&s.count?'<progress max="'+s.count+'" value="'+s.n+'"></progress>':'')+'<div class="practiceBody"><div class="sound" id="sound"></div><div id="task"></div><div id="feedback" aria-live="polite"></div>'+skipRow+'</div>','practice')
 root.dataset.mode=m
 if(s.timed)paintTimer(s.limit-(s.elapsed||0))
 if(silent(m))$('sound').hidden=true
 const task=$('task'),prompt=t=>'<div class="prompt" id="question">'+t+'</div>'
 if(['copy','flash','spell','dictate'].includes(m)){
 task.className='splitTask typing'
 task.innerHTML='<div class="stimulus">'+prompt(m==='dictate'?'听音拼写':m==='spell'?x.cy:ar(x.ar))+'<small>'+(m==='copy'?'从右向左，按原词拼写':m==='dictate'?'只听发音，输入完整单词':'输入托特文')+'</small></div><div class="answerPane">'+keyboard()+'</div>'
 bindKeys()
 if(m==='flash'){frozen(true);timeout=setTimeout(()=>{hide();frozen(false);beginAnswer();$('field').focus()},1350)}
 }else if(m==='read'){
 task.innerHTML=prompt(ar(x.ar))+btn('轻触核对','reveal()','primary')
 }else if(isWriting(m)){
 if(!window.makeInk)await new Promise((ok,fail)=>{let script=document.createElement('script');script.src='ink.js';script.onload=ok;script.onerror=fail;document.head.append(script)})
 if(!task.isConnected)return
 const listening=m==='inkListen'
 const reference=listening?prompt('请听发音'):prompt(ar(x.ar)+aux(x)+(m==='ink'?meaning(x):''))+'<div class="slots" dir="rtl" id="parts">'+parse(x.ar).map(ar).join(' ')+'</div>'
 const action=m==='ink'?btn(s.count===s.n+1?'完成本组':'下一题','finishTrace()','primary'):btn('核对默写','reveal()','primary')
 task.innerHTML='<section class="writing"><div class="reference">'+reference+'</div><div id="paper"></div><div id="writeActions">'+action+'</div></section>'
 ink=window.makeInk($('paper'),listening?null:x.ar,m!=='ink')
 const share=document.createElement('button')
 share.id='shareInk';share.className='flat';share.hidden=m!=='ink'
 share.setAttribute('aria-label','分享笔迹')
 share.innerHTML=icon('share')+'<span>分享笔迹</span>'
 share.onclick=()=>{if(ink&&!ink.active()&&!s.saving&&!share.hidden)ink.share(x.ar)}
 root.querySelector('.exerciseHead>span').appendChild(share)
 if(m!=='ink')freezeWriting(true)
 if(m==='blind')timeout=setTimeout(()=>{hide();freezeWriting(false);beginAnswer()},1800)
 }else{
 let fs=forms(x.ar)
 const glyph=m==='letter'?(s.pos>=0?fs[s.pos]:shuffle(fs.slice(1))[0]):null
 let q=auditory(m)?'':m==='join'?'<div class="slots" dir="rtl">'+splitLetters(x.ar)+'</div>':m==='letter'?ar(glyph):m==='fromZh'?escapeHTML(x.zh):m==='fromCy'?x.cy:ar(x.ar)
 const {options,labels}=choiceSet(x,m,s.pos)
 choiceView={form:fs.indexOf(glyph),options:options.map((y,i)=>({id:y.id,form:m==='hearLetter'?forms(y.ar).indexOf(labels[i]):0}))}
 const instruction={fromZh:'根据汉语释义，选出对应的托特文',toZh:'选出对应的汉语释义',hearLetter:'听发音，选出对应的字母',letter:'选出同一个字母的独立形',join:'从右向左看，选出连写相同的词',listen:'听发音，选出对应的词',toCy:'选出对应的西里尔拼写',fromCy:'选出对应的托特文拼写'}
 task.className='splitTask choice'
 task.innerHTML='<div class="stimulus"><small class="center">'+instruction[m]+'</small>'+prompt(q)+'</div><div class="answerPane"><div class="grid">'+options.map((y,i)=>btn(m==='toCy'||m==='toZh'?'<bdi>'+escapeHTML(labels[i])+'</bdi>':ar(labels[i]),'choose('+i+')')).join('')+'</div><section class="center">'+btn('不知道','answer(false)','flat')+'</section></div>'
 window.choose=i=>{if(reviewDialog||locked||!started||performance.now()-started<160)return
 if(s.timed&&performance.now()-started>=s.limit)return tick()
 task.querySelectorAll('.grid button').forEach((el,j)=>{if(options[j]===x)el.classList.add('good');else if(j===i)el.classList.add('bad')})
 answer(options[i]===x,false,options[i]===x?null:options[i].id)}
 }
 if(task.classList.contains('splitTask'))task.querySelector('.stimulus').append($('sound'))
 if($('paper'))task.querySelector('.reference').append($('sound'))
 if(!auditory(m)&&!isMeaning(m)&&!isWriting(m)){
 $('guide').innerHTML=btn('看字形提示','showGuide()','flat')
 }
 if(auditory(m)){
 if(m!=='inkListen')frozen(true)
 $('question').textContent='请听发音'
 if(!await pronounce(x,$('sound'),true,true)){
 if(task.isConnected){if(root.querySelector('.previous'))root.querySelector('.previous').disabled=false;$('question').innerHTML=btn('重试发音','next()')+btn('语音设置','pause();settings()')}
 return
 }
 if(!task.isConnected)return
 $('question').innerHTML=icon(m==='dictate'?'dictation':'listen')
 if(m==='inkListen')freezeWriting(false)
 else frozen(false)
 if(m==='dictate')$('field').focus({preventScroll:true})
 }else if(!silent(m))pronounce(x,$('sound'))
 recordExposure(x,m)
 if(!['flash','blind'].includes(m))beginAnswer()
}
function beginAnswer(){
 started=performance.now()-(s.elapsed||0);s.elapsed=0
 if(!s.timed)return
 clock=setInterval(tick,100)
 tick()
}
function tick(){
 if(document.hidden||reviewDialog||locked||revealedMs!==null||!started||!s?.timed)return
 const ms=s.limit-(performance.now()-started)
 paintTimer(ms)
 if(ms<=0)answer(false)
}
function paintTimer(ms){
 const label=$('seconds'),bar=$('timeBar')
 const value=Math.max(0,Math.min(s.limit,ms))
 const text=Math.ceil(value/1000)+' 秒'
 if(label.textContent!==text)label.textContent=text
 label.classList.toggle('no',value<=5000)
 bar.value=value
}
function showGuide(){
 if(locked)return
 assisted=true;s.helped=true;save()
 const example=x.type==='letter'?forms(x.ar):parse(x.ar).filter(c=>c!=='.')
 $('guide').innerHTML='<small>从右向左对照 · 本题记作提示练习</small>'+ar(x.ar)+'<div dir="rtl" class="slots">'+example.map(c=>c===mark?ar(c):'<span>'+ar(c)+'</span>').join('')+'</div>'
}
function frozen(v){if(root.querySelector('.previous'))root.querySelector('.previous').disabled=v;$('task').querySelectorAll('button,input').forEach(el=>el.disabled=v)}
function hide(){$('question').textContent='凭记忆写出';if($('parts'))$('parts').replaceChildren()}
function skip(){if(revealedMs===null&&s?.timed&&started&&performance.now()-started>=s.limit)return tick();if(!s||locked||ink?.active()||ink?.dirty()&&!confirm('跳过将清空本题笔迹。'))return;s.last=x.id;s.current=null;s.elapsed=0;s.helped=false;next()}
function freezeWriting(value){
 const back=root.querySelector('.previous')
 if(back)back.disabled=value
 $('paper').inert=value
 $('writeActions').querySelector('button').disabled=value
}
async function finishTrace(){
 if(m!=='ink'||locked||!started||reviewDialog||ink?.active())return
 locked=true
 freezeWriting(true)
 // Keep only a local review snapshot. Seeing the word already counts towards coverage.
 if(await saveSubmission(null))return next()
}
async function saveSubmission(e){
 const round=s,item=x
 round.saving=true
 const snapshot=rememberAnswer(e)
 try{
 await transact((store,reviews)=>{
 if(!round.n)reviews.clear()
 reviews.put(snapshot,[round.id,round.n+1])
 if(e)store.add({...e,pending:1})
 },true)
 }catch{
 round.saving=false
 alert('本机保存失败，请检查可用空间。')
 if(s===round){locked=false;if(!e)freezeWriting(false);else next()}
 return false
 }
 if(s!==round)return false
 s.saving=false
 s.n++;s.last=item.id;s.current=null;s.elapsed=0;s.helped=false
 s.used=[...s.used.filter(id=>id!==item.id),item.id].slice(-100)
 if(e&&!e.ok&&reason!=='retry')for(const gap of [3,11])s.retry.push({id:item.id,mode:s.mode==='mix'?m:s.mode,at:s.n+gap})
 save()
 if(e)appendEvents([e])
 sync()
 return true
}
function writingActions(){
 return '<small>请对照范字自评</small><div class="tools">'+btn('需再练','answer(false)')+btn('写对了','answer(true)','primary')+'</div>'
}
function reveal(){
 if(!started||locked||reviewDialog||revealedMs!==null||ink?.active())return
 const elapsed=performance.now()-started
 if(s.timed&&elapsed>=s.limit)return answer(false)
 revealedMs=elapsed
 clearTimeout(timeout);clearInterval(clock)
 if(s.timed)paintTimer(s.limit-elapsed)
 $('guide')?.replaceChildren()
 answerSound()
 $('question').innerHTML=ar(x.ar)+aux(x)+meaning(x)+'<div dir="rtl" class="slots">'+parse(x.ar).map(ar).join(' ')+'</div>'
 if($('writeActions')){
 $('shareInk').hidden=false
 if(m!=='inkListen')$('paper').inert=true
 $('writeActions').innerHTML=writingActions()
 return
 }
 $('task').querySelector('.primary').outerHTML='<div class="tools">'+btn('直接读出','answer(true)')+btn('拼读后读出','answer(true,true)')+btn('没读出','answer(false)')+'</div><small>自评结果</small>'
}
const physical='qwertyuiopasdfghjklzxcvbnm'
function keyboard(){
 let k=0
 return '<div class="slots" dir="rtl" id="slots"></div><input class="field '+(prefs.live?'':'hiddenText')+'" id="field" maxlength="64" dir="rtl" inputmode="'+(prefs.layout===2?'text':'none')+'" autocapitalize="off" autocomplete="off" spellcheck="false" autocorrect="off" aria-label="输入托特文"><div id="keys">'+(prefs.layout===2?'':(prefs.layout?general:phonetic).map(row=>'<div class="keys">'+[...row].map(c=>{const index=k++,key=c===mark?'′':physical[index]||'';return btn(ar(c)+(prefs.hints?'<small>'+key.toUpperCase()+'</small>':''),"typeKey('"+c+"')")}).join('')+'</div>').join(''))+'<div class="tools">'+btn('清空',"typeKey('*')")+btn('退格',"typeKey('')")+btn('提交','check()','primary')+'</div></div>'
}
function slots(){
 const a=parse($('field').value),box=$('slots')
 box.replaceChildren()
 function append(c){
 let el=document.createElement(c===mark?'em':'span')
 el.textContent=c;el.className='ar';box.append(el)
 }
 a.forEach(append)
 for(let i=cells($('field').value).length;i<(m==='dictate'?0:cells(x.ar).length);i++)append('　')
}
function typeKey(c){
 if(locked)return
 let f=$('field'),i=f.selectionStart,j=f.selectionEnd
 if(c&&c!=='*'&&f.value.length-(j-i)>=64)return
 if(c==='*')f.value=''
 else f.setRangeText(c,c||i!==j?i:Math.max(i-1,0),j,'end')
 f.focus({preventScroll:true});slots()
}
function bindKeys(){
 let f=$('field')
 $('keys').onpointerdown=e=>{if(e.target.closest('button'))e.preventDefault()}
 f.oninput=slots
 f.onkeydown=e=>{
 if(reviewDialog||e.ctrlKey||e.metaKey||e.isComposing||locked)return
 let i=physical.indexOf(e.code.slice(3).toLowerCase())
 if(e.key==='Enter'){e.preventDefault();check()}
 else if(prefs.layout!==2&&e.code==='Quote'){e.preventDefault();typeKey(mark)}
 else if(prefs.layout!==2&&e.code.startsWith('Key')&&i>=0){e.preventDefault();typeKey((prefs.layout?general:phonetic).join('')[i])}
 }
 f.focus();slots()
}
function check(){
 if(locked)return
 const d=align(x.ar,$('field').value)
 answer(d.every(([a,b])=>a===b))
 $('field').classList.remove('hiddenText')
 $('slots').replaceChildren(...spellingDiff(x.ar,$('field').value).children)
}
async function answer(ok,hard=false,wrong=null){
 if(m==='ink'||reviewDialog||locked||!s||!started)return
 const elapsed=revealedMs??(performance.now()-started)
 const expired=s.timed&&elapsed>=s.limit
 if(ink?.active()&&!expired)return
 locked=true;clearTimeout(timeout);clearInterval(clock)
 const ms=expired?s.limit:Math.round(elapsed)
 if(expired){
 ok=false;hard=false;wrong=null
 $('seconds').textContent='0 秒'
 ink?.finishStroke()
 if($('field')){
 $('field').classList.remove('hiddenText')
 $('slots').replaceChildren(...spellingDiff(x.ar,$('field').value).children)
 }
 }
 if(s.timed)paintTimer(s.limit-ms)
 const e={id:uid(),device,seq:get('seq',0)+1,time:Date.now(),item:x.id,version:1,mode:m,skill:skill(m),round:s.id,reason:expired?'timeout':reason,repeat:s.used.includes(x.id),hint:assisted||m==='copy',layout:prefs.layout,ok,hard,wrong,ms}
 put('seq',e.seq)
 $('guide')?.replaceChildren();$('skip').style.display='none'
 // Keep replay controls usable when the writing or choice task is locked.
 if(x.type!=='letter')$('task').before($('sound'))
 $('task').querySelectorAll('button,input').forEach(el=>el.disabled=true)
 $('feedback').innerHTML='<div class="feedback '+(ok?'good':$('field')?'miss':'bad')+'">'+(ok?'✓ 正确':expired?'超时 · 正确答案':'正确答案')+'　'+ar(x.ar)+(m==='toCy'?'　'+x.cy:aux(x))+meaning(x)+'</div>'
 if($('writeActions'))$('writeActions').hidden=true
 if($('paper'))$('paper').inert=true
 if($('question').querySelector('.meaning'))$('question').querySelector('.meaning').remove()
 if(x.type!=='letter'&&!answerPlayback)answerSound()
 if(ok&&prefs.effect)playEffect()
 if(!await saveSubmission(e))return
 const autoListen=ok&&prefs.auto&&m==='listen'
 if(ok&&prefs.auto&&(['letter','hearLetter'].includes(m)||autoListen&&!prefs.answerAudio)){
 const wait=Number.isFinite(speaker.duration)&&!speaker.paused?(speaker.duration-speaker.currentTime)*1000:0
 timeout=setTimeout(next,Math.max(x.type==='letter'?250:1500,Math.min(2500,wait)))
 }
 else $('feedback').insertAdjacentHTML('beforeend',btn('下一题','next()','primary'))
 if(answerPlayback){
 $('feedback').append(answerPlayback.host)
 answerPlayback.advance=!isWriting(m)&&(silent(m)||autoListen)
 if(answerPlayback.finished)advanceAfterAudio(answerPlayback)
 }
 if($('feedback').getBoundingClientRect().bottom>innerHeight)$('feedback').scrollIntoView({block:'nearest'})
}
function advanceAfterAudio(playback){
 if(!playback.advance||answerPlayback!==playback||!playback.host.isConnected||reviewDialog||document.hidden||!locked||s?.saving)return
 clearTimeout(timeout)
 timeout=setTimeout(()=>{
 if(answerPlayback===playback&&playback.host.isConnected&&!reviewDialog&&!document.hidden&&speaker.ended)next()
 },550)
}
function answerSound(){
 const host=$('sound'),item=x
 const playback=answerPlayback={host,advance:false,finished:false}
 silence()
 host.replaceChildren()
 host.hidden=false
 function manual(){
 const play=document.createElement('button')
 play.textContent='播放发音'
 play.onclick=async()=>{
 if(!await pronounce(item,host,true)&&host.isConnected&&!host.querySelector('button'))manual()
 }
 host.prepend(play)
 }
 if(!prefs.answerAudio||!loading&&!canHear(item)){
 manual()
 return
 }
 const ended=()=>{
 playback.finished=true
 advanceAfterAudio(playback)
 }
 pronounce(item,host,true,false,speaker,ended).then(ok=>{
 if(!ok&&host.isConnected&&!host.querySelector('button'))manual()
 })
}
async function summary(){
 stop();locked=true
 const id=s.id,total=s.n,first=s.historyStart||0
 const {mode,target,pos,count,scope}=s
 put('retry.'+s.mode,s.retry.map(r=>({...r,at:Math.max(0,r.at-s.n)})))
 put('round',null);s=null
 if(mode==='ink'){
 page(header('本组完成')+'<section class="center"><h2>临摹完成 · '+total+' 题</h2></section>'+(total>first?btn('回看本组范字','','reviewRound'):'')+btn('再来一组','','primary')+nav(0),'summaryPage')
 }else{
 const all=(await transact(store=>store.index('round').getAll(id))).filter(e=>!e.item.startsWith('sentence-')),a=all.filter(e=>!e.repeat)
 const breakdown=[...new Set(all.map(e=>e.mode))].map(k=>{
 const results=all.filter(e=>e.mode===k)
 return '<p>'+names[k]+' · '+results.length+' 题 · '+pct(results)+'</p>'
 }).join('')
 const ms=median(a.filter(e=>e.ok).map(e=>e.ms))
 const pairs={}
 for(const e of a)if(e.wrong){let k=e.item+'/'+e.wrong;pairs[k]=(pairs[k]||0)+1}
 page(header('本组完成')+statsRow([[a.length,'首次作答'],[pct(a),'首次正确率'],[ms?(ms/1000).toFixed(1)+'s':'—','正确中位用时']])+'<section><h3>易混淆</h3>'+(Object.entries(pairs).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>'<p>'+k.split('/').map(i=>ar(records.get(i)?.ar||'—')).join(' / ')+'　'+n+' 次</p>').join('')||'数据不足')+'</section>'+(breakdown?'<details><summary>各题型正确率（含复习）</summary>'+breakdown+'</details>':'')+(total>first?btn('回看本组答题','', 'reviewRound'):'')+btn('再来一组','','primary')+nav(0),'summaryPage')
 }
 root.querySelector('.primary').onclick=()=>start(mode,target,pos,count,scope)
 if(total>first)root.querySelector('.reviewRound').onclick=()=>openHistory(id,total,first)
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&reviewDialog){reviewDialog.dispatchEvent(new Event('suspend'));return}
 if(document.hidden&&s&&s.timed&&!locked){
 if(ink?.dirty()){
 ink.finishStroke()
 if(started){s.elapsed=revealedMs??(performance.now()-started);started=0;save()}
 }else pause()
 }else if(!document.hidden&&ink?.dirty()&&s?.timed&&!started&&!locked){
 started=performance.now()-(s.elapsed||0);s.elapsed=0
 }
 else if(!document.hidden){sync();loadAudio()}
 if(document.hidden){
 speaker.pause()
 if(locked&&s&&!s.saving){
 clearTimeout(timeout)
 if(!$('feedback').querySelector('.primary'))$('feedback').insertAdjacentHTML('beforeend',btn('下一题','next()','primary'))
 }
 }
})
addEventListener('beforeunload',e=>{if(ink?.dirty()&&!locked){e.preventDefault();e.returnValue=''}})
initialize().then(()=>{home();sync();loadAudio()}).catch(()=>{root.textContent='无法打开本机学习记录，请允许此页面使用浏览器存储。'})
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})
