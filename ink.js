window.makeInk=function(host,word,blind){
 host.className='paper'
 host.innerHTML='<div class="tools">'+['笔','橡皮','撤销','重做','清空'].map(t=>'<button>'+t+'</button>').join('')+'</div><details><summary>笔触设置</summary>'+toggle('pen','仅触控笔')+'<label>粗细<input type="range" min="1" max="8" value="'+prefs.width+'" oninput="setPref(\'width\',+this.value)"></label><label>平滑<input type="range" min="0" max="65" value="'+prefs.smooth+'" oninput="setPref(\'smooth\',+this.value)"></label></details><div style="position:relative"><canvas></canvas><canvas style="position:absolute;inset:0"></canvas></div>'
 const [base,c]=host.querySelectorAll('canvas'),paper=base.getContext('2d'),g=c.getContext('2d')
 const buttons=host.querySelectorAll('button')
 const W=720,H=650
 let history=[],redo=[],erase=false,id=null,last=null,rect
 function resize(){
 const scale=Math.min(2.4,Math.max(1,c.clientWidth*devicePixelRatio/W))
 for(const el of [base,c]){el.width=Math.round(W*scale);el.height=Math.round(H*scale);el.getContext('2d').setTransform(el.width/W,0,0,el.height/H,0,0)}
 paper.direction='rtl';paper.textAlign='center'
 paper.strokeStyle='#ddd'
 const parts=parse(word),w=680/parts.length
 for(let i=0;i<parts.length;i++){
 paper.strokeRect(700-w*(i+1),8,w,130)
 if(!blind){paper.fillStyle='#ccc';paper.font='55px Tahoma,Arial';paper.fillText(parts[i],700-w*(i+.5),91)}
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
 const f=last?line.smooth:0
 x=x*(1-f)+(last?.x||0)*f;y=y*(1-f)+(last?.y||0)*f
 const width=line.erase?32:line.width*(.7+pressure*.65)
 g.globalCompositeOperation=line.erase?'destination-out':'source-over'
 g.strokeStyle='#152e28';g.lineCap='round';g.lineWidth=width
 g.beginPath();g.moveTo(last?.x??x,last?.y??y);g.lineTo(x+.001,y);g.stroke()
 last={x,y}
 }
 function repaint(){
 g.clearRect(0,0,W,H)
 for(const line of history){last=null;line.points.forEach(p=>paint(line,p))}
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
 if(id!==null)return
 if(i<2){erase=!!i;buttons[0].classList.toggle('yes',!erase);buttons[1].classList.toggle('yes',erase)}
 else{if(i===2&&history.length)redo.push(history.pop())
 if(i===3&&redo.length)history.push(redo.pop())
 if(i===4){history=[];redo=[]}
 repaint()}
 })
 function sample(e){
 const line=history.at(-1),points=e.getCoalescedEvents?.()
 for(const p of points?.length?points:[e]){
 const point=[W*(p.clientX-rect.left)/rect.width,H*(p.clientY-rect.top)/rect.height,p.pressure||.5,p.timeStamp]
 line.points.push(point);paint(line,point)
 }
 }
 c.onpointerdown=e=>{
 if(locked||id!==null||prefs.pen&&e.pointerType!=='pen')return
 e.preventDefault();id=e.pointerId;c.setPointerCapture(id);rect=c.getBoundingClientRect()
 last=null;redo=[];history.push({erase,width:prefs.width*W/rect.width,smooth:prefs.smooth/100,points:[]});sample(e)
 }
 c.onpointermove=e=>{if(id===e.pointerId)sample(e)}
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(id===e.pointerId){if(e.type==='pointerup')sample(e);id=null}}
 const observer=new ResizeObserver(resize);observer.observe(host);resize()
 return {dirty:()=>history.length>0,destroy(){observer.disconnect();history=[];redo=[];host.replaceChildren()}}
}
