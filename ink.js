window.makeInk=function(host,word,blind){
 host.className='paper'
 const presets={
  '跟手':{stability:32,pressure:55,smoothing:38,taper:30},
  '钢笔':{stability:72,pressure:45,smoothing:75,taper:90},
  '更稳':{stability:94,pressure:25,smoothing:95,taper:70}
 }
 // Preserve a previously customised smoothing level, migrating the old default to the pen preset.
 prefs.stability??=prefs.smooth==null||prefs.smooth===25?presets['钢笔'].stability:Math.round(prefs.smooth*100/65)
 prefs.pressure??=presets['钢笔'].pressure
 prefs.autoSmooth??=true
 prefs.smoothing??=presets['钢笔'].smoothing
 prefs.taper??=presets['钢笔'].taper
 function slider(key,label,min,max,step=1){
 const unit=max===100?'%':''
 return '<label>'+label+'<input type="range" name="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+prefs[key]+'"><output>'+prefs[key]+unit+'</output></label>'
 }
 host.innerHTML='<div class="tools">'+['笔','橡皮','撤销','重做','清空'].map(t=>'<button>'+t+'</button>').join('')+'</div>'+
 '<details><summary>笔触设置</summary><div class="strokeOptions">'+
 '<div class="tools penPresets">'+Object.keys(presets).map(t=>'<button>'+t+'</button>').join('')+'</div>'+
 slider('width','粗细',1,8,.25)+slider('stability','防抖',0,100)+slider('pressure','压感灵敏度',0,100)+
 slider('taper','收笔尖度',0,100)+toggle('autoSmooth','自动平滑')+slider('smoothing','平滑强度',0,100)+
 toggle('pen','仅触控笔')+'<small>尖度为 0 时圆头收笔。防抖减少细碎晃动，平滑让转弯更圆润。下一笔生效。</small></div></details>'+
 '<div class="inkSurface"><canvas></canvas><canvas style="position:absolute;inset:0"></canvas></div>'
 const [base,c]=host.querySelectorAll('canvas'),paper=base.getContext('2d'),g=c.getContext('2d')
 const buttons=host.querySelectorAll('button')
 const presetButtons=Array.from(buttons).slice(5)
 const sliders=host.querySelectorAll('.strokeOptions input[type=range]')
 function updateSettings(){
 for(const el of sliders){
 el.disabled=el.name==='smoothing'&&!prefs.autoSmooth
 el.value=prefs[el.name]
 el.nextElementSibling.textContent=el.value+(el.name==='width'?'':'%')
 }
 for(const button of presetButtons){
 const preset=presets[button.textContent]
 button.setAttribute('aria-pressed',String(prefs.autoSmooth&&Object.keys(preset).every(k=>prefs[k]===preset[k])))
 }
 }
 const auto=host.querySelector?.('.strokeOptions input[type=checkbox]')
 if(auto)auto.onchange=()=>{setPref('autoSmooth',auto.checked);updateSettings()}
 for(const button of presetButtons)button.onclick=()=>{
 prefs.autoSmooth=true
 if(auto)auto.checked=true
 Object.assign(prefs,presets[button.textContent])
 put('prefs',prefs)
 updateSettings()
 }
 for(const el of sliders){
 el.oninput=()=>{prefs[el.name]=+el.value;updateSettings()}
 el.onchange=()=>setPref(el.name,+el.value)
 }
 updateSettings()
 const underlay=document.createElement('canvas')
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
 last={x,y,tipX:x,tipY:y,width,time,force,travelled:0}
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
 const offset=end||!distance?0:line.smoothing*Math.min(.5,3/distance)
 const tipX=px-(px-last.x)*offset,tipY=py-(py-last.y)*offset
 // Subdivide just the tip by travelled distance, including sparse fast flicks.
 const length=Math.hypot(tipX-last.tipX,tipY-last.tipY)
 const travelled=last.travelled+length
 const curve=line.smoothing>0&&!line.erase
 const drawTo=(x,y,cx,cy,w)=>{
 g.lineWidth=w
 g.beginPath();g.moveTo(last.tipX,last.tipY)
 if(curve)g.quadraticCurveTo(cx,cy,x,y)
 else g.lineTo(x,y)
 g.stroke()
 }
 const thickness=(last.width+width)/2
 if(!line.fade||travelled<=line.total-line.fade){
 drawTo(tipX,tipY,last.x,last.y,thickness)
 }else if(length>0){
 const sx=last.tipX,sy=last.tipY
 const cx=curve?last.x:(sx+tipX)/2,cy=curve?last.y:(sy+tipY)/2
 const start=Math.max(0,(line.total-line.fade-last.travelled)/length)
 const steps=Math.max(1,Math.ceil(length*(1-start)/(.45*unit)))
 let u=0
 for(let i=start>0?0:1;i<=steps;i++){
 const t=start+(1-start)*i/steps,v=1-t
 const tx=v*v*sx+2*v*t*cx+t*t*tipX,ty=v*v*sy+2*v*t*cy+t*t*tipY
 const left=Math.max(0,line.total-last.travelled-length*t)
 const fraction=Math.min(1,left/line.fade)
 const radius=1-line.taper*(1-fraction)
 drawTo(tx,ty,last.tipX+(t-u)*((1-u)*(cx-sx)+u*(tipX-cx)),
 last.tipY+(t-u)*((1-u)*(cy-sy)+u*(tipY-cy)),Math.max(.06*unit,thickness*radius))
 last.tipX=tx;last.tipY=ty;u=t
 }
 }
 last={x:px,y:py,tipX,tipY,width,time,force:pressure,travelled}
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
 // Redraw only the stroke that just ended over the pre-stroke ink.
 const line=active.line
 if(line.taper&&last?.travelled>Math.max(4*line.unit,line.width*1.6)){
 line.total=last.travelled
 line.fade=Math.min(line.total*.58,(3+line.taper*12)*line.unit+line.width)
 g.clearRect(0,0,W,H)
 g.globalCompositeOperation='source-over'
 if(line.hasUnderlay)g.drawImage(underlay,0,0,W,H)
 last=null
 for(const p of line.points)paint(line,p)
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
 const line={erase,unit,width:prefs.width*unit,stability:prefs.stability/100,pressure:prefs.pressure/100,
 smoothing:erase||!prefs.autoSmooth?0:prefs.smoothing/100,taper:erase?0:prefs.taper/100,points:[]}
 if(line.taper&&history.length&&!history.at(-1).clear){
 if(underlay.width!==c.width||underlay.height!==c.height){underlay.width=c.width;underlay.height=c.height}
 const layer=underlay.getContext('2d')
 layer.globalCompositeOperation='copy';layer.drawImage(c,0,0)
 line.hasUnderlay=true
 }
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
 share:word=>previewInk(word,base,c),
 finishStroke:release,
 active:()=>!!active,
 dirty:()=>history.length>0||redo.length>0,
 destroy(){release();underlay.width=underlay.height=0;abort.abort();observer.disconnect();history=[];redo=[];host.replaceChildren()}
 }
}

// Rasterize only the word and the two paper layers, never the surrounding page.
async function inkCard(word,paper,strokes){
 const pixels=strokes.getContext('2d').getImageData(0,0,strokes.width,strokes.height).data
 if(!new Uint32Array(pixels.buffer).some(v=>v!==0))return null
 const card=document.createElement('canvas')
 card.width=1600;card.height=1840
 const ctx=card.getContext('2d')
 try{
 ctx.scale(2,2)
 ctx.fillStyle='#fffcf5';ctx.fillRect(0,0,800,920)
 ctx.fillStyle='#244b42';ctx.font='600 28px system-ui, sans-serif'
 ctx.fillText('Töte',40,55)
 ctx.fillStyle='#c8d4cb';ctx.fillRect(124,44,636,1)
 ctx.fillStyle='#153e34';ctx.direction='rtl';ctx.textAlign='center'
 let size=78
 do{ctx.font=size+'px "Noto Naskh Arabic","Geeza Pro",Tahoma,"Segoe UI",Arial,sans-serif';size-=2}
 while(size>14&&ctx.measureText(word).width>700)
 ctx.fillText(word,400,146,700)
 ctx.strokeStyle='#d5dad3';ctx.lineWidth=1
 ctx.strokeRect(39.5,197.5,721,683)
 ctx.drawImage(paper,40,198,720,682)
 ctx.drawImage(strokes,40,198,720,682)
 return await new Promise((resolve,reject)=>card.toBlob(blob=>blob?resolve(blob):reject(Error('PNG')),'image/png'))
 }finally{card.width=card.height=0}
}

async function previewInk(word,paper,strokes){
 const dialog=document.createElement('dialog')
 dialog.className='inkPreview'
 dialog.setAttribute('aria-label','分享笔迹')
 dialog.innerHTML='<div class="row"><h2>分享笔迹</h2><button class="flat">关闭</button></div><img hidden alt="托特文原词和本题手写练习"><small role="status">正在生成图片…</small><div class="tools"><a hidden>保存 PNG</a><button hidden class="primary">分享</button></div>'
 const img=dialog.querySelector('img'),notice=dialog.querySelector('small')
 const save=dialog.querySelector('a'),share=dialog.querySelector('.primary')
 let url
 dialog.querySelector('.flat').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(url)URL.revokeObjectURL(url);dialog.remove()}
 document.body.appendChild(dialog)
 dialog.showModal()
 try{
 const blob=await inkCard(word,paper,strokes)
 if(!dialog.open)return
 if(!blob){notice.textContent='纸上还没有笔迹，先写几笔吧。';return}
 url=URL.createObjectURL(blob)
 img.src=save.href=url
 save.download='Tote-'+Date.now()+'.png'
 img.hidden=save.hidden=false
 notice.textContent='可保存图片，也可以长按图片分享。'
 if(!navigator.share||!navigator.canShare||typeof File==='undefined')return
 const files=[new File([blob],save.download,{type:'image/png'})]
 if(!navigator.canShare({files}))return
 notice.textContent='图片在本机生成，确认分享后才会发送。'
 share.onclick=async()=>{
 share.disabled=true
 try{await navigator.share({files})}
 catch(error){if(error.name!=='AbortError')notice.textContent='无法打开系统分享，请先保存 PNG。'}
 finally{share.disabled=false}
 }
 share.hidden=false
 }catch{notice.textContent=url?'请保存 PNG 后分享。':'生成图片失败，请关闭后重试。'}
}
