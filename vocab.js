// Shared by the browser, Node and the packaged Worker.
globalThis.ToteVocabulary=(()=>{
 const model='gpt-6.2-sol'
 const fields=['raw','ar','cy','la','zh']
 const valid={
 raw:/^[\p{L}\p{M}]{1,64}$/u,
 ar:/^ٴ?[ابپتجچحخدرزسشعفقكگڭلمنھوۇۆۋىەي]{1,63}$/u,
 cy:/^[а-яёәғқңөұүһі]{1,64}$/iu,
 la:/^[\p{Script=Latin}\p{M}'’ʼ-]{1,100}$/u,
 zh:/^[^<>&\p{Cc}\p{Cf}]{1,160}$/u
 }
 function clean(entry){
 const row={}
 for(const k of fields){
 const v=entry?.[k]
 if(typeof v!=='string')return null
 row[k]=v.trim().normalize('NFC')
 if(k==='ar')row.ar=row.ar.replace(/[ٵٶٷ]/gu,c=>'ٴ'+'اوۇ'['ٵٶٷ'.indexOf(c)])
 if(!valid[k].test(row[k]))return null
 }
 return row
 }
 return {model,fields,clean,valid}
})()
