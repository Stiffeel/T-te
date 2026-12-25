// Package the same sync and voice handlers for Cloudflare Workers.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=name=>readFileSync(name,'utf8')
const table=runInNewContext(read('bank.js')+';records')
const records=Array.from(table,([id,{cy,cue,type,ar}])=>[id,{id,cy,cue,type,ar}])
const schema=read('schema.sql').split(';').map(x=>x.trim()).filter(x=>x.startsWith('CREATE'))
const source=read('speech.mjs')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/worker.mjs',[
 "import {DurableObject} from 'cloudflare:workers'",
 "import {Buffer} from 'node:buffer'",
 "import {createHash,hkdfSync,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'",
 'const records=new Map('+JSON.stringify(records)+')',
 'const schema='+JSON.stringify(schema),
 source.slice(source.indexOf('function derive')).replace('export function speechStore','function speechStore'),
 read('vocab.js'),
 ...['library.mjs','api.mjs'].map(file=>read(file).replace(/^import .*$/gm,'').replaceAll('export function','function')),
 read('worker-entry.mjs')
].join('\n'))
