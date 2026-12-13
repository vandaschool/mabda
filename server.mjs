import {holdings} from './holdings.mjs'
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes, scrypt, timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync,mkdirSync} from 'node:fs'
const env=process.env, dir=env.DATA_DIR||'./data'
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(dir+'/market.db')
db.exec(`
PRAGMA busy_timeout=3000;
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,pass TEXT,admin INTEGER DEFAULT 0,money INTEGER DEFAULT 5000000 CHECK(money>=0),mg INTEGER DEFAULT 0 CHECK(mg>=0),blocked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS market(id INTEGER PRIMARY KEY,buy INTEGER,sell INTEGER,stock INTEGER CHECK(stock>=0),paused INTEGER);
INSERT OR IGNORE INTO market VALUES(1,3541,3470,100000000,0);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,kind TEXT,weight INTEGER,delta INTEGER,cost INTEGER,address TEXT,status TEXT,tracking TEXT DEFAULT '',created INTEGER,nonce TEXT,UNIQUE(uid,nonce));
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,message TEXT,reply TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,action TEXT,created INTEGER);
`)
const get=(q,...p)=>db.prepare(q).get(...p),all=(q,...p)=>db.prepare(q).all(...p),run=(q,...p)=>db.prepare(q).run(...p)
const random=()=>randomBytes(32).toString('hex'),hash=x=>createHash('sha256').update(x).digest('hex')
const derive=async(p,s)=>s+':'+(await promisify(scrypt)(p,s,64)).toString('hex')
const check=(v,msg='درخواست نامعتبر است')=>{if(!v)throw new RangeError(msg)}
const equal=(a,b)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)))
const market=()=>get('SELECT * FROM market')
const files={'/app':['index.html','text/html; charset=utf-8'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/icon.png':['icon.png','image/png'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript'],'/copper.jpg':['copper.jpg','image/jpeg'],'/font.woff2':['font.woff2','font/woff2']}
// Make startup fail before the first request if a build omitted a public asset.
const assets = new Map()
for(const [file] of Object.values(files)){
 if(assets.has(file))continue
 const bytes=readFileSync(new URL(file,import.meta.url))
 if(!bytes.length)throw Error('Empty asset: '+file)
 assets.set(file,bytes)
}
const limits=new Map()
setInterval(()=>{limits.clear();run('DELETE FROM sessions WHERE expires<?',Date.now())},60000).unref()
function state(user){
 const data={market:market(),user}
 if(!user)return data
 for(const table of ['orders','tickets']){
 const where=user.admin?'':' WHERE uid=?'
 data[table]=all('SELECT t.*,users.name FROM '+table+' t JOIN users ON t.uid=users.id'+where+' ORDER BY t.id DESC',...user.admin?[]:[user.id])
 }
 if(!user.admin)data.holdings=holdings(data.orders,data.market.sell)
 if(user.admin){
 data.users=all('SELECT id,name,money,mg,blocked FROM users WHERE admin=0')
 data.audit=all('SELECT * FROM audit ORDER BY id DESC LIMIT 50')
 }
 return data
}
function mutate(op,b,u){
 const m=market()
 if(op==='ticket'){
 check(typeof b.message==='string'&&b.message.trim()&&b.message.length<=800)
 run('INSERT INTO tickets(uid,message) VALUES(?,?)',u.id,b.message)
 return
 }
 if(op==='order'){
 check(!u.admin&&!m.paused,'بازار بسته است')
 const {kind,weight,nonce}=b
 check(typeof nonce==='string'&&/^[a-f0-9-]{36}$/.test(nonce))
 if(get('SELECT id FROM orders WHERE uid=? AND nonce=?',u.id,nonce))return
 check(['buy','sell','bar','convert'].includes(kind)&&Number.isSafeInteger(weight)&&(weight>=1000||(kind==='sell'&&weight===u.mg&&weight>0))&&weight<=100000000)
 const bar=['bar','convert'].includes(kind)
 if(bar)check([100000,250000,500000,1000000].includes(weight)&&typeof b.address==='string'&&b.address.trim().length>=5&&b.address.length<=200,'نشانی نمونه را وارد کنید')
 const cost=kind==='sell'?-Math.round(weight*m.sell/1000):(kind==='convert'?0:Math.round(weight*m.buy/1000))+(bar?130000:0)
 check(cost===b.cost,'قیمت تغییر کرد. دوباره سفارش را بررسی کنید')
 const delta=kind==='buy'?weight:kind==='bar'?0:-weight
 const stock=kind==='convert'?0:kind==='sell'?weight:-weight
 check(m.stock+stock>=0,'موجودی انبار کافی نیست')
 check(u.money>=cost&&u.mg+delta>=0,'اعتبار یا موجودی مس کافی نیست')
 run('UPDATE users SET money=money-?,mg=mg+? WHERE id=?',cost,delta,u.id)
 run('UPDATE market SET stock=stock+?',stock)
 run('INSERT INTO orders(uid,kind,weight,delta,cost,address,status,created,nonce) VALUES(?,?,?,?,?,?,?,?,?)',u.id,kind,weight,delta,cost,bar?b.address:'',bar?'pending':'done',Date.now(),nonce)
 return
 }
 if(op==='cancel'){
 const o=get("SELECT * FROM orders WHERE id=? AND status='pending'",b.id)
 check(o&&(u.admin||o.uid===u.id),'لغو این سفارش ممکن نیست')
 run('UPDATE users SET money=money+?,mg=mg-? WHERE id=?',o.cost,o.delta,o.uid)
 if(o.kind==='bar')run('UPDATE market SET stock=stock+?',o.weight)
 run("UPDATE orders SET status='cancelled' WHERE id=?",o.id)
 return
 }
 check(u.admin,'دسترسی ندارید')
 if(op==='market'){
 check([b.buy,b.sell,b.stock].every(Number.isSafeInteger)&&b.sell>0&&b.sell<=b.buy&&b.buy<=1000000&&b.stock>=0&&b.stock<=1e9)
 check(m.stock===b.oldStock,'موجودی تغییر کرد، پنل را تازه کنید')
 run('UPDATE market SET buy=?,sell=?,stock=?,paused=?',b.buy,b.sell,b.stock,Number(!!b.paused))
 }else if(op==='block'){
 run('UPDATE users SET blocked=? WHERE id=? AND admin=0',+!!b.blocked,b.id)
 run('DELETE FROM sessions WHERE uid=?',b.id)
 }else if(op==='reply'){
 check(typeof b.reply==='string'&&b.reply.trim()&&b.reply.length<=800)
 run('UPDATE tickets SET reply=? WHERE id=?',b.reply,b.id)
 }else if(op==='ship'){
 check(typeof b.tracking==='string'&&b.tracking.trim()&&b.tracking.length<=60)
 check(run("UPDATE orders SET status='sent',tracking=? WHERE id=? AND status='pending'",b.tracking,b.id).changes)
 }else check(false)
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 const send=(v,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
 try{
 const path=req.url.split('?')[0]
 if(path==='/health'){
  try{
   const ready=market()
   if(ready && ready.buy>=ready.sell && ready.sell>0 && ready.stock>=0)return send({ok:1})
  }catch(e){console.error('Database readiness error',e.code)}
  return send({ok:0},503)
 }
 if(path==='/app/' || path==='/index.html'){
  const target=path==='/app/'?'/app':'/'
  res.writeHead(308,{Location:target+req.url.slice(path.length)})
  return res.end()
 }
 if(Object.hasOwn(files,path)){
 const [file,type]=files[path];res.setHeader('Content-Type',type);return res.end(assets.get(file))
 }
 if(path!='/api'||req.method!=='POST'||req.headers['x-mabda']!=='1')return send({},404)
 let raw=''
 req.setEncoding('utf8')
 for await(const part of req){raw+=part;check(raw.length<8192)}
 const b=JSON.parse(raw),op=b.op
 const token=hash(req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1]||'')
 const current=()=>get('SELECT id,name,admin,money,mg FROM users JOIN sessions ON uid=id WHERE token=? AND expires>? AND blocked=0',token,Date.now())
 const cookie=value=>res.setHeader('Set-Cookie','sid='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0)+(env.LOCAL_HTTP==='1'?'':'; Secure'))
 if(op==='state')return send(state(current()))
 if(op==='logout'){run('DELETE FROM sessions WHERE token=?',token);cookie('');return send({})}
 if(['login','register'].includes(op)){
 const {name,pass}=b
 check(typeof name==='string'&&/^[a-z0-9_]{3,30}$/.test(name)&&typeof pass==='string'&&pass.length>=12&&pass.length<=128,'نام انگلیسی کوچک و رمز حداقل ۱۲ کاراکتری وارد کنید')
 const ip=req.socket.remoteAddress
 limits.set(ip,(limits.get(ip)||0)+1);check(limits.get(ip)<=30,'یک دقیقه دیگر تلاش کنید')
 const admin=name==='admin'
 if(op==='register'){
 check(!admin&&env.INVITE_CODE?.length>=12&&typeof b.invite==='string'&&equal(env.INVITE_CODE,b.invite),'کد دعوت یا نام کاربری معتبر نیست')
 const key=await derive(pass,random())
 check(run('INSERT OR IGNORE INTO users(name,pass) VALUES(?,?)',name,key).changes,'نام تکراری است')
 }else if(admin){
 check(env.ADMIN_PASSWORD?.length>=16&&equal(pass,env.ADMIN_PASSWORD),'ورود ناموفق بود')
 run("INSERT OR IGNORE INTO users(name,admin,money) VALUES('admin',1,0)")
 }else{
 const row=get('SELECT * FROM users WHERE name=?',name)
 const key=await derive(pass,row?.pass.split(':')[0]||random())
 check(row&&!row.blocked&&equal(key,row.pass),'ورود ناموفق بود')
 }
 const sid=random()
 run('INSERT INTO sessions VALUES(?,?,?)',hash(sid),get('SELECT id FROM users WHERE name=?',name).id,Date.now()+28800000)
 cookie(sid);return send({})
 }
 const user=current();check(user,'دوباره وارد شوید')
 db.exec('BEGIN IMMEDIATE')
 try{
 mutate(op,b,user)
 if(user.admin)run('INSERT INTO audit(action,created) VALUES(?,?)',JSON.stringify({op,id:b.id,buy:b.buy,sell:b.sell,stock:b.stock,paused:b.paused,blocked:b.blocked}),Date.now())
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 send(state(current()))
 }catch(e){send({error:e instanceof RangeError?e.message:'درخواست پردازش نشد'},400)}
})
server.listen(Number(env.PORT||3000),'0.0.0.0',()=>{
 console.log('Mabda listening on port',server.address().port)
})
function stop(){
 const deadline=setTimeout(()=>process.exit(1),10000)
 deadline.unref()
 server.close(()=>{db.close();process.exit(0)})
}
process.once('SIGTERM',stop)
process.once('SIGINT',stop)
