window.makeInk=function(host,word,blind){
 host.className='paper'
 host.innerHTML='<div class="tools">'+['笔','橡皮','撤销','重做','清空'].map(t=>'<button>'+t+'</button>').join('')+'</div><details><summary>笔触设置</summary><div class="strokeOptions">'+toggle('pen','仅触控笔')+'<label>粗细<input type="range" min="1" max="8" value="'+prefs.width+'" oninput="setPref(\'width\',+this.value)"></label><label>平滑<input type="range" min="0" max="65" value="'+prefs.smooth+'" oninput="setPref(\'smooth\',+this.value)"></label></div></details><div class="inkSurface"><canvas></canvas><canvas style="position:absolute;inset:0"></canvas></div>'
 const [base,c]=host.querySelectorAll('canvas'),paper=base.getContext('2d'),g=c.getContext('2d')
 const buttons=host.querySelectorAll('button')
 const W=720,H=682,top=32
 let history=[],redo=[],erase=false,active=null,last=null,rect,previousWidth=0
 function resize(){
 if(previousWidth===c.clientWidth&&previousWidth)return
 previousWidth=c.clientWidth
 const scale=Math.min(2.4,Math.max(1,c.clientWidth*devicePixelRatio/W))
 for(const el of [base,c]){el.width=Math.round(W*scale);el.height=Math.round(H*scale);el.getContext('2d').setTransform(el.width/W,0,0,el.height/H,0,0)}
 paper.direction='rtl';paper.textAlign='center'
 paper.strokeStyle='#ddd'
 if(word===null){
 // Dictation must not reveal the length or presence of a soft vowel mark.
 paper.strokeRect(20,top+8,680,120)
 }else{
 const parts=cells(word),right=word.startsWith(mark)?650:700,w=(right-20)/parts.length
 if(!blind&&right<700){paper.fillStyle='#777';paper.font='72px Tahoma,Arial';paper.fillText(mark,674,top+100)}
 for(let i=0;i<parts.length;i++){
 paper.strokeRect(right-w*(i+1),top+8,w,120)
 if(!blind){paper.fillStyle='#ccc';paper.font='55px Tahoma,Arial';paper.fillText(parts[i],right-w*(i+.5),top+91)}
 }
 }
 for(const baseline of [250,410,570]){
 const y=top+baseline
 for(const dy of [-90,-44,0,48]){
 paper.strokeStyle=dy?'#d9d9d2':'#a6a6a0';paper.lineWidth=dy?1:1.6;paper.setLineDash(dy===-44?[7,7]:[])
 paper.beginPath();paper.moveTo(20,y+dy);paper.lineTo(700,y+dy);paper.stroke()
 }
 if(!blind&&baseline!==570){
 let size=72
 paper.font=size+'px Tahoma,Arial'
 while(paper.measureText(word).width>285&&size>36)paper.font=(--size)+'px Tahoma,Arial'
 paper.fillStyle=baseline===250?'#244b42':'#dcddd5';paper.fillText(word,535,y)
 if(baseline===250){paper.fillStyle='#d5d8d1';paper.fillText(word,190,y)}
 }
 }
 repaint()
 }
 function paint(line,p){
 let [x,y,pressure]=p
 const f=last&&!p[4]?line.smooth:0
 x=x*(1-f)+(last?.x||0)*f;y=y*(1-f)+(last?.y||0)*f
 const width=line.erase?32:line.width*(.7+pressure*.65)
 g.globalCompositeOperation=line.erase?'destination-out':'source-over'
 g.strokeStyle='#152e28';g.lineCap='round';g.lineWidth=width
 if(last){
 g.beginPath();g.moveTo(last.x,last.y);g.lineTo(x,y);g.stroke()
 }else{
 g.fillStyle=g.strokeStyle;g.beginPath();g.arc(x,y,width/2,0,Math.PI*2);g.fill()
 }
 last={x,y}
 }
 function repaint(){
 g.clearRect(0,0,W,H)
 for(const line of history){
 last=null
 if(line.clear)g.clearRect(0,0,W,H)
 else line.points.forEach(p=>paint(line,p))
 }
 }
 function controls(){
 buttons[0].setAttribute('aria-pressed',String(!erase))
 buttons[1].setAttribute('aria-pressed',String(erase))
 buttons[2].disabled=!history.length
 buttons[3].disabled=!redo.length
 buttons[4].disabled=!history.length||!!history.at(-1)?.clear
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
 if(active||locked)return
 if(i<2)erase=i===1
 else{
 if(i===2&&history.length)redo.push(history.pop())
 if(i===3&&redo.length)history.push(redo.pop())
 if(i===4){history.push({clear:true});redo=[]}
 repaint()
 }
 controls()
 })
 function sample(e,end=false){
 if(!active||!rect?.width||!rect.height)return
 const line=active.line
 const point=[W*(e.clientX-rect.left)/rect.width,H*(e.clientY-rect.top)/rect.height,e.pressure||line.points.at(-1)?.[2]||.5,e.timeStamp,end]
 line.points.push(point)
 paint(line,point)
 }
 function release(){
 if(!active)return
 const id=active.id
 active=null;last=null
 try{if(id!==null&&c.hasPointerCapture(id))c.releasePointerCapture(id)}catch{}
 controls()
 }
 function owns(e){
 return active&&e.pointerId===active.id&&(!e.pointerType||e.pointerType===active.type)&&e.timeStamp>=active.start
 }
 function finish(e){
 if(!owns(e))return
 if(e.type==='pointerup')sample(e,true)
 release()
 }
 function startLine(e,id,type,touchId=null){
 if(locked||host.inert||prefs.pen&&type!=='pen')return false
 if(active&&type!=='pen'&&(active.type==='pen'||active.id!==id))return false
 rect=c.getBoundingClientRect()
 if(!rect.width||!rect.height)return false
 if(active)release()
 const line={erase,width:prefs.width*W/rect.width,smooth:prefs.smooth/100,points:[]}
 active={id,type,touchId,start:e.timeStamp,line}
 last=null;redo=[];history.push(line)
 sample(e)
 controls()
 return true
 }
 // Match only the second event stream for this down. A missing up must not
 // make a subsequent nearby tap disappear or connect it to the old stroke.
 function sameContact(e){
 if(active?.type!=='pen'||Math.abs(e.timeStamp-active.start)>50)return false
 const [x,y]=active.line.points[0]
 return Math.hypot(e.clientX-rect.left-x*rect.width/W,e.clientY-rect.top-y*rect.height/H)<8
 }
 function capture(id){
 try{c.setPointerCapture(id)}catch{}
 }
 c.onpointerdown=e=>{
 if(locked||host.inert||e.pointerType==='mouse'&&e.button!==0)return
 e.preventDefault()
 // A Pencil touch can arrive before its PointerEvent. Keep a single undo entry.
 if(e.pointerType==='pen'&&active?.id===null&&sameContact(e)){
 active.id=e.pointerId
 capture(active.id)
 return
 }
 if(startLine(e,e.pointerId,e.pointerType))capture(e.pointerId)
 }
 function move(e){
 if(!owns(e)){
 // A pressed Pencil entering the paper may have started just beyond its edge.
 if(e.target!==c||e.pointerType!=='pen'||!(e.buttons&1||e.pressure>0)||active?.type==='pen')return
 if(startLine(e,e.pointerId,'pen'))capture(e.pointerId)
 return
 }
 const batch=e.getCoalescedEvents?.()||[]
 const lifted=e.pointerType!=='touch'&&e.buttons===0&&!e.pressure
 for(const p of batch)if(p.timeStamp>=active.start&&(!lifted||p.buttons&1||p.pressure>0))sample(p)
 if(lifted){
 if(active.touchId===null)release()
 else active.id=null // Native stylus contact can outlast the pointer stream.
 return
 }
 const tail=batch.at(-1)
 if(!tail||tail.clientX!==e.clientX||tail.clientY!==e.clientY)sample(e)
 }
 c.onpointermove=move
 // Capture can be lost before the tip lifts, or a stale loss can follow a new down.
 // The window continues tracking the current pointer until up, cancel or hover.
 function stylusTouch(e){
 if(e.cancelable)e.preventDefault()
 for(const t of e.changedTouches){
 if(t.touchType!=='stylus')continue
 const point={clientX:t.clientX,clientY:t.clientY,pressure:t.force,timeStamp:e.timeStamp}
 if(e.type==='touchstart'){
 if(active?.touchId===null&&sameContact(point))active.touchId=t.identifier
 else startLine(point,null,'pen',t.identifier)
 }else if(active?.touchId===t.identifier&&e.timeStamp>=active.start){
 if(e.type==='touchmove'){
 if(active.id===null||e.timeStamp-active.line.points.at(-1)[3]>32)sample(point)
 }else{
 if(e.type==='touchend')sample(point,true)
 release()
 }
 }
 }
 }
 c.oncontextmenu=c.ondblclick=e=>e.preventDefault()
 const abort=new AbortController()
 const opts={capture:true,signal:abort.signal}
 const practice=host.closest?.('main')
 practice?.addEventListener('selectstart',e=>e.preventDefault(),opts)
 for(const type of ['touchstart','touchmove','touchend','touchcancel']){
 c.addEventListener(type,stylusTouch,{signal:abort.signal,passive:false})
 }
 window.addEventListener('pointermove',e=>{if(e.target!==c&&owns(e))move(e)},opts)
 window.addEventListener('pointerup',finish,opts)
 window.addEventListener('pointercancel',finish,opts)
 window.addEventListener('blur',release,opts)
 document.addEventListener('visibilitychange',release,opts)
 const observer=new ResizeObserver(resize);observer.observe(host);resize();controls()
 return {
 finishStroke:release,
 active:()=>!!active,
 dirty:()=>history.length>0||redo.length>0,
 destroy(){release();abort.abort();observer.disconnect();history=[];redo=[];host.replaceChildren()}
 }
}
