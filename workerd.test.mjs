// Run node workerd.test.mjs then workerd test dist/probe.capnp from the project root.
// Route all subrequests to a transport fixture. No network or user credentials.
import fs from 'node:fs'
import './cloud.mjs'
fs.mkdirSync('dist/probe-store',{recursive:true})
fs.writeFileSync('dist/probe.capnp',"using Workerd = import \"/workerd/workerd.capnp\";\nconst config :Workerd.Config = (\n services = [(name = \"app\", worker = (\n globalOutbound = \"azure-test\", modules = [(name = \"entry.mjs\", esModule = embed \"probe.mjs\")],\n compatibilityDate = \"2025-10-01\", compatibilityFlags = [\"nodejs_compat\"],\n durableObjectNamespaces = [(className = \"ToteStore\", uniqueKey = \"test-durable-real\", enableSql = true)],\n durableObjectStorage = (localDisk = \"data\"),\n bindings = [(name=\"STORE\", durableObjectNamespace=(className=\"ToteStore\")), (name=\"TOTE_TOKENS\", text=\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\")]\n )), (name=\"azure-test\", worker=(compatibilityDate=\"2025-10-01\", modules=[(name=\"test.mjs\",esModule=embed \"azure-test.mjs\")])),(name=\"data\", disk=(path=\"dist/probe-store\", writable=true))]\n);")
fs.writeFileSync('dist/azure-test.mjs',`export default {async fetch(r){
 const body=await r.text()
 if(body.includes('>т<'))return new Response(null,{status:400})
 if(r.headers.get('Ocp-Apim-Subscription-Key')==='r'.repeat(32))return Response.redirect('https://redirect.invalid/',302)
 if(r.url!=='https://eastasia.tts.speech.microsoft.com/cognitiveservices/v1'||r.method!=='POST'||!body.includes('kk-KZ-AigulNeural')||r.headers.get('Ocp-Apim-Subscription-Key')!=='k'.repeat(32))return new Response(null,{status:400})
 return new Response("ID3test-payload",{headers:{"Content-Type":"audio/mpeg"}})
}}`)
let s=fs.readFileSync('dist/worker.mjs','utf8').replace('export default {fetch','const worker={fetch')
s+='\n'
s+=`export default {async test(ctrl,env){
 const call=(name,options={})=>worker.fetch(new Request('https://test.invalid/'+name,{...options,headers:{Authorization:'Bearer '+'a'.repeat(64)}}),env)
 const redirected=await call('speech',{method:'PUT',body:JSON.stringify({region:'eastasia',voice:'kk-KZ-AigulNeural',limit:100000,key:'r'.repeat(32)})})
 if(redirected.status!==422)throw Error('expected redirect rejection')
 let r=await call('speech',{method:'PUT',body:JSON.stringify({region:'eastasia',voice:'kk-KZ-AigulNeural',limit:100000,key:'k'.repeat(32)})})
 if(r.status!==200)throw Error('save '+await r.text())
 r=await call('audio/'+encodeURIComponent('letter-ت'))
 if(r.status!==200)throw Error('audio '+await r.text())
}}`
fs.writeFileSync('dist/probe.mjs',s)
