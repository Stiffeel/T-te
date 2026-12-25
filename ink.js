window.makeInk=function(host,word,blind){
 host.className='paper'
 host.innerHTML='<div class="tools">'+['笔','橡皮','撤销','重做','清空'].map(t=>'<button>'+t+'</button>').join('')+'</div><details><summary>笔触设置</summary>'+toggle('pen','仅触控笔')+'<label>粗细<input type="range" min="1" max="8" value="'+prefs.width+'" oninput="setPref(\'width\',+this.value)"></label><label>平滑<input type="range" min="0" max="65" value="'+prefs.smooth+'" oninput="setPref(\'smooth\',+this.value)"></label></details><div style="position:relative"><canvas></canvas><canvas style="position:absolute;inset:0"></canvas></div>'
 const [base,c]=host.querySelectorAll('canvas'),paper=base.getContext('2d'),g=c.getContext('2d')
 const buttons=host.querySelectorAll('button')
 const W=720,H=650
 let history=[],redo=[],erase=false,active=null,last=null,rect,previousWidth=0
 function resize(){
 if(previousWidth===c.clientWidth&&previousWidth)return
 previousWidth=c.clientWidth
 const scale=Math.min(2.4,Math.max(1,c.clientWidth*devicePixelRatio/W))
 for(const el of [base,c]){el.width=Math.round(W*scale);el.height=Math.round(H*scale);el.getContext('2d').setTransform(el.width/W,0,0,el.height/H,0,0)}
 paper.direction='rtl';paper.textAlign='center'
 paper.strokeStyle='#ddd'
 const parts=cells(word),right=word.startsWith(mark)?650:700,w=(right-20)/parts.length
 if(!blind&&right<700){paper.fillStyle='#777';paper.font='72px Tahoma,Arial';paper.fillText(mark,674,100)}
 for(let i=0;i<parts.length;i++){
 paper.strokeRect(right-w*(i+1),8,w,130)
 if(!blind){paper.fillStyle='#ccc';paper.font='55px Tahoma,Arial';paper.fillText(parts[i],right-w*(i+.5),91)}
 }
 for(const y of [250,410,570]){
 for(const dy of [-90,-44,0,48]){
 paper.strokeStyle=dy?'#d9d9d2':'#a6a6a0';paper.lineWidth=dy?1:1.6;paper.setLineDash(dy===-44?[7,7]:[])
 paper.beginPath();paper.moveTo(20,y+dy);paper.lineTo(700,y+dy);paper.stroke()
 }
 if(!blind&&y!==570){
 let size=72
 paper.font=size+'px Tahoma,Arial'
 while(paper.measureText(word).width>285&&size>36)paper.font=(--size)+'px Tahoma,Arial'
 paper.fillStyle=y===250?'#244b42':'#dcddd5';paper.fillText(word,535,y)
 if(y===250){paper.fillStyle='#d5d8d1';paper.fillText(word,190,y)}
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
 try{if(c.hasPointerCapture(id))c.releasePointerCapture(id)}catch{}
 controls()
 }
 function owns(e){
 return active&&e.pointerId===active.id&&e.timeStamp>=active.start
 }
 function finish(e){
 if(!owns(e))return
 if(e.type==='pointerup')sample(e,true)
 release()
 }
 c.onpointerdown=e=>{
 if(locked||prefs.pen&&e.pointerType!=='pen'||e.pointerType==='mouse'&&e.button!==0)return
 if(active&&e.pointerType!=='pen'&&(active.type==='pen'||active.id!==e.pointerId))return
 e.preventDefault()
 // Some devices reuse the Pencil pointer id before delivering lostpointercapture.
 if(active){active=null;last=null}
 rect=c.getBoundingClientRect()
 const line={erase,width:prefs.width*W/rect.width,smooth:prefs.smooth/100,points:[]}
 active={id:e.pointerId,type:e.pointerType,start:e.timeStamp,line}
 last=null;redo=[];history.push(line)
 sample(e)
 try{c.setPointerCapture(e.pointerId)}catch{}
 controls()
 }
 c.onpointermove=e=>{
 if(!owns(e))return
 if(e.pointerType!=='touch'&&e.buttons===0&&!e.pressure){release();return}
 const batch=e.getCoalescedEvents?.()||[]
 for(const p of batch)if(p.timeStamp>=active.start)sample(p)
 const tail=batch.at(-1)
 if(!tail||tail.clientX!==e.clientX||tail.clientY!==e.clientY)sample(e)
 }
 c.onlostpointercapture=e=>{
 if(owns(e)&&!c.hasPointerCapture(e.pointerId))release()
 }
 c.oncontextmenu=c.ondblclick=e=>e.preventDefault()
 const abort=new AbortController()
 const opts={capture:true,signal:abort.signal}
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
