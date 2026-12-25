import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {service} from './server.mjs'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {parseHTML} from 'linkedom/worker'
import {indexedDB} from 'fake-indexeddb'
import {setTimeout as delay} from 'node:timers/promises'

const uid=()=>randomBytes(16).toString('hex')
const a=uid(),b=uid(),key=uid(),audio=[]
const server=service(':memory:',[a,b],async(_config,text)=>{audio.push(text);return Buffer.from('transport test')})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const net=globalThis.fetch
const call=async(token,route,data,method=data?'POST':'GET',expected=200)=>{
 const r=await net(origin+'/'+route,{method,headers:{Authorization:'Bearer '+token},body:JSON.stringify(data)})
 assert.equal(r.status,expected,route+' '+r.status)
 return route.startsWith('audio/')?r:r.json()
}
const login=t=>call(t,'session',undefined,'POST')
try{
 const {account,session}=await login(a),second=(await login(a)).session,other=(await login(b)).session
 const change=(rev,op,kind,values={},status=200)=>call(session,'library',{rev,op,kind,...values},'POST',status)
 const state=await change(0,'create','book',{title:'课本'})
 const book=state.books[0].id,id=state.chapters[0].id
 assert.equal(state.chapters[0].title,'1')
 await change(0,'create','chapter',{book,title:'2'},409)
 await call(other,'library',{rev:0,op:'create',kind:'chapter',book,title:'偷看'},'POST',422)
 await change(1,'create','chapter',{book,title:'2'})
 const row={raw:'атамнан',cy:'атамнан',la:'atamnan',ar:'اتامنان',zh:'从我爷爷那里',source:'skip',review:'skip'}
 await change(2,'import','chapter',{id,rows:[row,{...row,zh:'<script>'}]},422)
 assert.equal((await call(second,'library')).words.length,0)
 const data=await change(2,'import','chapter',{id,rows:[row,row,{raw:'ата',cy:'ата',ar:'اتا',la:'ata',zh:'爷爷'}]})
 assert.equal(data.words.length,1)
 assert.equal(data.members.length,2)
 const word=data.words[0]
 assert.deepEqual(Object.keys(word).sort(),['ar','cy','id','la','raw','zh'])
 assert.deepEqual(await call(second,'library'),data)
 assert.equal((await call(other,'library')).words.length,0)
 const event={id:uid(),round:uid(),device:uid(),seq:1,time:Date.now(),version:1,layout:0,ms:100,mode:'read',skill:'reading',reason:'new',item:word.id,ok:true,hard:false,repeat:false,hint:false,wrong:null}
 const upload={events:[event],cursor:0,version:0}
 await call(other,'sync',upload,'POST',400)
 assert.equal((await call(second,'sync',upload)).libraryVersion,3)
 await call(session,'speech',{key,voice:'kk-KZ-AigulNeural',region:'eastasia',limit:200},'PUT')
 await call(second,'audio/'+word.id)
 assert.equal(audio.at(-1),word.cy)
 await call(other,'audio/'+word.id,undefined,'GET',404)
 await call(second,'reset',{version:0,confirm:'重置学习进度'})
 assert.deepEqual(await call(session,'library'),data)
 console.log('PASS account-scoped chapters, word reuse, rollback, stale revision, reset, private audio and progress')

 // Simulate only the provider transport. No OpenAI requests or secrets leave the test process.
 globalThis.fetch=async(url,opt)=>{
 assert.equal(opt.headers.Authorization,'Bearer '+key)
 if(url==='https://api.openai.com/v1/models')return Response.json({data:[{id:'gpt-6.2-sol'},{id:'model-test'}]})
 assert.equal(url,'https://api.openai.com/v1/responses')
 const body=JSON.parse(opt.body)
 assert.equal(body.store,false)
 assert.equal(body.text.format.strict,true)
 assert.equal(body.model,'model-test')
 const input=JSON.parse(body.input)
 assert.equal(input.length,1)
 const raw=input[0].raw
 assert(['атамнан','аталар','балам'].includes(raw.toLowerCase()))
 const text=JSON.stringify({rows:[{index:0,...row,cy:raw.toLowerCase(),note:''}]})
 return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]})
 }
 assert.equal((await call(session,'ai')).model,'gpt-6.2-sol')
 await call(session,'ai',{key,model:'gpt-6.2-sol'},'PUT')
 await call(second,'ai',{key:'',model:'model-test'},'PUT')
 assert.deepEqual(await call(session,'ai'),{configured:true,model:'model-test'})
 assert.equal((await call(other,'ai')).configured,false)
 await call(other,'proofread',{items:[row.raw]},'POST',422)
 assert.equal((await call(second,'proofread',{items:[row.raw]})).rows[0].cy,row.cy)
 const providerFixture=globalThis.fetch
 await call(session,'ai',undefined,'DELETE')
 assert.equal((await call(second,'ai')).configured,false)
 globalThis.fetch=net
 console.log('PASS OpenAI transport contract, saved model, account isolation and key removal')

 const {document,HTMLElement}=parseHTML(readFileSync('index.html','utf8'))
 HTMLElement.prototype.scrollIntoView=()=>{}
 class Audio{pause(){}load(){}removeAttribute(){}}
 const local=new Map(),storage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)}
 const ctx=createContext({console,innerHeight:740,document,window:{isSecureContext:true},navigator:{},screen:{},location:new URL(origin),
 indexedDB,URL,Audio,localStorage:storage,sessionStorage:storage,crypto,performance,setInterval:()=>0,clearInterval,setTimeout,clearTimeout,scrollTo(){},addEventListener(){},alert:v=>assert.fail(v),confirm:()=>true,AbortSignal,fetch:net})
 const run=code=>runInContext(code,ctx),$=id=>document.getElementById(id)
 for(const script of document.querySelectorAll('script[src]'))run(readFileSync(script.getAttribute('src'),'utf8'))
 for(let i=0;i<100&&!document.querySelector('.dashboard');i++)await delay(5)
 ctx.session=session;ctx.account=account
 await run("put('session',session);prefs.account=account;openLibrary()")
 assert.equal(document.querySelectorAll('.chapterRow').length,2)
 assert.equal(run('words.length'),66)
 run('wordPreview(true)')
 $('sourceWords').value='атамнан атаға атаға'
 await $('sourceWords').oninput({inputType:'insertFromPaste'})
 assert.match($('proofStatus').textContent,/尚未配置 OpenAI/)
 assert.equal(run('draft.original'),'атамнан атаға атаға')
 run('showDraft()')
 assert.equal(document.querySelectorAll('.draftRow').length,2)
 const zh=$('draftRows').children[1].querySelector('[data-key="zh"]')
 zh.value='给爷爷'
 zh.oninput()
 assert.equal(run('countDraft().invalid'),0)
 await run('submitDraft()')
 assert.equal($('libStatus').textContent,'已加入 1 词。')
 assert.equal(run('words.length'),67)
 assert.match(run('coverage()'),/已见词 0 \/ 67</)
 assert.equal((await call(second,'library')).members.length,3)
 await run("manageList('book','toggle')")
 assert.equal(run('words.length'),65)
 assert.match(run('coverage()'),/已见词 0 \/ 67</)
 await run("manageList('book','toggle')")
 await run("practiceChapter('copy')")
 assert(run("chapterIds(selectedChapter).has(x.id)"))
 await run("start('copy',-1,-1,1,selectedChapter)")
 await run('answer(true)')
 await run('next()')
 await document.querySelector('.summaryPage .primary').onclick()
 assert(run('s.scope===selectedChapter&&s.count===1&&chapterIds(selectedChapter).has(x.id)'))
 run('home();installLibrary(newLibrary())')
 await run('restoreLibrary()')
 assert.equal(run('words.length'),67)
 globalThis.fetch=providerFixture
 run('wordPreview(true)')
 $('sourceWords').value='Аталар'
 await run('prepareImport()')
 assert.match($('proofStatus').textContent,/尚未配置/)
 await run('aiSettings(true)')
 $('aiKey').value=key
 $('aiModel').value='model-test'
 ctx.confirm=()=>assert.fail('automatic import must not prompt for AI')
 await run('saveAI(false,true)')
 assert.equal(run('draft.rows[0].checked'),true)
 assert.equal(run('draft.rows[0].raw'),'Аталар')
 assert.match($('proofStatus').textContent,/已自动校对 1/)
 run('wordPreview(true)')
 $('sourceWords').value='ата Балам балам'
 await $('sourceWords').oninput({inputType:'insertFromPaste'})
 assert.equal(run('draft.rows.length'),2)
 assert.equal(run('draft.rows[0].known'),true)
 assert.equal(run('draft.rows[1].checked'),true)
 assert.equal(run('draft.rows[1].cy'),'Балам')
 assert.equal(document.querySelectorAll('.draftRow').length,2)
 assert.equal((await call(second,'library')).members.length,3)
 assert(!document.querySelector('[onclick="proofread()"]'))
 console.log('PASS automatic paste, missing key recovery, deduplication and no writes until confirmation')
 const batches=[]
 ctx.provider=async(_path,_method,payload)=>{
 if(!payload)return {configured:true,model:'model-test'}
 batches.push(payload.items.length)
 if(batches.length===2)throw Error('interrupted')
 return {rows:payload.items.map(cy=>({...row,cy,note:''}))}
 }
 run('libraryAPI=provider;wordPreview(true)')
 $('sourceWords').value=Array.from({length:21},(_,i)=>'адам'+String.fromCharCode(1072+i)).join(' ')
 $('sourceWords').onpaste()
 await $('sourceWords').oninput({})
 assert.match($('proofStatus').textContent,/interrupted/)
 assert.equal(run('draft.rows.filter(r=>r.checked).length'),20)
 await run('proofread()')
 assert.deepEqual(batches,[20,1,1])
 assert.equal(document.querySelectorAll('.draftRow').length,21)
 run('wordPreview(false)')
 $('sourceWords').value='балаға'
 await $('sourceWords').oninput({inputType:'insertFromPaste'})
 assert.equal($('wordOutput').value,'балаға')
 assert.equal(batches.length,3)
 console.log('PASS partial retry sends only unfinished items, local preview stays offline')
 globalThis.fetch=net
 run('endSession()')
 assert.equal(run('words.length'),65)
 assert(!run('records.has('+JSON.stringify(word.id)+')'))
 console.log('PASS browser chapter picker, editable confirmation, import, pause, practice, cache and logout')
}finally{globalThis.fetch=net;server.close()}
