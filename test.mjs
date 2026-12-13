import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
const invite=randomUUID(),pass=randomUUID(),PORT=19271
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT,ADMIN_PASSWORD:pass,INVITE_CODE:invite,DATA_DIR:mkdtempSync('/tmp/mabda-')},stdio:'inherit'})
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
 for(let i=0;i<60;i++){try{await fetch(url+'/health');break}catch{await new Promise(r=>setTimeout(r,50))}}
 const u=client(),a=client(),v=client()
 await u('register',{name:'tester',invite,pass})
 await v('register',{name:'other',invite,pass})
 await a('login',{name:'admin',pass})
 await u('market',{},false)
 const buy={kind:'buy',weight:100000,cost:354100,nonce:randomUUID()}
 await u('order',{...buy,cost:1},false)
 await Promise.all([u('order',buy),u('order',buy)])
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
 const m=(await a('state')).market
 await a('market',{...m,oldStock:m.stock,paused:true})
 await u('order',{...buy,nonce:randomUUID()},false)
 await a('block',{id:1,blocked:true})
 assert.equal((await u('state')).user,undefined)
 console.log('PASS')
}finally{server.kill()}
