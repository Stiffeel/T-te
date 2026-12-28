window.makeInk=function(host,word,blind){
 host.className='paper'
 const presets={
  '跟手':{stability:32,pressure:55},
  '钢笔':{stability:72,pressure:45},
  '更稳':{stability:94,pressure:25}
 }
 // Preserve a previously customised smoothing level, migrating the old default to the pen preset.
 prefs.stability??=prefs.smooth==null||prefs.smooth===25?presets['钢笔'].stability:Math.round(prefs.smooth*100/65)
 prefs.pressure??=presets['钢笔'].pressure
 function slider(key,label,min,max,step=1){
 const unit=max===100?'%':''
 return '<label>'+label+'<input type="range" name="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+prefs[key]+'"><output>'+prefs[key]+unit+'</output></label>'
 }
 host.innerHTML='<div class="tools">'+['笔','橡皮','撤销','重做','清空'].map(t=>'<button>'+t+'</button>').join('')+'</div>'+
 '<details><summary>笔触设置</summary><div class="strokeOptions">'+
 '<div class="tools penPresets">'+Object.keys(presets).map(t=>'<button>'+t+'</button>').join('')+'</div>'+
 slider('width','粗细',1,8,.25)+slider('stability','防抖',0,100)+slider('pressure','压感灵敏度',0,100)+
 toggle('pen','仅触控笔')+'<small>防抖越高，线条越稳。压感越高，粗细变化越明显。下一笔生效。</small></div></details>'+
 '<div class="inkSurface"><canvas></canvas><canvas style="position:absolute;inset:0"></canvas></div>'
 const [base,c]=host.querySelectorAll('canvas'),paper=base.getContext('2d'),g=c.getContext('2d')
 const buttons=host.querySelectorAll('button')
 const presetButtons=Array.from(buttons).slice(5)
 const sliders=host.querySelectorAll('.strokeOptions input[type=range]')
 function updateSettings(){
 for(const el of sliders){
 el.value=prefs[el.name]
 el.nextElementSibling.textContent=el.value+(el.name==='width'?'':'%')
 }
 for(const button of presetButtons){
 const preset=presets[button.textContent]
 button.setAttribute('aria-pressed',String(prefs.stability===preset.stability&&prefs.pressure===preset.pressure))
 }
 }
 for(const button of presetButtons)button.onclick=()=>{
 Object.assign(prefs,presets[button.textContent])
 put('prefs',prefs)
 updateSettings()
 }
 for(const el of sliders){
 el.oninput=()=>{prefs[el.name]=+el.value;updateSettings()}
 el.onchange=()=>setPref(el.name,+el.value)
 }
 updateSettings()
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
 // Positions are in paper units. Tune stabilisation in CSS pixels so the same
 // preset feels consistent at different canvas sizes and sample rates.
 function paint(line,p){
 const [x,y,force,time,end]=p
 const f=line.erase?0:line.stability
 const unit=line.unit
 g.globalCompositeOperation=line.erase?'destination-out':'source-over'
 g.strokeStyle='#152e28';g.lineCap='round'
 if(!last){
 const width=line.erase?32:line.width*(1+(force-.5)*line.pressure)
 g.fillStyle=g.strokeStyle;g.beginPath();g.arc(x,y,width/2,0,Math.PI*2);g.fill()
 last={x,y,tipX:x,tipY:y,width,time,force}
 return
 }
 const dx=x-last.x,dy=y-last.y,distance=Math.hypot(dx,dy)/unit
 const dt=Math.max(1,Math.min(32,time-last.time))
 // Ignore tiny tremors relative to the last accepted point, never the first dot.
 if(!end&&distance<.65*f)return
 // A lag cap lets the nib catch up immediately on a fast flick.
 const lag=Math.min(f*(.65+3*f),distance*f*(1.12-.32*Math.min(1,dt/16)))
 const blend=end||!distance?1:1-Math.min(.88,lag/distance)
 const px=last.x+dx*blend,py=last.y+dy*blend
 const pressure=last.force+(force-last.force)*(1-Math.exp(-dt/24))
 const target=line.width*(1+line.pressure*(pressure-.5))
 const width=line.erase?32:last.width+(target-last.width)*Math.min(1,dt/14)
 // Join quadratic segments at a shared tangent. Keep the final point exact.
 const offset=end||!distance?0:Math.min(.5,1.8*f/distance)
 const tipX=px-(px-last.x)*offset,tipY=py-(py-last.y)*offset
 g.lineWidth=(last.width+width)/2
 g.beginPath();g.moveTo(last.tipX,last.tipY)
 if(f)g.quadraticCurveTo(last.x,last.y,tipX,tipY)
 else g.lineTo(tipX,tipY)
 g.stroke()
 last={x:px,y:py,tipX,tipY,width,time,force:pressure}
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
 Array.from(buttons).slice(0,5).forEach((b,i)=>b.onclick=()=>{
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
 const point=[W*(e.clientX-rect.left)/rect.width,H*(e.clientY-rect.top)/rect.height,Math.min(1,e.pressure||line.points.at(-1)?.[2]||.5),e.timeStamp,end]
 line.points.push(point)
 paint(line,point)
 }
 function release(){
 if(!active)return
 const id=active.id
 const tail=active.line.points.at(-1)
 if(tail&&!tail[4]&&active.line.points.length>1){
 const end=[...tail];end[4]=true;active.line.points.push(end);paint(active.line,end)
 }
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
 const unit=W/rect.width
 const line={erase,unit,width:prefs.width*unit,stability:prefs.stability/100,pressure:prefs.pressure/100,points:[]}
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
