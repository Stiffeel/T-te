// Original trial material. Review before publishing. IDs are stable across reordering.
const records=new Map()
// Reviewed word-level spellings, including occurrences in sentences.
const markedWords=new Set(['іні','тіл','сүт','түн','үй','бір','үш'])
function preserveMarks(text,cy){
 const tokens=cy.toLowerCase().split(/\s+/)
 return text.normalize('NFC').split(/\s+/).map((part,i)=>
 markedWords.has(tokens[i]?.replace(/[.!?]$/,''))&&!part.startsWith('\u0674')?'\u0674'+part:part
 ).join(' ')
}
function add(theme,raw,type='word'){
 for(const line of raw.trim().split('\n')){
 const [text,cy,zh,la]=line.split('|')
 const ar=preserveMarks(text,cy)
 const id=type+'-'+cy
 if(records.has(id))throw Error(id)
 records.set(id,{id,ar,cy,zh,la,theme,type,version:1,source:'原创试练',review:'待复核',license:'未授权再发布',level:'初级',root:cy,affix:null,audio:null})
 }
}
add('家庭',`
انا|ана|母亲|ana
اتا|ата|爷爷|ata
بالا|бала|孩子|bala
اپا|апа|姐姐|apa
اعا|аға|哥哥|ağa
اكە|әке|父亲|äke
ٴىنى|іні|弟弟|ini
قىز|қыз|女孩|qyz
`)
add('学习',`
قازاق|қазақ|哈萨克|qazaq
ٴتىل|тіл|语言|til
مەكتەپ|мектеп|学校|mektep
قالام|қалам|笔|qalam
ساباق|сабақ|课|sabaq
حات|хат|信|hat
ات|ат|马|at
ادام|адам|人|adam
دوس|дос|朋友|dos
بالالار|балалар|孩子们|balalar
`)
add('食物',`
الما|алма|苹果|alma
نان|нан|面包|nan
اس|ас|饭|as
ەت|ет|肉|et
ٴسۇت|сүт|奶|süt
ماي|май|油|mai
تۇز|тұз|盐|tūz
بالىق|балық|鱼|balyq
`)
add('自然',`
كۇن|күн|太阳|kün
اي|ай|月亮|ai
كول|көл|湖|köl
جەر|жер|土地|jer
قار|қар|雪|qar
قاز|қаз|鹅|qaz
قۇس|құс|鸟|qūs
تاس|тас|石头|tas
اعاش|ағаш|树|ağaş
دالا|дала|草原|dala
جەل|жел|风|jel
ٴتۇن|түн|夜晚|tün
گۇل|гүл|花|gül
تاڭ|таң|清晨|tañ
`)
add('生活',`
كوز|көз|眼睛|köz
قول|қол|手|qol
باس|бас|头|bas
اياق|аяқ|脚|aiaq
جول|жол|路|jol
قالا|қала|城市|qala
ٴۇي|үй|家|üi
ەسىك|есік|门|esik
كوشە|көше|街道|köşe
اتام|атам|我的爷爷|atam
انام|анам|我的妈妈|anam
`)
add('描述',`
اق|ақ|白色|aq
قارا|қара|黑色|qara
قىزىل|қызыл|红色|qyzyl
جاسىل|жасыл|绿色|jasyl
كوك|көк|蓝色|kök
جاڭا|жаңа|新的|jaña
جاقسى|жақсы|好的|jaqsy
ۇلكەن|үлкен|大的|ülken
كىشى|кіші|小的|kişi
ٴبىر|бір|一|bir
ەكى|екі|二|eki
ٴۇش|үш|三|üş
تورت|төрт|四|tört
بەس|бес|五|bes
`)
add('短句',`
بۇل الما.|Бұл алма.|这是苹果。|Būl alma.
الما قىزىل.|Алма қызыл.|苹果是红色的。|Alma qyzyl.
قار اق.|Қар ақ.|雪是白色的。|Qar aq.
مەكتەپ ۇلكەن.|Мектеп үлкен.|学校很大。|Mektep ülken.
بۇل مەكتەپ.|Бұл мектеп.|这是学校。|Būl mektep.
بۇل اتام.|Бұл атам.|这是我爷爷。|Būl atam.
بۇل انام.|Бұл анам.|这是我妈妈。|Būl anam.
كۇن جىلى.|Күн жылы.|天气暖和。|Kün jyly.
بۇل قالام.|Бұл қалам.|这是笔。|Būl qalam.
بۇل ٴۇي جاڭا.|Бұл үй жаңа.|这房子是新的。|Būl üi jaña.
قالا ۇلكەن.|Қала үлкен.|城市很大。|Qala ülken.
بۇل اق ات.|Бұл ақ ат.|这是一匹白马。|Būl aq at.
`,'sentence')
const words=[...records.values()].filter(x=>x.type==='word'),sentences=[...records.values()].filter(x=>x.type==='sentence')
const letters=[...'ابپتجچحدرزسشعفقكگڭلمنھوۇۆۋىەي'].map((ar,i)=>{
 const cy='а б п т ж ч х д р з с ш ғ ф қ к г ң л м н һ о ұ в у ы е й'.split(' ')[i]
 // Teaching syllables only. Keep the written answer and the voice prompt separate.
 const cue=({қ:'қы',ғ:'ғы',ң:'аң',и:'иии',й:'иии',е:'ееее',у:'ууу',ұ:'ұн',х:'ха',һ:'һа'})[cy]||('аоұые'.includes(cy)?cy:cy+'і')
 const x={ar,cy,cue,id:'letter-'+ar,type:'letter',zh:'',version:1}
 records.set(x.id,x);return x
})
