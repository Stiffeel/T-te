const vocab=ToteVocabulary,coreWords=words.slice()
const newLibrary=()=>({rev:0,books:[],chapters:[],members:[],words:[]})
let library=newLibrary(),selectedBook='',selectedChapter='',draft=null
const escapeHTML=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const privateSession=()=>!!(sessionKey()&&prefs.account)
const cacheKey=()=>JSON.stringify([serviceBase(),prefs.account])
function libraryCache(operation,value){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('library',operation==='get'?'readonly':'readwrite')
 const store=tx.objectStore('library'),key=cacheKey()
 const req=operation==='put'?store.put(value,key):store[operation](key)
 tx.oncomplete=()=>resolve(req.result)
 tx.onabort=()=>reject(tx.error)
 })
}
function activeIds(){
 const books=new Set(library.books.filter(b=>b.enabled).map(b=>b.id))
 const chapters=new Set(library.chapters.filter(c=>c.enabled&&books.has(c.book)).map(c=>c.id))
 return new Set(library.members.filter(m=>chapters.has(m.chapter)).map(m=>m.word))
}
function installLibrary(data){
 for(const w of library.words)records.delete(w.id)
 library=data
 words.length=coreWords.length
 const enabled=activeIds()
 for(const entry of library.words){
 const clean=vocab.clean(entry)
 if(!clean||!/^private-[a-f0-9]{32}$/.test(entry.id))continue
 const w={...clean,id:entry.id,type:'word',version:1}
 records.set(w.id,w)
 if(enabled.has(w.id))words.push(w)
 }
 resetChoices()
 if($('coverage'))$('coverage').innerHTML=coverage()
}
async function restoreLibrary(){
 if(!privateSession())return
 const data=await libraryCache('get')
 if(privateSession()&&data?.account===prefs.account)installLibrary(data)
}
function forgetLibrary(){
 libraryCache('delete').catch(()=>{})
 draft=null;selectedBook=selectedChapter=''
 installLibrary(newLibrary())
 if(root.classList.contains('libraryPage')||root.classList.contains('wordPreview')||s||reviewDialog||root.classList.contains('alphabetPage')||root.classList.contains('summaryPage'))home()
}
async function libraryAPI(path,method='GET',data){
 const token=sessionKey()
 if(!privateSession())throw Error('请先连接账户。')
 let response
 try{
 response=await apiRequest('/'+path,{method,headers:{...auth(),'Content-Type':'application/json'},
 body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(path==='proofread'?120000:20000)})
 }catch{throw Error('请求未完成，请检查网络。AI 请求超时可能已产生费用。')}
 if(token!==sessionKey())throw Error('账户已退出。')
 if(response.status===401){endSession();throw Error('请重新登录。')}
 if(response.status===404)throw Error('请先运行 Deploy-Tote.cmd 更新词库后端。')
 const result=await response.json()
 const messages={
 conflict:'另一台设备刚刚修改了词表。请刷新后重试。',duplicate:'名称已存在。',missing:'目标已变更，请刷新。',title:'名称应为 1 至 64 个可见字符。',
 spelling:'已有相同西里尔拼写的词，托特文不同，请核对。',size:'本次导入过多或单词过长，请分批处理。',
 'no-key':'请先保存 OpenAI 密钥。','openai-401':'OpenAI 拒绝了此密钥。','openai-403':'请检查 OpenAI 项目权限与模型访问权限。',
 'openai-429':'OpenAI 额度不足或请求过快。','openai-404':'模型不存在或当前项目无权使用。','openai-400':'该模型可能不支持 Responses 结构化输出，请更换模型。',
 'openai-network':'后端连接 OpenAI 失败或超时。','no-models':'当前密钥没有可用模型。',busy:'上一批仍在处理，请稍后再试。',incomplete:'模型返回不完整，本批未应用。'
 }
 if(!response.ok)throw Error(messages[result.code]||'操作失败，请检查输入。'+(result.code||response.status))
 return result
}
async function refreshLibrary(change){
 const data=await libraryAPI('library',change?'POST':'GET',change)
 if(!privateSession()||data.account!==prefs.account)throw Error('账户不匹配。')
 if(data.rev<library.rev)return
 installLibrary(data)
 await libraryCache('put',data).catch(()=>{statusText='已同步，离线词库缓存失败'})
}
function chapterIds(id){return new Set(library.members.filter(m=>m.chapter===id).map(m=>m.word))}
function libraryScreen(){
 if(!privateSession()){
 page(header('我的词表','settings()')+'<section><p>登录后可创建私有词表和章节，并在各设备同步。</p></section>'+btn('连接账户','settings()','primary')+btn('仅在本机分词','wordPreview()','flat'),'libraryPage')
 return
 }
 const book=library.books.find(b=>b.id===selectedBook)||library.books[0]
 selectedBook=book?.id
 const chapters=library.chapters.filter(c=>c.book===selectedBook)
 const chapter=chapters.find(c=>c.id===selectedChapter)||chapters[0]
 selectedChapter=chapter?.id
 const ids=chapterIds(selectedChapter)
 const options=(list,id)=>list.map(t=>'<option value="'+escapeHTML(t.id)+'" '+(t.id===id?'selected':'')+'>'+escapeHTML(t.title)+(t.enabled?'':' · 已暂停')+'</option>').join('')
 const group=(kind,name,current,list)=>'<div class="libraryGroup"><div class="row"><h3>'+name+'</h3>'+btn('＋ 新建',"manageList('"+kind+"','create')",'flat')+'</div>'+
 (current?'<select aria-label="'+name+'" onchange="pickList(\''+kind+'\',this.value)">'+options(list,current.id)+'</select><div class="tools">'+
 [['rename','改名'],['toggle',current.enabled?'暂停':'启用'],['remove','移除']].map(([op,l])=>btn(l,"manageList('"+kind+"','"+op+"')",'flat')).join('')+'</div>':'<small>新建'+name+'后即可导入词汇。</small>')+'</div>'
 page(header('我的词表','settings()',btn('刷新','openLibrary()','flat'))+
 '<div class="libraryGrid"><aside>'+group('book','词表',book,library.books)+(book?group('chapter','章节',chapter,chapters):'')+
 '<small>启用的章节自动加入训练。暂停词表会同时暂停其中所有章节。内置词库始终保留。</small>'+
 '<div class="tools">'+btn('OpenAI 设置','aiSettings()')+btn('分词预览','wordPreview()')+'</div></aside>'+
 '<div class="chapterBody"><div class="row"><h3>本章 · '+ids.size+' 词</h3>'+(chapter?btn('＋ 导入词汇','wordPreview(true)','addWords'):'')+'</div>'+
 (ids.size&&chapter?.enabled&&book?.enabled?'<div class="tools">'+btn('本章自适应',"practiceChapter('mix')")+btn('本章拼写',"practiceChapter('copy')")+'</div>':'')+
 '<small id="libStatus" data-rev="'+library.rev+'" role="status"></small><div id="chapterWords"></div></div></div>','libraryPage')
 const container=$('chapterWords')
 for(const id of ids){
 const w=records.get(id)
 if(!w)continue
 const row=document.createElement('div')
 row.className='chapterRow'
 row.innerHTML='<div>'+ar(w.ar)+'<small>'+escapeHTML(w.cy)+' · '+escapeHTML(w.la)+'</small></div><div>'+escapeHTML(w.zh)+'</div><button class="flat">移除</button>'
 row.querySelector('button').onclick=()=>manageList('chapter','unlink',w.id)
 container.append(row)
 }
 if(!ids.size)container.textContent=chapter?'本章还没有词。':'从新建词表开始。'
}
async function openLibrary(){
 libraryScreen()
 const status=$('libStatus')
 if(!status)return
 status.textContent='正在同步…'
 try{await refreshLibrary();if(status.isConnected)libraryScreen()}
 catch(e){if(status.isConnected)status.textContent=e.message}
}
function pickList(kind,id){
 if(kind==='book')selectedBook=id
 else selectedChapter=id
 libraryScreen()
}
function practiceChapter(mode){start(mode,-1,-1,prefs.count,selectedChapter)}
async function manageList(kind,op,word){
 const isBook=kind==='book',list=isBook?library.books:library.chapters.filter(c=>c.book===selectedBook)
 const id=isBook?selectedBook:selectedChapter
 let title
 if(op==='create'||op==='rename'){
 let n=list.length+1
 while(list.some(t=>t.title===String(n)))n++
 title=prompt(isBook?'词表名称':'章节名称',op==='rename'?list.find(t=>t.id===id).title:isBook?'词表 '+n:String(n))?.trim()
 if(!title)return
 }
 if(['remove','unlink'].includes(op)&&!confirm('确认移除'+(word?'本章中的这个词':isBook?'词表和全部章节':'本章节')+'？其他词表和历史记录将保留。'))return
 const status=$('libStatus')
 root.inert=true
 try{
 await refreshLibrary({rev:+status.dataset.rev,op,kind,id,book:selectedBook,title,word})
 if(!status.isConnected)return
 if(op==='create')pickList(kind,(isBook?library.books:library.chapters).at(-1).id)
 else libraryScreen()
 }catch(e){status.textContent=e.message}finally{root.inert=false}
}
async function aiSettings(fromDraft=false){
 page(header('OpenAI 设置',fromDraft?'returnToImport()':'openLibrary()')+'<section class="aiBox"><p>密钥在账户后端加密保存。校对时仅发送去重后的新词，按 OpenAI API 用量计费。</p>'+
 '<label>API Key<input id="aiKey" type="password" autocomplete="off" placeholder="首次配置请填写"></label>'+
 '<label>模型 ID<input id="aiModel" value="'+vocab.model+'" autocapitalize="off" spellcheck="false"></label>'+
 '<label>项目模型<select id="aiChoices"><option value="">加载后可选</option></select></label>'+
 '<small>可手填其他支持 Responses 和结构化输出的模型。列表中部分模型可能不支持校对。</small>'+
 '<div class="tools">'+btn(fromDraft?'保存并继续校对':'验证并保存','saveAI(false,'+fromDraft+')','primary')+btn('移除密钥','saveAI(true)','flat')+'</div><small role="status" id="aiNotice">读取设置中…</small></section>','libraryPage')
 const notice=$('aiNotice')
 try{
 const info=await libraryAPI('ai')
 if(!notice.isConnected)return
 $('aiModel').value=info.model
 notice.textContent=info.configured?'密钥已保存，留空可保留原密钥。':'尚未配置。'
 if(info.configured){
 const result=await libraryAPI('models')
 if(notice.isConnected)modelOptions(result.models)
 }
 }catch(e){notice.textContent=e.message}
}
function modelOptions(models){
 const choices=$('aiChoices')
 choices.innerHTML='<option value="">选择模型…</option>'+models.map(id=>'<option>'+escapeHTML(id)+'</option>').join('')
 choices.onchange=()=>{if(choices.value)$('aiModel').value=choices.value}
}
async function saveAI(remove,resumeImport=false){
 if(remove&&!confirm('移除本账户所有设备共用的 OpenAI 密钥？'))return
 const notice=$('aiNotice'),key=$('aiKey').value.trim(),model=$('aiModel').value.trim()
 $('aiKey').value='';notice.textContent='正在处理…';root.inert=true
 try{
 const result=await libraryAPI('ai',remove?'DELETE':'PUT',remove?undefined:{key,model})
 if(!notice.isConnected)return
 $('aiModel').value=result.model
 if(resumeImport&&!remove&&draft){root.inert=false;return proofread()}
 modelOptions(result.models||[])
 notice.textContent=remove?'密钥已移除。':result.models.includes(model)?'密钥已验证，模型设置已保存。':'密钥已验证，所填模型未出现在项目列表中，请核对。'
 }catch(e){notice.textContent=e.message}finally{root.inert=false}
}

// Local suggestions use the built-in inventory. Ambiguous forms remain editable.
function suggestForms(raw,index){
 const key=raw.toLowerCase(),known=index.get(key)
 if(known)return {raw,cy:known.cy,ar:known.ar,la:known.la,zh:known.zh,known:true}
 const row={raw,cy:'',ar:'',la:'',zh:''}
 if(vocab.valid.cy.test(raw)){
 row.cy=raw
 const pairs={а:'ا',ә:'ا',б:'ب',в:'ۆ',г:'گ',ғ:'ع',д:'د',е:'ە',ж:'ج',з:'ز',й:'ي',к:'ك',қ:'ق',л:'ل',м:'م',н:'ن',ң:'ڭ',о:'و',ө:'و',п:'پ',р:'ر',с:'س',т:'ت',у:'ۋ',ұ:'ۇ',ү:'ۇ',ф:'ف',х:'ح',һ:'ھ',ч:'چ',ш:'ش',ы:'ى',і:'ى'}
 const latin={а:'a',ә:'ä',б:'b',в:'v',г:'g',ғ:'ğ',д:'d',е:'e',ж:'j',з:'z',й:'i',к:'k',қ:'q',л:'l',м:'m',н:'n',ң:'ñ',о:'o',ө:'ö',п:'p',р:'r',с:'s',т:'t',у:'u',ұ:'ū',ү:'ü',ф:'f',х:'h',һ:'h',ч:'ç',ш:'ş',ы:'y',і:'i'}
 if([...key].every(c=>pairs[c])){
 row.ar=(/[әөүі]/u.test(key)&&!/[кге]/u.test(key)?mark:'')+[...key].map(c=>pairs[c]).join('')
 row.la=[...key].map(c=>latin[c]).join('')
 }
 }else if(/\p{Script=Arabic}/u.test(raw))row.ar=parse(raw).join('')
 else row.la=raw
 return row
}
function prepareImport(){
 const {items,total}=splitVocabulary($('sourceWords').value)
 if(!items.length||items.length>250)return alert('每次请导入 1 至 250 个不同的词。')
 if(items.some(t=>!vocab.valid.raw.test(t)))return alert('单个词最长 64 个字符，请检查分隔符。')
 const index=new Map()
 for(const w of records.values())if(w.type==='word')for(const v of [w.cy,w.ar,w.la])if(v)index.set(v.toLowerCase(),w)
 draft={chapter:selectedChapter,rev:library.rev,total,rows:items.map(raw=>({...suggestForms(raw,index),include:true})),original:$('sourceWords').value}
 return proofread()
}
const fieldTitles={cy:'西里尔文',ar:'托特文',la:'拉丁转写',zh:'中文释义'}
function showDraft(message=''){
 const chapter=library.chapters.find(c=>c.id===draft.chapter)
 page(header('核对词表','leaveDraft()')+
 '<small>章节「'+escapeHTML(chapter?.title||'')+'」 · 同一西里尔拼写复用已有词条，不覆盖原释义。取消勾选可跳过。</small>'+
 '<div class="tools">'+btn('仅选未完成','selectDraft(true)')+btn('全选','selectDraft(false)')+'</div>'+
 '<small role="status" id="proofStatus"></small>'+
 '<div id="draftRows"></div><footer><small id="draftCount"></small>'+btn('确认加入本章','submitDraft()','primary')+'</footer>','libraryPage draftPage')
 $('proofStatus').textContent=message
 const container=$('draftRows')
 container.innerHTML=draft.rows.map((r,i)=>'<section class="draftRow"><label><bdi>'+escapeHTML(r.raw)+'</bdi><input type="checkbox" '+(r.include?'checked':'')+'></label>'+
 Object.entries(fieldTitles).map(([k,l])=>'<label>'+l+'<input autocomplete="off" autocapitalize="off" spellcheck="false" dir="'+(k==='ar'?'rtl':'ltr')+'" data-key="'+k+'" value="'+escapeHTML(r[k])+'"></label>').join('')+'<small></small></section>').join('')
 draft.rows.forEach((r,i)=>{
 const el=container.children[i]
 el.querySelector('input').onchange=e=>{r.include=e.target.checked;countDraft()}
 for(const input of el.querySelectorAll('[data-key]'))input.oninput=()=>{
 r[input.dataset.key]=input.value;draft.edited=true;countDraft()
 }
 })
 countDraft()
}
function leaveDraft(){
 if(draft.edited&&!confirm('返回分词页将放弃此次修改，保留粘贴的原文。继续吗？'))return
 const text=draft.original
 draft=null;wordPreview(true);$('sourceWords').value=text;$('sourceWords').oninput()
}
function selectDraft(incomplete){
 draft.rows.forEach((r,i)=>{
 r.include=!incomplete||!vocab.clean(r)
 $('draftRows').children[i].querySelector('input').checked=r.include
 })
 countDraft()
}
function countDraft(){
 const known=new Map([...records.values()].filter(w=>w.type==='word').map(w=>[w.cy.toLowerCase(),w]))
 const members=chapterIds(draft.chapter),target=new Map()
 let invalid=0,existing=0,duplicates=0
 draft.rows.forEach((r,i)=>{
 const el=$('draftRows').children[i],row=vocab.clean(r),key=r.cy.trim().normalize('NFC').toLowerCase(),old=known.get(key)
 let message=''
 if(!r.include)message='跳过'
 else if(!row){
 invalid++
 message='请检查'+Object.keys(fieldTitles).filter(k=>!vocab.valid[k].test(r[k].trim().normalize('NFC'))).map(k=>fieldTitles[k]).join('、')
 }
 else if((old||target.get(key))&&(old||target.get(key)).ar!==row.ar){invalid++;message='拼写冲突，请核对托特文 '+(old||target.get(key)).ar}
 else if(target.has(key)||members.has(old?.id)){duplicates++;message='已在本章或本批重复'}
 else{
 if(old){existing++;message='复用已有词 · '+old.zh}
 target.set(key,row)
 }
 el.classList.toggle('needsEdit',r.include&&(!row||message.includes('冲突')))
 el.querySelector('small').textContent=[message,r.note].filter(Boolean).join(' · ')
 })
 $('draftCount').textContent='原文 '+draft.total+' 次 · 去重 '+draft.rows.length+' 词 · 新增 '+(target.size-existing)+' · 复用 '+existing+' · 重复 '+duplicates+' · 待修正 '+invalid
 return {rows:[...target.values()],invalid}
}
function returnToImport(){
 if(!draft)return openLibrary()
 showImportIssue(draft.issue||'校对尚未完成。')
}
function showImportIssue(message,missingKey=false){
 draft.issue=message
 page(header('导入词汇','leaveDraft()')+'<section class="proofPanel"><h2>自动校对未完成</h2>'+
 '<p id="proofStatus" role="alert"></p><div class="tools">'+
 btn('配置 OpenAI','aiSettings(true)','primary')+(missingKey?'':btn('重试','proofread()'))+
 btn('手动编辑','showDraft()','flat')+'</div></section>','libraryPage')
 $('proofStatus').textContent=message
}
async function proofread(){
 const work=draft
 const todo=work.rows.filter(r=>!r.known&&!r.checked)
 if(!todo.length)return showDraft('全部为已有词条，已直接复用。')
 if(work.pending)return
 work.pending=true
 let stopped=false
 page(header('导入词汇','leaveDraft()')+'<section class="proofPanel"><h2>正在自动校对</h2>'+
 '<progress id="proofProgress" value="0" max="'+todo.length+'"></progress>'+
 '<p id="proofStatus" role="status">正在读取账户配置…</p><div class="tools"><button id="stopProof" hidden>本批结束后停止</button></div></section>','libraryPage')
 const notice=$('proofStatus'),cancel=$('stopProof')
 const active=()=>notice.isConnected&&draft===work
 cancel.onclick=()=>{stopped=true;cancel.disabled=true;cancel.textContent='正在停止…'}
 try{
 const info=await libraryAPI('ai')
 if(!active())return
 if(!info.configured)return showImportIssue('尚未配置 OpenAI。保存密钥后会自动继续校对，原文已保留。',true)
 cancel.hidden=todo.length<=20
 for(let i=0;i<todo.length&&!stopped;i+=20){
 if(!active())return
 const batch=todo.slice(i,i+20)
 notice.textContent='正在校对 '+(i+1)+'–'+(i+batch.length)+' / '+todo.length
 const result=await libraryAPI('proofread','POST',{items:batch.map(r=>r.raw)})
 if(!active())return
 batch.forEach((r,j)=>{
 const output=result.rows[j]
 const original=vocab.valid.cy.test(r.raw)?'cy':/\p{Script=Arabic}/u.test(r.raw)?'ar':'la'
 const notes=[output.note]
 for(const k of Object.keys(fieldTitles)){
 if(k===original){
 if(output[k]&&output[k].toLowerCase()!==r[k].toLowerCase())notes.push('模型建议 '+output[k]+'，已保留原写法')
 }else if(output[k])r[k]=output[k]
 }
 r.note=notes.filter(Boolean).join(' · ');r.checked=true
 })
 $('proofProgress').value=i+batch.length
 }
 const done=work.rows.filter(r=>r.checked).length
 if(work.rows.some(r=>!r.checked&&!r.known))return showImportIssue('已停止。已完成 '+done+' 词，重试时只处理剩余新词。')
 showDraft('已自动校对 '+done+' 个新词。请检查后确认。')
 }catch(e){
 if(active())showImportIssue(e.message+' 已保留本次导入内容。')
 }finally{work.pending=false}
}
async function submitDraft(){
 const {rows,invalid}=countDraft(),notice=$('proofStatus')
 if(invalid){notice.textContent='请修正或取消勾选不完整的词。';$('draftRows').querySelector('.needsEdit')?.scrollIntoView({block:'center'});return}
 if(!rows.length){notice.textContent='没有可加入的词。';return}
 if(JSON.stringify(rows).length>99000){notice.textContent='本批文字过多，请减少勾选数。';return}
 root.inert=true
 try{
 const id=draft.chapter
 await refreshLibrary({rev:draft.rev,kind:'chapter',op:'import',id,rows})
 if(!notice.isConnected)return
 draft=null;libraryScreen();$('libStatus').textContent='已加入 '+rows.length+' 词。'
 }catch(e){
 notice.textContent=e.message
 if(notice.isConnected&&e.message.includes('刷新')){
 try{
 await refreshLibrary()
 if(!notice.isConnected)return
 if(!library.chapters.some(c=>c.id===draft.chapter)){notice.textContent='原章节已移除，请返回选择其他章节。';return}
 draft.rev=library.rev;countDraft();notice.textContent='已刷新，请核对最新重复项后重新确认。'
 }catch(error){notice.textContent=error.message}
 }
 }finally{root.inert=false}
}
