// A read-only local history. Snapshots never enter the sync payload or include ink.
let choiceView=null,reviewDialog=null
function rememberAnswer(e){
 if(!e)return {item:x.id,mode:'ink',typed:null,ok:null}
 const typed=$('field')
 return {item:x.id,mode:m,expired:e.reason==='timeout',ok:e.ok,hard:e.hard,wrong:e.wrong,
  typed:typed?typed.value:null,choice:choiceView}
}
function previousButton(){
 return s.n>(s.historyStart||0)?btn('上一题','reviewPrevious()','flat previous'):''
}
function reviewPrevious(){
 if(!s||s.saving||ink?.active())return
 const total=s.n-(locked?1:0)
 if(total>(s.historyStart||0))openHistory(s.id,total,s.historyStart||0)
}
function openHistory(round,total,first=0){
 if(reviewDialog||total<=first)return
 const modal=document.createElement('dialog'),began=performance.now(),current=s
 const playback=new Audio()
 const wasPlaying=!speaker.paused
 speaker.pause()
 if(locked&&current){
 clearTimeout(timeout)
 if(!$('feedback').querySelector('button'))$('feedback').insertAdjacentHTML('beforeend',btn('继续','next()','primary'))
 }
 const input=$('field')
 input?.blur()
 reviewDialog=modal
 modal.className='history'
 modal.addEventListener('suspend',()=>playback.pause())
 document.body.append(modal)
 let position=total
 modal.onclose=()=>{
 playback.pause();modal.remove()
 if(reviewDialog!==modal)return
 reviewDialog=null
 if(current&&s===current){
 if(!locked&&started)started+=performance.now()-began
 if(wasPlaying&&!document.hidden)speaker.play().catch(()=>{})
 if(input?.isConnected&&!input.disabled)input.focus({preventScroll:true})
 }
 }
 async function show(index){
 position=index;playback.pause()
 modal.replaceChildren()
 const entry=await transact((store,reviews)=>reviews.get([round,index]),true)
 if(!modal.open||position!==index)return
 const item=records.get(entry?.item)
 if(!item){modal.textContent='本题没有本机回看记录。';modal.append(closeButton());return}
 const {mode,choice,typed,ok}=entry
 const content=document.createElement('section')
 content.className='past'
 const trace=mode==='ink'&&ok===null
 content.innerHTML='<header><small>第 '+index+' 题 · '+names[mode]+'</small>'+(trace?'<strong>临摹 · 不计分</strong>':'<strong class="'+(ok?'yes':'no')+'">'+(ok?'✓ 正确':entry.expired?'超时':'× 错误')+'</strong>')+'</header>'
 if(choice){
 const prompt=document.createElement('div')
 prompt.className='prompt'
 if(mode==='join')prompt.innerHTML='<div class="slots" dir="rtl">'+parse(item.ar).map(ar).join('')+'</div>'
 else if(mode==='fromZh')prompt.textContent=item.zh
 else if(mode==='fromCy')prompt.textContent=item.cy
 else if(!auditory(mode))prompt.innerHTML=ar(mode==='letter'?forms(item.ar)[choice.form]:item.ar)
 if(prompt.childNodes.length)content.append(prompt)
 const grid=document.createElement('div')
 grid.className='grid'
 for(const opt of choice.options){
 const el=document.createElement('div'),target=records.get(opt.id)
 const correct=opt.id===entry.item,picked=opt.id===(ok?entry.item:entry.wrong)
 el.className='pastOption '+(correct?'good':picked?'bad':'')
 el.innerHTML=(mode==='toZh'||mode==='toCy'?'<bdi>'+escapeHTML(mode==='toZh'?target.zh:target.cy)+'</bdi>':ar(mode==='hearLetter'?forms(target.ar)[opt.form]:target.ar))+
 '<small>'+(picked?'你的选择 ':'')+(correct?'✓ 正确答案':picked?'×':'')+'</small>'
 grid.append(el)
 }
 content.append(grid)
 if(!entry.expired&&!ok&&!entry.wrong)content.insertAdjacentHTML('beforeend','<small>你的回答 · 不知道</small>')
 }else if(typed!==null){
 content.insertAdjacentHTML('beforeend','<small>你的拼写</small>')
 const response=document.createElement('bdi')
 response.className='ar';response.dir='rtl';response.textContent=typed||'未输入'
 content.append(response)
 if(!ok)content.append(spellingDiff(item.ar,typed))
 }else if(!trace&&!entry.expired){
 const written=isWriting(mode)
 content.insertAdjacentHTML('beforeend','<small>你的自评 · '+(written?(ok?'写对了':'需再练'):(ok?(entry.hard?'拼读后读出':'直接读出'):'没读出'))+'</small>')
 }
 if(!choice||auditory(mode)||mode==='letter'){
 content.insertAdjacentHTML('beforeend','<div class="pastKey"><small>'+(trace?'范字':'正确答案')+'</small>'+ar(item.ar)+aux(item)+'</div>')
 }
 content.insertAdjacentHTML('beforeend',meaning(item))
 if(canHear(item)){
 const audioHost=document.createElement('div'),listen=document.createElement('button')
 audioHost.className='sound';listen.textContent='重听本题'
 listen.onclick=()=>pronounce(item,audioHost,true,false,playback)
 audioHost.append(listen);content.append(audioHost)
 }
 const controls=document.createElement('div')
 controls.className='tools'
 for(const [text,step] of [['上一题',-1],['下一题',1]]){
 const b=document.createElement('button');b.textContent=text
 b.disabled=index+step<=first||index+step>total
 b.onclick=()=>show(index+step);controls.append(b)
 }
 modal.replaceChildren(content,controls,closeButton())
 modal.scrollTop=0
 }
 function closeButton(){
 const b=document.createElement('button');b.className='primary'
 b.textContent=current?'返回当前题':'返回总结'
 b.onclick=()=>modal.close()
 return b
 }
 modal.showModal();show(total)
}
function spellingDiff(expected,actual){
 const box=document.createElement('div')
 box.dir='rtl';box.className='slots'
 for(const [a,b] of align(expected,actual)){
 if(!a)continue
 const el=document.createElement(a===mark?'em':'span')
 el.className=a===b?'ar':'ar correction'
 el.textContent=a
 box.append(el)
 }
 return box
}
