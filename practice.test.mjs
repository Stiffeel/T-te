import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {setTimeout as delay} from 'node:timers/promises'
import {indexedDB} from 'fake-indexeddb'
import {parseHTML} from 'linkedom/worker'
const {document,HTMLElement}=parseHTML(readFileSync('index.html','utf8'))
HTMLElement.prototype.showModal=function(){this.open=true}
HTMLElement.prototype.close=function(){this.open=false;this.onclose?.()}
HTMLElement.prototype.scrollIntoView=()=>{}
class Audio{
 paused=true
 pause(){this.paused=true}
 removeAttribute(){}
 load(){}
 async play(){this.paused=false}
}
const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
const ctx=createContext({console,innerHeight:740,document,window:{isSecureContext:true},navigator:{},screen:{},location:new URL('https://stiffeel.github.io/T-te/'),
 indexedDB,URL,Audio,localStorage:storage,sessionStorage:storage,crypto,performance,setInterval:()=>0,clearInterval,setTimeout,clearTimeout,scrollTo(){},addEventListener(){},alert:v=>assert.fail(v),confirm:()=>true})
const run=code=>runInContext(code,ctx)
const $=id=>document.getElementById(id)
for(const script of document.querySelectorAll('script[src]'))run(readFileSync(script.getAttribute('src'),'utf8'))
async function until(check){
 for(let i=0;i<150;i++){if(check())return;await delay(5)}
 throw Error('Timed out: '+check)
}
await until(()=>$('app').classList.contains('dashboard'))
for(const mode of ['copy','dictate','hearLetter','toCy'])assert($('app').innerHTML.includes(mode))
run('alphabet();stats();special();settings();home()')
run('prefs.auto=false;globalThis.played=[];pronounce=async(item)=>{played.push(item.id);return true}')
await run("start('copy',-1,-1,3)")
assert.equal(run('played.length'),0)
assert($('question').textContent.includes(run('x.ar')))
$('field').value='<img src=x>'
run('check()')
await until(()=>!!$('feedback').querySelector('button'))
await run('next()')
$('field').value='قا'
const before=run('x.id')
run('reviewPrevious()')
await until(()=>document.querySelector('.past'))
assert(document.querySelector('.past').textContent.includes('错误'))
assert(document.querySelector('.past').textContent.includes('<img src=x>'))
assert(!document.querySelector('.past img'))
assert(document.querySelector('.pastKey').textContent.includes(run('records.get(s.last).ar')))
run('reviewDialog.close()')
assert.equal($('field').value,'قا')
assert.equal(run('x.id'),before)
assert.equal(run('played.length'),0)
assert.equal(run('recent.length'),1)
$('field').value=run('x.ar')
run('check()')
await until(()=>!!$('feedback').querySelector('button'))
run('pause();resume();reviewPrevious()')
await until(()=>document.querySelector('.past'))
assert(document.querySelector('.past').textContent.includes('正确'))
run('reviewDialog.close();home();speech.configured=true;sessionStorage.setItem("token","test")')
await run("start('dictate')")
await until(()=>run('started>0'))
assert.equal(run('played.length'),1)
assert(!$('task').textContent.includes(run('x.ar')))
assert.equal($('slots').childNodes.length,0)
run("pause();start('toCy',-1,-1,2)")
const options=()=>[...document.querySelectorAll('#task .grid button')].map(b=>b.textContent)
const labels=options()
assert.equal(labels.length,4)
assert(labels.includes(run('x.cy')))
assert.equal($('question').textContent,run('x.ar'))
run('started-=250;window.choose(0)')
await until(()=>!!$('feedback').querySelector('button'))
await run('next()')
run('reviewPrevious()')
await until(()=>document.querySelector('.past'))
assert.deepEqual([...document.querySelectorAll('.pastOption bdi')].map(b=>b.textContent),labels)
assert.equal(document.querySelectorAll('.pastOption.good').length,1)
run('reviewDialog.close();answer(false)')
await until(()=>!!$('feedback').querySelector('button'))
await run('next()')
assert(document.querySelector('.reviewRound'))
assert.equal(run('recent.length'),4)
run('document.querySelector(".reviewRound").onclick()')
await until(()=>document.querySelector('.past'))
assert(document.querySelector('.past').textContent.includes('不知道'))
document.querySelector('dialog .tools button').onclick()
await until(()=>document.querySelector('.past')?.textContent.includes('第 1 题'))
assert.deepEqual([...document.querySelectorAll('.pastOption bdi')].map(b=>b.textContent),labels)
run('reviewDialog.close();home();start("time");answer(false)')
await until(()=>!!$('feedback').querySelector('button'))
await run('next()')
const initialStart=run('started')
run('reviewPrevious()')
await until(()=>document.querySelector('.past'))
await delay(40)
run('reviewDialog.close()')
assert(run('started')-initialStart>=35)
assert.equal(run('recent.length'),5)
console.log('PASS DOM practice flows, saved history, typed text escaping, silent copy, audio-only dictation, four Cyrillic choices, read-only review and summary')
