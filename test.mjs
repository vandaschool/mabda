import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
const invite=randomUUID(),pass=randomUUID(),PORT=19271
const dir=mkdtempSync('/tmp/mabda-')
function start(){
 return spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT,ADMIN_PASSWORD:pass,INVITE_CODE:invite,DATA_DIR:dir},stdio:'inherit'})
}
let server=start()
async function ready(){
 for(let i=0;i<60;i++){
  if(server.exitCode!==null)break
  try{
   const r=await fetch(url+'/health')
   if(r.ok&&(await r.json()).ok===1)return
  }catch{}
  await new Promise(r=>setTimeout(r,50))
 }
 assert.fail('Server did not become ready')
}
const url='http://127.0.0.1:'+PORT
function client(){
 let cookie=''
 return async(op,args={},success=true)=>{
 const r=await fetch(url+'/api',{method:'POST',headers:{cookie,'x-mabda':'1'},body:JSON.stringify({op,...args})})
 cookie=r.headers.get('set-cookie')?.split(';')[0]??cookie
 const d=await r.json()
 assert.equal(r.ok,success,op+':'+JSON.stringify(d))
 return d
 }
}
try{
 await ready()
 for(const path of ['/','/app','/app/','/index.html']){
  const r=await fetch(url+path)
  assert.equal(r.status,200)
  assert.match(await r.text(),/src="\/app.js"/)
 }
 for(const path of ['/app.js','/manifest.webmanifest','/font.woff2','/icon.png','/copper.jpg']){
  const r=await fetch(url+path)
  assert.equal(r.status,200)
  assert.ok((await r.arrayBuffer()).byteLength>0)
 }
 assert.equal((await fetch(url+'/data/market.db')).status,404)
 const db=new DatabaseSync(dir+'/market.db')
 db.exec('UPDATE market SET sell=buy+1')
 assert.equal((await fetch(url+'/health')).status,503)
 db.exec('UPDATE market SET sell=3470')
 db.close()
 const u=client(),a=client(),v=client()
 await u('register',{name:'tester',invite,pass})
 await v('register',{name:'other',invite,pass})
 await a('login',{name:'admin',pass})
 await u('market',{},false)
 const buy={kind:'buy',weight:100000,cost:354100,nonce:randomUUID()}
 await u('order',{...buy,cost:1},false)
 await Promise.all([u('order',buy),u('order',buy)])
 assert.equal((await u('state')).user.mg,100000)
 const stopped=new Promise(resolve=>server.once('exit',resolve))
 server.kill('SIGTERM')
 assert.equal(await stopped,0)
 server=start()
 await ready()
 assert.equal((await u('state')).user.mg,100000)
 const bar={kind:'convert',weight:100000,address:'test address',cost:130000,nonce:randomUUID()}
 const id=(await u('order',bar)).orders[0].id
 assert.equal((await v('state')).orders.length,0)
 await v('cancel',{id},false)
 assert.equal((await u('cancel',{id})).user.money,4645900)
 await u('cancel',{id},false)
 await u('order',{kind:'sell',weight:100000,cost:-347000,nonce:randomUUID()})
 const order=(await u('order',{...bar,nonce:randomUUID(),kind:'bar',cost:484100})).orders[0]
 await a('ship',{id:order.id,tracking:'demo'})
 await u('cancel',{id:order.id},false)
 await u('ticket',{message:'test'})
 await a('reply',{id:1,reply:'ok'})
 assert.equal((await u('state')).tickets[0].reply,'ok')
 await a('market',{buy:4000,sell:3800,stock:99900000,oldStock:99900000})
 await u('order',{...buy,weight:1500,cost:6000,nonce:randomUUID()})
 const partial=await u('order',{kind:'sell',weight:1000,cost:-3800,nonce:randomUUID()})
 assert.equal(partial.holdings.basis,2000)
 assert.equal(partial.holdings.profit,-100)
 const closed=await u('order',{kind:'sell',weight:500,cost:-1900,nonce:randomUUID()})
 assert.equal(closed.holdings.realized,-7400)
 assert.equal(closed.user.mg,0)
 const m=(await a('state')).market
 await a('market',{...m,oldStock:m.stock,paused:true})
 await u('order',{...buy,nonce:randomUUID()},false)
 await a('block',{id:1,blocked:true})
 assert.equal((await u('state')).user,undefined)
 console.log('PASS')
}finally{server.kill()}
import {holdings} from './holdings.mjs'
const result=holdings([{kind:'sell',weight:1500,cost:-6000},{kind:'buy',weight:2000,cost:7000,created:2},{kind:'buy',weight:1000,cost:3000,created:1}],4100)
assert.deepEqual(result,{basis:5250,average:3500,since:2,value:6150,profit:900,realized:1250})
