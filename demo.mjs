import {readFileSync,writeFileSync} from 'node:fs'
const read=f=>readFileSync(f,'utf8')
let html=read('index.html').replace('/manifest.webmanifest','data:application/manifest+json,%7B%7D').replace('/icon.png','').replaceAll('url(/copper.jpg)','url(copper.jpg)')
let js=read('app.js').replaceAll("location.pathname==='/app'","true").replace("location.href='/app';","").replaceAll("location.href='/app';","").replace("button('خروج',\"apply('logout')\")","button('شروع دوباره',\"resetDemo()\")").replace('crypto.randomUUID()','String(Date.now())')
const local=read('holdings.mjs').replace('export function','function')+`
const demoKey='mabda-offline-demo'
let demo=JSON.parse(localStorage.getItem(demoKey)||'null')||{
 user:{name:'demo',id:1,money:4645900,mg:100000},market:{buy:3541,sell:3470,stock:100000000},
 orders:[{id:1,name:'demo',kind:'buy',created:Date.now(),weight:100000,cost:354100,status:'done',address:'',tracking:''}],tickets:[]}
function resetDemo(){if(confirm('دارایی آزمایشی به حالت اولیه برگردد؟')){localStorage.removeItem(demoKey);location.reload()}}
async function request(op,b={}){
 const {user,orders,market}=demo
 if(op==='order'&&!orders.some(o=>o.nonce===b.nonce)){
 const physical=['bar','convert'].includes(b.kind)
 if(physical&&b.address.trim().length<5)throw Error('نشانی فرضی وارد کنید')
 const delta=b.kind==='buy'?b.weight:b.kind==='bar'?0:-b.weight
 if(user.money<b.cost||user.mg+delta<0)throw Error('موجودی کافی نیست')
 user.mg+=delta;user.money-=b.cost
 orders.unshift({...b,delta,name:'demo',id:orders.length+1,created:Date.now(),address:b.address||'',tracking:'',status:physical?'pending':'done'})
 }else if(op==='cancel'){
 const o=orders.find(o=>o.id===b.id)
 if(o?.status==='pending'){o.status='cancelled';user.mg-=o.delta;user.money+=o.cost}
 }
 demo.holdings=holdings(orders,market.sell)
 localStorage.setItem(demoKey,JSON.stringify(demo))
 return structuredClone(demo)
}
`
js=js.slice(0,js.indexOf('async function request'))+local+js.slice(js.indexOf('function refresh'))
js=js.replace("tickets:'پشتیبانی',","").replace("button('پشتیبانی',\"panel('tickets')\")","''").replace('داده‌ها روی سرور ذخیره می‌شوند و مدیر می‌تواند سفارش‌ها و پیام‌ها را ببیند','داده‌های این نسخه فقط در همین مرورگر ذخیره می‌شوند')
html=html.replace('href="/"','href="#"').replace('سفارش‌ها در حساب آزمایشی شما روی سرور ذخیره می‌شوند','سفارش‌ها در همین مرورگر ذخیره می‌شوند').replace('<script src="/app.js"></script>',()=>'<script>'+js+'</script>')
for(const [f,type] of [['copper.jpg','image/jpeg'],['font.woff2','font/woff2']])html=html.replaceAll(f,'data:'+type+';base64,'+readFileSync(f).toString('base64'))
writeFileSync(process.argv[2]||'demo.html',html+'<!--'+read('OFL.txt')+'-->')
