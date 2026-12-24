const $=id=>document.getElementById(id),root=$('app')
const paths={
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
const ar=s=>'<bdi class="ar" dir="rtl" lang="kk-Arab">'+s+'</bdi>'
const btn=(s,f,c='')=>'<button class="'+c+'" onclick="'+f+'">'+s+'</button>'
const aux=x=>'<small>'+(prefs.cy?x.cy:'')+' '+(prefs.la&&x.la?x.la:'')+'</small>'
const nav=i=>'<nav>'+['首页','字母表','进度','设置'].map((s,j)=>btn(icon(['home','book','stats','settings'][j])+s,['home()','alphabet()','stats()','settings()'][j],i===j?'active':'')).join('')+'</nav>'
const header=(s,f='home()',r='')=>'<header><button aria-label="返回" class="flat" onclick="'+f+'">'+icon('back')+'</button><h3>'+s+'</h3><span>'+r+'</span></header>'
const pct=a=>a.length?Math.round(a.filter(e=>e.ok).length/a.length*100)+'%':'—'
const statsRow=a=>'<div class="stats">'+a.map(([v,l])=>'<div><strong>'+v+'</strong><small>'+l+'</small></div>').join('')+'</div>'
const toggle=(k,l)=>'<label>'+l+'<input type="checkbox" '+(prefs[k]?'checked':'')+' onchange="setPref(\''+k+'\',this.checked)"></label>'
const select=(k,l,a,v)=>'<label>'+l+'<select id="'+k+'">'+a.map(([id,n])=>'<option value="'+id+'" '+(String(id)===String(v)?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'
function setPref(k,v){prefs[k]=v;put('prefs',prefs)}
let s,x,m,reason,started,locked,timeout,clock,ink,assisted=false
function page(html){silence();root.classList.toggle('dashboard',html.includes('class="hero"'));root.innerHTML=html;scrollTo(0,0)}
function stop(){
 silence()
 clearTimeout(timeout);clearInterval(clock);ink?.destroy();ink=null
}
function home(){
 stop();s=null
 const saved=get('round'),cs=[...cards.values()],today=recent.filter(e=>!e.hint&&new Date(e.time).toDateString()===new Date().toDateString()&&e.skill==='recognition'&&!e.repeat)
 page('<header><h1>Töte</h1><button class="flat" aria-label="设置" onclick="settings()">'+icon('settings')+'</button></header><small>今日学习</small>'+
 statsRow([[cs.length?cs.filter(c=>c.due<=Date.now()).length:'—','待复习'],[cs.length?cs.filter(c=>c.weak).length:'—','薄弱项目'],[pct(today),'识别准确率']])+
 '<div class="hero"><h2>自适应训练</h2><p>'+(saved?'已完成 '+saved.n+' 题 · '+names[saved.mode]:'根据掌握情况自动安排下一组练习')+'</p>'+btn(saved?'继续练习':'开始练习',saved?'resume()':"start('mix')")+'</div><div class="tiles">'+
 [['letter','字母识别','字形及连写',"start('letter')"],['book','单词拼读','组合及拆字',"start('copy')"],['pen','手写练习','Apple Pencil',"start('ink')"],['time','限时挑战','60 秒识别',"start('time')"],['read','短句阅读','连续阅读',"start('sentence')"],['review','专项复习','听写及方向练习','special()']].map(([i,t,l,f])=>btn(icon(i)+'<h3>'+t+'</h3><small>'+l+'</small>',f)).join('')+'</div>'+nav(0))
}
// Replace discontinued vocabulary questions in saved sessions without losing results.
const previous=get('round')
if(previous){
 for(const k of ['mode','actual'])if(previous[k]==='meaning')previous[k]='join'
 put('round',previous)
}
const counts=[[10,'10 题'],[30,'30 题'],[60,'60 题'],[0,'无限']]
function settings(){
 page(header('设置')+toggle('cy','西里尔文')+toggle('la','2021 拉丁转写')+toggle('auto','选择正确后自动继续')+toggle('live','显示实时连写')+toggle('hints','英文键位提示')+toggle('pen','仅触控笔落墨')+select('count','每组题数',counts,prefs.count)+select('layout','输入方式',[[0,'拼音对照'],[1,'通用试排 · 待核验'],[2,'系统输入法']],prefs.layout)+
 accountPanel()+voicePanel()+'<section>'+btn('重置学习进度','resetDialog()','bad')+'</section><small>Töte 1.0 · '+(fsrsEngine?'FSRS 5.3.3':'基础间隔复习')+'</small>'+nav(3))
 showAccount();showConfig()
 for(const k of ['layout','count'])$(k).onchange=e=>setPref(k,+e.target.value)
}
function playExample(i){silence();pronounce(words[i],$('sound'),true)}
function alphabet(i=0){
 const l=letters[i]
 page(header('字母表')+'<section class="center"><h2>'+ar(l.ar)+'</h2><div class="sound" id="sound"></div>'+aux(l)+'<div dir="rtl">'+forms(l.ar).map(ar).join('　')+'</div>'+words.filter(w=>w.ar.includes(l.ar)).slice(0,2).map(w=>btn(ar(w.ar),'playExample('+words.indexOf(w)+')','flat')).join('　')+'</section>'+'<section class="alphabet">'+letters.map((l,j)=>btn(ar(l.ar),'alphabet('+j+')',j===i?'good':'')).join('')+'</section><p>'+ar(mark)+'　词级软音标记，单独核对。</p>'+nav(1))
 pronounce(l,$('sound'))
}
const auditory=mode=>['listen','dictate','hearLetter'].includes(mode)
const names={dictate:'听写单词',hearLetter:'听音选字母',listen:'听音选词',mix:'自适应训练',letter:'字母识别',join:'拆字选连写',copy:'快速拆字',flash:'闪现默打',read:'整词直读',ink:'临摹手写',blind:'观察后默写',sentence:'短句阅读',transfer:'新句测试',toCy:'托特文 → 西里尔文',fromCy:'西里尔文 → 托特文',spell:'西里尔文默写',weak:'薄弱项',time:'限时挑战'}
function special(){
 page(header('专项复习')+'<section class="presets">'+['dictate','hearLetter','toCy'].map(k=>btn(names[k],"start('"+k+"',-1,-1,+$('count').value)")).join('')+'</section><h3>自选训练</h3>'+select('mode','训练类型',Object.entries(names),'join')+select('target','目标字母',[[-1,'全部'],...letters.map((l,i)=>[i,l.ar])],-1)+select('pos','连接形（字母题）',[[-1,'随机'],[0,'独立'],[1,'末形'],[2,'首形'],[3,'中形']],-1)+select('count','题数',counts,prefs.count)+'<section>'+btn('开始练习',"start($('mode').value,+$('target').value,+$('pos').value,+$('count').value)",'primary')+'</section><small>双向及西里尔文默写仅在本次专项显示题目所需文字。</small>')
}
function stats(){
 page(header('学习进度')+'<small>最近 '+recent.length+' 次作答 · '+statusText+'</small>'+['recognition','recall','copy','reading','trace','handwriting'].map((k,i)=>{
 const a=recent.filter(e=>e.skill===k&&!e.repeat),ms=median(a.filter(e=>e.ok).map(e=>e.ms))
 return '<div class="section"><h3>'+['识别','独立再现','照打','阅读自评','临摹自评','手写回忆'][i]+'</h3><small>'+(a.length?a.length+' 题 · '+pct(a)+' · 正确中位用时 '+(ms?(ms/1000).toFixed(1)+' 秒':'—'):'数据不足')+'</small></div>'
 }).join('')+'<section>'+btn('再练薄弱项',"start('weak')",'primary')+'</section>'+nav(2))
}
function pool(mode){
 let a=mode==='letter'?letters:mode==='sentence'?sentences.filter((y,i)=>i<10||seen.has(y.id)):mode==='transfer'?sentences.slice(10).filter(y=>!seen.has(y.id)):words
 if(auditory(mode))a=(mode==='hearLetter'?letters:words).filter(y=>speech.configured||available.has(y.id))
 if(mode==='weak')a=[...records.values()].filter(y=>[...cards].some(([k,c])=>k.startsWith(y.id+'/')&&c.weak))
 if(s.target>=0)a=a.filter(y=>y.ar.includes(letters[s.target].ar))
 if(['letter','hearLetter'].includes(mode)&&s.pos>=0)a=a.filter(y=>forms(y.ar)[s.pos])
 return a
}
async function start(mode,target=-1,pos=-1,count=prefs.count){
 if(auditory(mode)){
 const pageNode=root.firstChild
 if(loading)await loading
 if(!pageNode.isConnected)return
 if(!speech.configured&&!(mode==='hearLetter'?letters:words).some(y=>available.has(y.id))){
 if(confirm('听力训练需要语音服务，是否前往设置连接账户并配置 Azure？')){settings();$('accountPanel').scrollIntoView()}
 return
 }
 }
 if(get('round')&&!confirm('结束暂停的练习并开始新一组？已提交记录会保留。'))return
 s={id:uid(),mode,target,pos,count:mode==='time'?0:count,n:0,used:[],retry:get('retry.'+mode,[]),left:60000}
 if(!pool(mode).length){s=null;return alert('当前没有符合条件的材料。')}
 next()
}
function resume(){s=get('round');next()}
function save(){put('round',s)}
function pause(){
 if(!s||s.saving||ink?.active()||ink?.dirty()&&!locked&&!confirm('退出会清空本题笔迹。继续吗？'))return
 if(!locked&&started){s.elapsed=performance.now()-started;if(s.mode==='time')s.left=Math.max(0,s.left-s.elapsed)}
 save();home()
}
async function next(){
 stop();locked=false;started=0;assisted=!!s?.helped
 if(!s)return
 if(auditory(s.mode)&&!speech.configured&&!available.size){
 if(loading)await loading
 if(!s)return
 if(!speech.configured&&!available.size){home();return alert('请先连接账户并加载发音，再继续听力练习。')}
 }
 if((s.count&&s.n>=s.count)||s.left<=0||!pool(s.mode).length)return summary()
 let mode=s.mode
 if(mode==='mix'&&s.target>=0)mode='letter'
 if(mode==='mix')mode=['letter','letter','join','copy','letter','join','read','copy','flash','sentence'][s.n%10]
 if(mode==='time')mode='join'
 if(s.current){x=records.get(s.current);m=s.actual;reason=s.reason}
 else{
 if(!pool(mode).length)mode=s.mode==='mix'?'join':mode
 ;[x,reason]=selectItem(pool(mode),mode,s)
 m=mode==='weak'?(x.type==='letter'?'letter':x.type==='sentence'?'sentence':'join'):mode
 Object.assign(s,{current:x.id,actual:m,reason});save()
 }
 page(header(names[m],'pause()',s.mode==='time'?'<span id="seconds"></span>':(s.n+1)+' / '+(s.count||'∞'))+(s.count?'<progress max="'+s.count+'" value="'+s.n+'"></progress>':'')+'<div class="sound" id="sound"></div><div id="task"></div><div id="feedback" aria-live="polite"></div><div id="guide" class="center"></div><div class="row" id="skip">'+btn('暂停','pause()','flat')+btn('跳过','skip()','flat')+'</div>')
 const task=$('task'),prompt=t=>'<div class="prompt" id="question">'+t+'</div>'
 if(['copy','flash','spell','dictate'].includes(m)){
 task.innerHTML=prompt(m==='dictate'?'听写单词':m==='spell'?x.cy:ar(x.ar))+keyboard()
 bindKeys()
 if(m==='flash'){frozen(true);timeout=setTimeout(()=>{hide();frozen(false);started=performance.now();$('field').focus()},1350)}
 }else if(['read','sentence','transfer'].includes(m)){
 task.innerHTML=prompt(ar(x.ar))+btn('轻触核对','reveal()','primary')
 }else if(['ink','blind'].includes(m)){
 if(!window.makeInk)await new Promise((ok,fail)=>{let script=document.createElement('script');script.src='ink.js';script.onload=ok;script.onerror=fail;document.head.append(script)})
 if(!task.isConnected)return
 task.innerHTML='<section class="writing"><div class="reference">'+prompt(ar(x.ar)+aux(x))+'<div class="slots" dir="rtl" id="parts">'+parse(x.ar).map(ar).join(' ')+'</div></div><div id="paper"></div><div id="writeActions">'+(m==='blind'?btn('核对默写','reveal()','primary'):writingActions())+'</div></section>'
 ink=makeInk($('paper'),x.ar,m==='blind')
 if(m==='blind'){task.querySelector('.primary').disabled=true;$('paper').inert=true;timeout=setTimeout(()=>{hide();$('paper').inert=false;task.querySelector('.primary').disabled=false},1800)}
 }else{
 let fs=forms(x.ar)
 let q=auditory(m)?'':m==='join'?'<div class="slots" dir="rtl">'+parse(x.ar).map(c=>'<span>'+ar(c)+'</span>').join('')+'</div>':m==='letter'?ar(s.pos>=0?fs[s.pos]:shuffle(fs.slice(1))[0]):m==='fromCy'?x.cy:ar(x.ar)
 const {options,labels}=choiceSet(x,m,s.pos)
 const instruction={hearLetter:'听发音，选出对应的字母',letter:'选出同一个字母的独立形',join:'从右向左看，选出连写相同的词',listen:'听发音，选出对应的词',toCy:'选出对应的西里尔拼写',fromCy:'选出对应的托特文拼写'}
 task.innerHTML='<small class="center">'+instruction[m]+'</small>'+prompt(q)+'<div class="grid">'+options.map((y,i)=>btn(m==='toCy'?'<bdi>'+labels[i]+'</bdi>':ar(labels[i]),'choose('+i+')')).join('')+'</div><section class="center">'+btn('不知道','answer(false)','flat')+'</section>'
 window.choose=i=>{if(locked||performance.now()-started<160)return
 task.querySelectorAll('.grid button').forEach((el,j)=>{if(options[j]===x)el.classList.add('good');else if(j===i)el.classList.add('bad')})
 answer(options[i]===x,false,options[i]===x?null:options[i].id)}
 }
 if(!auditory(m)&&!['blind','transfer','ink'].includes(m)){
 $('guide').innerHTML=btn('看字形提示','showGuide()','flat')
 }
 if(auditory(m)){
 frozen(true);$('question').textContent='请听发音'
 if(!await pronounce(x,$('sound'),true,true)){
 if(task.isConnected){$('question').innerHTML=btn('重试发音','next()')+btn('语音设置','pause();settings()')}
 return
 }
 if(!task.isConnected)return
 $('question').textContent=m==='dictate'?'听音后直接输入':'';if(m!=='dictate')$('question').hidden=true
 frozen(false);if(m==='dictate')$('field').focus()
 }else pronounce(x,$('sound'))
 started=performance.now()-(s.elapsed||0);s.elapsed=0
 if(s.mode==='time'){
 started=performance.now()
 clock=setInterval(()=>{let ms=s.left-performance.now()+started;$('seconds').textContent=Math.ceil(ms/1000)+' 秒';if(ms<=0)summary()},100)
 }
}
function showGuide(){
 if(locked)return
 assisted=true;s.helped=true;save()
 const example=x.type==='letter'?forms(x.ar):parse(x.ar).filter(c=>c!=='.')
 $('guide').innerHTML='<small>从右向左对照 · 本题记作提示练习</small>'+ar(x.ar)+'<div dir="rtl" class="slots">'+example.map(c=>'<span>'+ar(c)+'</span>').join('')+'</div>'
}
function frozen(v){$('task').querySelectorAll('button,input').forEach(el=>el.disabled=v)}
function hide(){$('question').textContent='凭记忆写出';if($('parts'))$('parts').replaceChildren()}
function skip(){if(!s||locked||ink?.active()||ink?.dirty()&&!confirm('跳过将清空本题笔迹。'))return;s.last=x.id;s.current=null;s.elapsed=0;s.helped=false;next()}
function writingActions(){
 return '<small>自评后进入下一题</small><div class="tools">'+btn('需再练 · 下一题','answer(false)')+btn('写对了 · 下一题','answer(true)','primary')+'</div>'
}
function reveal(){
 clearTimeout(timeout)
 $('question').innerHTML=ar(x.ar)+aux(x)+'<div dir="rtl" class="slots">'+parse(x.ar).map(ar).join(' ')+'</div>'
 if($('writeActions')){$('writeActions').innerHTML=writingActions();return}
 $('task').querySelector('.primary').outerHTML='<div class="tools">'+btn('直接读出','answer(true)')+btn('拼读后读出','answer(true,true)')+btn('没读出','answer(false)')+'</div><small>自评结果</small>'
}
const physical='qwertyuiopasdfghjklzxcvbnm'
function keyboard(){
 let k=0
 return '<div class="slots" dir="rtl" id="slots"></div><input class="field '+(prefs.live?'':'hiddenText')+'" id="field" dir="rtl" inputmode="'+(prefs.layout===2?'text':'none')+'" autocapitalize="off" autocomplete="off" spellcheck="false" autocorrect="off" aria-label="输入托特文"><div id="keys">'+(prefs.layout===2?'':(prefs.layout?general:phonetic).map(row=>'<div class="keys">'+[...row].map(c=>{const key=physical[k++]||'';return btn(ar(c)+(prefs.hints?'<small>'+key.toUpperCase()+'</small>':''),"typeKey('"+c+"')")}).join('')+'</div>').join(''))+'<div class="tools">'+btn('清空',"typeKey('*')")+btn('退格',"typeKey('')")+btn('提交','check()','primary')+'</div></div>'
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
 if(c==='*')f.value=''
 else f.setRangeText(c,c||i!==j?i:Math.max(i-1,0),j,'end')
 f.focus({preventScroll:true});slots()
}
function bindKeys(){
 let f=$('field')
 $('keys').onpointerdown=e=>{if(e.target.closest('button'))e.preventDefault()}
 f.oninput=slots
 f.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.isComposing||locked)return
 let i=physical.indexOf(e.code.slice(3).toLowerCase())
 if(e.key==='Enter'){e.preventDefault();check()}
 else if(prefs.layout!==2&&e.code.startsWith('Key')&&i>=0){e.preventDefault();typeKey((prefs.layout?general:phonetic).join('')[i])}
 }
 f.focus();slots()
}
function check(){
 if(locked)return
 const d=align(x.ar,$('field').value)
 answer(d.every(([a,b])=>a===b))
 $('field').classList.remove('hiddenText')
 $('slots').replaceChildren()
 for(const [a,b] of d){
 let el=document.createElement('span')
 el.className=a===b?'ar':'bad'
 el.textContent=a===b?a:!a?'多 '+b:!b?'漏 '+a:b+' 应为 '+a
 $('slots').append(el)
 }
}
async function answer(ok,hard=false,wrong=null){
 if(locked||!s||ink?.active()||!started)return
 locked=true;clearTimeout(timeout);clearInterval(clock)
 const ms=Math.round(performance.now()-started)
 const e={id:uid(),device,seq:get('seq',0)+1,time:Date.now(),item:x.id,version:1,mode:m,skill:skill(m),round:s.id,reason,repeat:s.used.includes(x.id),hint:assisted||['copy','ink'].includes(m),layout:prefs.layout,ok,hard,wrong,ms}
 put('seq',e.seq)
 $('guide').replaceChildren();$('skip').style.display='none'
 $('task').querySelectorAll('button,input').forEach(el=>el.disabled=true)
 $('feedback').innerHTML='<div class="feedback '+(ok?'good':'bad')+'">'+(ok?'✓ 正确':'正确答案')+'　'+ar(x.ar)+(m==='toCy'?'　'+x.cy:aux(x))+'</div>'
 s.saving=true
 try{await transact(store=>store.add({...e,pending:1}))}catch{s.saving=false;alert('本机保存失败，请检查可用空间。');locked=false;return next()}
 if(!s||s.id!==e.round)return
 s.saving=false
 if(s.mode==='time')s.left-=ms
 s.n++;s.last=x.id;s.current=null;s.elapsed=0;s.helped=false
 s.used=[...s.used.filter(id=>id!==x.id),x.id].slice(-100)
 if(!ok&&reason!=='retry')for(const gap of [3,11])s.retry.push({id:x.id,at:s.n+gap})
 save()
 appendEvents([e])
 sync()
 if(!s||s.id!==e.round)return
 if(['ink','blind'].includes(m)){next();return}
 if(ok&&prefs.auto&&['letter','join','toCy','fromCy','hearLetter','listen'].includes(m)){
 const wait=Number.isFinite(speaker.duration)&&!speaker.paused?(speaker.duration-speaker.currentTime)*1000:0
 timeout=setTimeout(next,Math.max(250,Math.min(2500,wait)))
 }
 else $('feedback').innerHTML+=btn('继续','next()','primary')
 if(!ok||!prefs.auto||!['letter','join','toCy','fromCy','hearLetter','listen'].includes(m))$('feedback').scrollIntoView({block:'nearest'})
}
async function summary(){
 stop();locked=true
 const id=s.id
 put('retry.'+s.mode,s.retry.map(r=>({...r,at:Math.max(0,r.at-s.n)})))
 put('round',null);s=null
 const a=(await transact(store=>store.index('round').getAll(id))).filter(e=>!e.repeat)
 const ms=median(a.filter(e=>e.ok).map(e=>e.ms))
 const pairs={}
 for(const e of a)if(e.wrong){let k=e.item+'/'+e.wrong;pairs[k]=(pairs[k]||0)+1}
 page(header('本组完成')+statsRow([[a.length,'首次作答'],[pct(a),'首次正确率'],[ms?(ms/1000).toFixed(1)+'s':'—','正确中位用时']])+'<section><h3>易混淆</h3>'+(Object.entries(pairs).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>'<p>'+k.split('/').map(i=>ar(records.get(i).ar)).join(' / ')+'　'+n+' 次</p>').join('')||'数据不足')+'</section>'+btn('再练薄弱项',"start('weak')",'primary')+nav(0))
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&s&&s.mode==='time'&&!locked)pause()
 else if(!document.hidden){sync();loadAudio()}
 if(document.hidden)speaker.pause()
})
addEventListener('beforeunload',e=>{if(ink?.dirty()&&!locked){e.preventDefault();e.returnValue=''}})
initialize().then(()=>{home();sync();loadAudio()}).catch(()=>{root.textContent='无法打开本机学习记录，请允许此页面使用浏览器存储。'})
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js')
