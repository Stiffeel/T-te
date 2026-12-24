// Included by cloud.mjs after shared functions and the public content index.
export class ToteStore extends DurableObject {
 constructor(ctx,env){
 super(ctx,env)
 const sql=ctx.storage.sql
 for(const query of schema)sql.exec(query)
 const db={prepare(query){
 const execute=(...args)=>sql.exec(query,...args.map(a=>Buffer.isBuffer(a)?Uint8Array.from(a).buffer:a))
 return {
 run:execute,
 all:(...args)=>execute(...args).toArray(),
 get(...args){
 const row=execute(...args).toArray()[0]
 if(row?.secret)row.secret=Buffer.from(row.secret)
 return row
 }
 }
 }}
 this.api=createApi({db,records,atomic:f=>ctx.storage.transactionSync(f),
 tokens:(env.TOTE_TOKENS||'').split(',').map(t=>t.trim()),
 origins:(env.TOTE_ORIGINS||'').split(',').map(t=>t.trim())})
 }
 async fetch(request){
 if(Number(request.headers.get('Content-Length'))>100000)return new Response(null,{status:413})
 const body=await request.text()
 if(body.length>100000)return new Response(null,{status:413})
 const {status,headers,body:payload}=await this.api({
 name:new URL(request.url).pathname.slice(1),method:request.method,body,
 origin:request.headers.get('Origin'),authorization:request.headers.get('Authorization')})
 return new Response(payload,{status,headers})
 }
}
export default {fetch(request,env){
 return env.STORE.get(env.STORE.idFromName('tote-v1')).fetch(request)
}}
