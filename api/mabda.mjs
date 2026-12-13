// Serverless staging adapter; Docker/SQLite entrypoint remains unchanged.
import pg from 'pg'
import {holdings} from '../holdings.mjs'
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
const env=process.env
pg.types.setTypeParser(20, value => Number(value))
const pool=new pg.Pool({connectionString:env.DATABASE_URL,max:2,connectionTimeoutMillis:10000,idleTimeoutMillis:10000})
pool.on('error', e=>console.error('Idle database connection error',e.code))
const random=()=>randomBytes(32).toString('hex'),hash=x=>createHash('sha256').update(x).digest('hex')
const derive=async(p,s)=>s+':'+(await promisify(scrypt)(p,s,64)).toString('hex')
const check=(v,msg='درخواست نامعتبر است')=>{if(!v)throw new RangeError(msg)}
const equal=(a,b)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)))
function sql(q){let n=0;return q.replace(/\?/g,()=>'$'+(++n))}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(v,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v))}
 if(!env.DATABASE_URL)return send({error:'پایگاه داده تنظیم نشده است'},503)
 if(req.method==='GET'){
  try{const {rows:[m]}=await pool.query('SELECT buy,sell,stock FROM market WHERE id=1')
   if(m&&m.buy>=m.sell&&m.sell>0&&m.stock>=0)return send({ok:1})
  }catch(e){console.error('Database readiness error',e.code)}
  return send({ok:0},503)
 }
 if(req.method!=='POST'||req.headers['x-mabda']!=='1')return send({},404)
 let client, inTx=false
 try{
  let b=req.body
  if(b===undefined){let raw='';req.setEncoding('utf8');for await(const part of req){raw+=part;check(raw.length<8192)}b=JSON.parse(raw)}
  else if(typeof b==='string'||Buffer.isBuffer(b)){check(b.length<8192);b=JSON.parse(b.toString())}
  check(b&&typeof b==='object'&&!Array.isArray(b)&&JSON.stringify(b).length<8192)
  const op=b.op
  if(['login','register'].includes(op)){
   const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket.remoteAddress||'unknown').split(',')[0].trim().slice(0,128)
   const now=Date.now()
   const {rows:[limit]}=await pool.query('INSERT INTO login_limits(ip,window_start,attempts) VALUES($1,$2,1) ON CONFLICT(ip) DO UPDATE SET attempts=CASE WHEN login_limits.window_start<$3 THEN 1 ELSE login_limits.attempts+1 END,window_start=CASE WHEN login_limits.window_start<$3 THEN $2 ELSE login_limits.window_start END RETURNING attempts',[ip,now,now-60000])
   check(limit.attempts<=30,'یک دقیقه دیگر تلاش کنید')
  }
  client=await pool.connect()
  await client.query('BEGIN');inTx=true
  // Serialize staging transactions across Vercel instances to preserve the original SQLite write semantics.
  await client.query('SELECT pg_advisory_xact_lock(683127)')
  const query=(q,...p)=>client.query(sql(q),p)
  const get=async(q,...p)=>(await query(q,...p)).rows[0]
  const all=async(q,...p)=>(await query(q,...p)).rows
  const run=async(q,...p)=>({changes:(await query(q,...p)).rowCount})
  const market=()=>get('SELECT * FROM market WHERE id=1')
  async function state(user){
 const data={market:await market(),user}
 if(!user)return data
 for(const table of ['orders','tickets']){
 const where=user.admin?'':' WHERE uid=?'
 data[table]=await all('SELECT t.*,users.name FROM '+table+' t JOIN users ON t.uid=users.id'+where+' ORDER BY t.id DESC',...user.admin?[]:[user.id])
 }
 if(!user.admin)data.holdings=holdings(data.orders,data.market.sell)
 if(user.admin){
 data.users=await all('SELECT id,name,money,mg,blocked FROM users WHERE admin=0')
 data.audit=await all('SELECT * FROM audit ORDER BY id DESC LIMIT 50')
 }
 return data
}
async function mutate(op,b,u){
 const m=await market()
 if(op==='ticket'){
 check(typeof b.message==='string'&&b.message.trim()&&b.message.length<=800)
 await run('INSERT INTO tickets(uid,message) VALUES(?,?)',u.id,b.message)
 return
 }
 if(op==='order'){
 check(!u.admin&&!m.paused,'بازار بسته است')
 const {kind,weight,nonce}=b
 check(typeof nonce==='string'&&/^[a-f0-9-]{36}$/.test(nonce))
 if(await get('SELECT id FROM orders WHERE uid=? AND nonce=?',u.id,nonce))return
 check(['buy','sell','bar','convert'].includes(kind)&&Number.isSafeInteger(weight)&&(weight>=1000||(kind==='sell'&&weight===u.mg&&weight>0))&&weight<=100000000)
 const bar=['bar','convert'].includes(kind)
 if(bar)check([100000,250000,500000,1000000].includes(weight)&&typeof b.address==='string'&&b.address.trim().length>=5&&b.address.length<=200,'نشانی نمونه را وارد کنید')
 const cost=kind==='sell'?-Math.round(weight*m.sell/1000):(kind==='convert'?0:Math.round(weight*m.buy/1000))+(bar?130000:0)
 check(cost===b.cost,'قیمت تغییر کرد. دوباره سفارش را بررسی کنید')
 const delta=kind==='buy'?weight:kind==='bar'?0:-weight
 const stock=kind==='convert'?0:kind==='sell'?weight:-weight
 check(m.stock+stock>=0,'موجودی انبار کافی نیست')
 check(u.money>=cost&&u.mg+delta>=0,'اعتبار یا موجودی مس کافی نیست')
 await run('UPDATE users SET money=money-?,mg=mg+? WHERE id=?',cost,delta,u.id)
 await run('UPDATE market SET stock=stock+?',stock)
 await run('INSERT INTO orders(uid,kind,weight,delta,cost,address,status,created,nonce) VALUES(?,?,?,?,?,?,?,?,?)',u.id,kind,weight,delta,cost,bar?b.address:'',bar?'pending':'done',Date.now(),nonce)
 return
 }
 if(op==='cancel'){
 const o=await get("SELECT * FROM orders WHERE id=? AND status='pending'",b.id)
 check(o&&(u.admin||o.uid===u.id),'لغو این سفارش ممکن نیست')
 await run('UPDATE users SET money=money+?,mg=mg-? WHERE id=?',o.cost,o.delta,o.uid)
 if(o.kind==='bar')await run('UPDATE market SET stock=stock+?',o.weight)
 await run("UPDATE orders SET status='cancelled' WHERE id=?",o.id)
 return
 }
 check(u.admin,'دسترسی ندارید')
 if(op==='market'){
 check([b.buy,b.sell,b.stock].every(Number.isSafeInteger)&&b.sell>0&&b.sell<=b.buy&&b.buy<=1000000&&b.stock>=0&&b.stock<=1e9)
 check(m.stock===b.oldStock,'موجودی تغییر کرد، پنل را تازه کنید')
 await run('UPDATE market SET buy=?,sell=?,stock=?,paused=?',b.buy,b.sell,b.stock,Number(!!b.paused))
 }else if(op==='block'){
 await run('UPDATE users SET blocked=? WHERE id=? AND admin=0',+!!b.blocked,b.id)
 await run('DELETE FROM sessions WHERE uid=?',b.id)
 }else if(op==='reply'){
 check(typeof b.reply==='string'&&b.reply.trim()&&b.reply.length<=800)
 await run('UPDATE tickets SET reply=? WHERE id=?',b.reply,b.id)
 }else if(op==='ship'){
 check(typeof b.tracking==='string'&&b.tracking.trim()&&b.tracking.length<=60)
 check((await run("UPDATE orders SET status='sent',tracking=? WHERE id=? AND status='pending'",b.tracking,b.id)).changes)
 }else check(false)
}

  const token=hash(req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1]||'')
  const current=()=>get('SELECT id,name,admin,money,mg FROM users JOIN sessions ON uid=id WHERE token=? AND expires>? AND blocked=0',token,Date.now())
  let pendingCookie
  const cookie=value=>{pendingCookie='sid='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0)+'; Secure'}
  const finish=async v=>{await client.query('COMMIT');inTx=false;if(pendingCookie)res.setHeader('Set-Cookie',pendingCookie);return send(v)}
  if(op==='state')return await finish(await state(await current()))
  if(op==='logout'){await run('DELETE FROM sessions WHERE token=?',token);cookie('');return await finish({})}
  if(['login','register'].includes(op)){
   const {name,pass}=b
   check(typeof name==='string'&&/^[a-z0-9_]{3,30}$/.test(name)&&typeof pass==='string'&&pass.length>=12&&pass.length<=128,'نام انگلیسی کوچک و رمز حداقل ۱۲ کاراکتری وارد کنید')
   const admin=name==='admin'
   if(op==='register'){
    check(!admin&&env.INVITE_CODE?.length>=12&&typeof b.invite==='string'&&equal(env.INVITE_CODE,b.invite),'کد دعوت یا نام کاربری معتبر نیست')
    const key=await derive(pass,random())
    check((await run('INSERT INTO users(name,pass) VALUES(?,?) ON CONFLICT(name) DO NOTHING',name,key)).changes,'نام تکراری است')
   }else if(admin){
    check(env.ADMIN_PASSWORD?.length>=16&&equal(pass,env.ADMIN_PASSWORD),'ورود ناموفق بود')
    await run("INSERT INTO users(name,admin,money) VALUES('admin',1,0) ON CONFLICT(name) DO NOTHING")
   }else{
    const row=await get('SELECT * FROM users WHERE name=?',name)
    const key=await derive(pass,row?.pass?.split(':')[0]||random())
    check(row&&!row.blocked&&row.pass&&equal(key,row.pass),'ورود ناموفق بود')
   }
   const sid=random(),user=await get('SELECT id FROM users WHERE name=?',name)
   await run('DELETE FROM sessions WHERE expires<?',Date.now())
   await run('INSERT INTO sessions VALUES(?,?,?)',hash(sid),user.id,Date.now()+28800000)
   cookie(sid);return await finish({})
  }
  const user=await current();check(user,'دوباره وارد شوید')
  await mutate(op,b,user)
  if(user.admin)await run('INSERT INTO audit(action,created) VALUES(?,?)',JSON.stringify({op,id:b.id,buy:b.buy,sell:b.sell,stock:b.stock,paused:b.paused,blocked:b.blocked}),Date.now())
  return await finish(await state(await current()))
 }catch(e){
  if(inTx)try{await client.query('ROLLBACK')}catch{}
  if(!(e instanceof RangeError)&&!(e instanceof SyntaxError))console.error('Request failure',e.code||e.name)
  return send({error:e instanceof RangeError?e.message:'درخواست پردازش نشد'},e instanceof RangeError||e instanceof SyntaxError?400:503)
 }finally{client?.release()}
}
