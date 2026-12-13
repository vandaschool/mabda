
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('fa-IR'),cash=n=>fmt(n)+' تومان',w=$('weight'),a=$('amount')
let data,sell=0
const price=()=>sell?data.market.sell:data.market.buy
function num(v){return Number(v.replace(/[۰-۹٠-٩]/g,x=>x.charCodeAt(0)%16).replace(/[,٬]/g,'').replace('٫','.'))}
function sync(byMoney=false){
 $('notice').textContent=''
 if(byMoney){let g=Math.floor(num(a.value)*1000/price())/1000;w.value=Number.isFinite(g)?fmt(g):''}
 else a.value=Number.isFinite(num(w.value))?fmt(Math.round(num(w.value)*price())):''
 $('rate').textContent='هر گرم '+cash(price())
}
w.oninput=()=>sync();a.oninput=()=>sync(true)
function mode(i){sell=i;fractions();[...$('modes').children].forEach((b,j)=>b.classList.toggle('active',i===j));$('submitOrder').textContent=i?'فروش مس':'خرید مس';sync()}
function show(t,html){$('err').textContent='';$('title').textContent=t;$('bodyPanel').innerHTML=html;$('modal').showModal()}
function row(k,v){return '<div class="row"><small>'+k+'</small><b>'+v+'</b></div>'}
const periods=['۲۴ ساعت','یک هفته','یک ماه','سه ماه']
function graph(j){
 $('ranges').innerHTML=periods.map((v,i)=>'<button class="'+(i===j?'active':'')+'" onclick="graph('+i+')">'+v+'</button>').join('')
 $('ago').textContent=periods[j]+' قبل'
 const start=Math.round(data.market.buy*[.977,.943,.906,.853][j]),delta=data.market.buy-start
 $('change').textContent='↗ '+fmt(+((data.market.buy/start-1)*100).toFixed(2))+'٪'
 let path='',grid=''
 for(let i=0;i<=120;i++){let t=i/120,y=161-133*t+Math.sin(Math.PI*t)**.4*(23*Math.sin(16*t+j)+14*Math.cos(45*t)+9*Math.sin(129*t+j)+7*Math.cos(231*t));path+=(i?' L':'M')+(52+4.5*i)+' '+y}
 for(let k=0;k<4;k++){let y=28+k*44;grid+='<path d="M52 '+y+'H598" stroke="#ddd" stroke-dasharray="4 5"/><text x="44" y="'+(y+5)+'" fill="#777" font-size="13">'+fmt(Math.round(data.market.buy-k*delta/3))+'</text>'}
 $('plot').innerHTML='<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#df894e" stop-opacity=".35"/><stop offset="1" stop-color="#df894e" stop-opacity="0"/></linearGradient></defs>'+grid+'<path d="'+path+'V195H52Z" fill="url(#fade)"/><path d="'+path+'" stroke="#c46b32" stroke-width="2.6" fill="none"/><circle cx="592" cy="28" r="5" fill="#c46b32"/>'
}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const value=id=>$(id).value
const names={buy:'خرید',sell:'فروش',convert:'تبدیل به شمش',bar:'خرید شمش',pending:'در انتظار ارسال',sent:'ارسال شد',done:'انجام شد',cancelled:'لغو شد'}
const date=t=>new Date(t).toLocaleString('fa-IR')
const input=(id,label,v='',type='text')=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" value="'+esc(v)+'">'
const button=(text,action,cl='line')=>'<button class="'+cl+'" onclick="'+action+'">'+text+'</button>'
const primary=(text,action)=>button(text,action,'btn wide')
function error(msg){$('modal').open?$('err').textContent=msg:$('notice').textContent=msg}
async function request(op,fields={}){
 const response=await fetch('/api',{method:'POST',headers:{'X-Mabda':'1','Content-Type':'application/json'},body:JSON.stringify({op,...fields})})
 const result=await response.json()
 if(result.error)throw Error(result.error)
 return result
}
function refresh(d){
 data=d
 $('current').textContent=fmt(priceBuy())
 $('cards').innerHTML=[100,250,500,1000].map(g=>'<article><img src="copper.jpg" alt="شمش نمونه"><h3>شمش مس '+fmt(g)+' گرمی</h3>'+cash(g*priceBuy()+130000)+primary('انتخاب شمش','choose('+g+')')+'</article>').join('')
 sync();graph(0);dashboard();fractions()
 $('submitOrder').disabled=!!data.market.paused
 if(data.market.paused)$('notice').textContent='معاملات موقتاً بسته است'
}
const priceBuy=()=>data.market.buy
let busy=false
async function apply(op,fields={},page='home'){
 if(busy)return
 busy=true
 try{
 const d=await request(op,fields)
 if(['login','register','logout'].includes(op)){location.replace(op==='logout'?'/':'/app#account');if(location.pathname==='/app'&&op!=='logout')location.reload();return}
 refresh(d)
 if(op==='order')show('سفارش آزمایشی ثبت شد',balances()+primary('مشاهده دارایی',"location.href='/app';$('modal').close();scrollTo(0,0)")+primary('مشاهده سفارش‌ها',"panel('orders')"))
 else panel(page)
 }catch(e){error(e.message)}finally{busy=false}
}
function auth(reg=false){
 if(!window.isSecureContext)return show('اتصال امن برقرار نیست','<p>ورود و ثبت‌نام فقط از طریق HTTPS امکان‌پذیر است. اطلاعات خود را اینجا وارد نکنید.</p>')
 show(reg?'ساخت حساب آزمایشی':'ورود به مبدا','<p>فقط از اطلاعات ساختگی استفاده کنید.</p><form id="auth">'+input('username','نام کاربری انگلیسی کوچک')+input('password','رمز عبور حداقل ۱۲ کاراکتر','','password')+(reg?input('invite','کد دعوت','','password'):'')+'<button class="btn wide">'+(reg?'ثبت‌نام':'ورود')+'</button></form><br>'+button(reg?'قبلاً ثبت‌نام کرده‌ام':'ساخت حساب با کد دعوت','auth('+!reg+')'))
 $('auth').onsubmit=e=>{e.preventDefault();apply(reg?'register':'login',{name:value('username').trim(),pass:value('password'),invite:$('invite')?.value})}
}
function balances(){
 return row('اعتبار آزمایشی',cash(data.user.money))+row('موجودی مس',fmt(data.user.mg/1000)+' گرم')+row('ارزش فروش',cash(Math.round(data.user.mg*data.market.sell/1000)))
}
function panel(tab='home'){
 if(!data?.user)return auth()
 const admin=data.user.admin
 const tabs={home:admin?'گزارش':'دارایی',orders:'سفارش‌ها',tickets:'پشتیبانی',...(admin?{market:'بازار و انبار',users:'کاربران',audit:'رویدادها'}:{})}
 let html='<div class="tabs">'+Object.entries(tabs).map(([k,v])=>button(v,"panel('"+k+"')",tab===k?'active':'')).join('')+'</div>'
 const m=data.market
 if(tab==='home'){
 if(admin){
 const active=data.orders.filter(o=>o.status!=='cancelled')
 html+=row('مشتریان',fmt(data.users.length))+row('مس کاربران به گرم',fmt(data.users.reduce((s,u)=>s+u.mg,0)/1000))+row('موجودی آزاد به گرم',fmt(m.stock/1000))+row('در انتظار ارسال',fmt(active.filter(o=>o.status==='pending').length))+row('خالص سفارش‌ها',cash(active.reduce((s,o)=>s+o.cost,0)))+button('خروجی سفارش‌ها','csv()')
 }else html+=primary('داشبورد دارایی',"location.href='/app';$('modal').close();scrollTo(0,0)")+balances()+primary('خرید و فروش',"go('market')")+primary('تبدیل به شمش',"go('shop')")
 }
 if(tab==='orders')html+=data.orders.map(o=>'<section>'+row('#'+o.id+' · '+o.name,names[o.status])+row(names[o.kind]+' '+fmt(o.weight/1000)+' گرم',cash(Math.abs(o.cost)))+'<small>'+date(o.created)+'</small><p>'+esc(o.address)+' '+esc(o.tracking)+'</p>'+(o.status==='pending'?button('لغو و بازگشت موجودی',"apply('cancel',{id:"+o.id+"},'orders')")+(admin?input('track'+o.id,'کد مرسوله آزمایشی')+primary('ثبت ارسال',"apply('ship',{id:"+o.id+",tracking:value('track"+o.id+"')},'orders')"):''):'')+'</section>').join('')||'<p>هنوز سفارشی ندارید.</p>'
 if(tab==='tickets'){
 if(!admin)html+=input('message','پیام جدید بدون اطلاعات شخصی')+primary('ارسال پیام',"apply('ticket',{message:value('message')},'tickets')")
 html+=data.tickets.map(t=>'<section><b>'+t.name+'</b><p>'+esc(t.message)+'</p>'+(admin?input('reply'+t.id,'پاسخ',t.reply)+primary('ثبت پاسخ',"apply('reply',{id:"+t.id+",reply:value('reply"+t.id+"')},'tickets')"):esc(t.reply||'در انتظار پاسخ'))+'</section>').join('')||'<p>پیامی ثبت نشده است.</p>'
 }
 if(tab==='users')html+=data.users.map(u=>'<section>'+row(u.name,fmt(u.mg/1000)+' گرم · '+cash(u.money))+button(u.blocked?'فعال‌سازی':'مسدودسازی',"apply('block',{id:"+u.id+",blocked:"+!u.blocked+"},'users')")+'</section>').join('')||'<p>هنوز مشتری ندارید.</p>'
 if(tab==='market')html+=input('buy','نرخ خرید مشتری به تومان',m.buy)+input('sell','نرخ فروش مشتری به تومان',m.sell)+input('stock','انبار آزاد به گرم',m.stock/1000)+'<label><input type="checkbox" id="paused" '+(m.paused?'checked':'')+'> توقف معاملات</label>'+primary('ذخیره تنظیمات','saveRates()')
 if(tab==='audit')html+=data.audit.map(x=>'<section>'+date(x.created)+'<div dir="ltr">'+esc(x.action)+'</div></section>').join('')||'<p>رویدادی ثبت نشده است.</p>'
 show((admin?'مدیریت':'حساب من')+' · '+data.user.name,html+'<hr>'+button('تازه‌سازی',"reloadData('"+tab+"')")+button('خروج',"apply('logout')"))
}
function csv(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['id,user,kind,mg,cost,status,created\n'+data.orders.map(o=>[o.id,o.name,o.kind,o.weight,o.cost,o.status,o.created].join(',')).join('\n')],{type:'text/csv'}))
 a.download='orders.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function reloadData(tab){try{refresh(await request('state'));panel(tab)}catch(e){error(e.message)}}
function saveRates(){apply('market',{buy:num(value('buy')),sell:num(value('sell')),stock:Math.round(num(value('stock'))*1000),oldStock:data.market.stock,paused:$('paused').checked})}
function go(id){$('modal').close();location.hash=id;$(id).scrollIntoView()}
function verify(){if(!data?.user)return auth();reloadData('orders')}
function info(){show('درباره مبدا','<p>این محیط برای ارزیابی خرید گرمی و تحویل شمش طراحی شده است. اعتبار، قیمت، نمودار و ارسال همگی آزمایشی‌اند و ارزش مالی ندارند. برای ثبت سفارش از نشانی ساختگی استفاده کنید. داده‌ها روی سرور ذخیره می‌شوند و مدیر می‌تواند سفارش‌ها و پیام‌ها را ببیند. تا قبل از ثبت ارسال، سفارش شمش از پنل سفارش‌ها قابل لغو است.</p>'+button('پشتیبانی',"panel('tickets')"))}
let draft
function review(kind,weight){
 if(!data?.user)return auth()
 if(data.user.admin)return show('پنل مدیریت','برای معامله با حساب مشتری وارد شوید.')
 if(data.market.paused)return show('بازار بسته است','بعداً امتحان کنید.')
 const bar=kind==='convert'||kind==='bar'
 const cost=kind==='sell'?-Math.round(weight*data.market.sell/1000):(kind==='convert'?0:Math.round(weight*priceBuy()/1000))+(bar?130000:0)
 if(kind==='sell'&&weight>data.user.mg)return error('موجودی مس کافی نیست')
 if(cost>data.user.money)return error('اعتبار کافی نیست')
 draft={kind,weight,cost,nonce:crypto.randomUUID()}
 show('بررسی سفارش',row(names[kind],fmt(weight/1000)+' گرم')+row('نرخ هر گرم',cash(kind==='sell'?data.market.sell:priceBuy()))+(bar?row('ساخت و ارسال',cash(130000))+input('address','نشانی فرضی تحویل، حداقل ۵ حرف'):'')+row(cost<0?'واریز':'پرداخت کل',cash(Math.abs(cost)))+balances()+row('مس پس از معامله',fmt((data.user.mg+(kind==='buy'?weight:kind==='bar'?0:-weight))/1000)+' گرم')+row('اعتبار پس از معامله',cash(data.user.money-cost))+primary('تأیید سفارش آزمایشی','submitDraft()'))
}
function submitDraft(){apply('order',{...draft,address:$('address')?.value})}
function trade(){const mg=Math.round(num(w.value)*1000);if(!Number.isSafeInteger(mg)||(mg<1000&&!(sell&&mg>0&&mg===data.user?.mg)))return error('حداقل یک گرم وارد کنید');review(sell?'sell':'buy',mg)}
function choose(g){show('شمش '+fmt(g)+' گرمی',row('قیمت مس',cash(g*priceBuy()))+row('ساخت و ارسال',cash(130000))+primary('خرید مستقیم',"review('bar',"+g*1000+")")+primary('تبدیل از موجودی مس',"review('convert',"+g*1000+")"))}
const inApp=location.pathname==='/app'
if(inApp)document.body.classList.add('app')
function openAccount(){
 if(!inApp&&data?.user&&!data.user.admin)location.href='/app'
 else panel()
}
function fractions(){
 $('fractions').innerHTML=sell&&data?.user?.mg?[25,50,75,100].map(n=>button(n===100?'همه':fmt(n)+'٪','portion('+n+')','')).join(''):''
}
function portion(percent){
 w.value=fmt(Math.floor(data.user.mg*percent/100)/1000)
 sync()
}
function startTrade(side){
 mode(side)
 if(side)portion(100)
 else{w.value='';sync()}
 $('market').scrollIntoView()
 w.focus({preventScroll:true})
}
function dashboard(){
 if(!inApp)return
 const h=data.holdings,u=data.user,m=data.market
 if(!h){
 $('portfolio').innerHTML='<article><h2>اپلیکیشن مبدا</h2>'+primary(u?'مدیریت بازار':'ورود یا ثبت‌نام','panel()')+'</article>'
 return
 }
 const metric=(label,v,color='')=>'<article><small>'+label+'</small><b class="'+color+'">'+v+'</b></article>'
 const pnl=(label,n)=>metric(label,'<bdi>'+(n>0?'+':'')+fmt(n)+'</bdi> تومان',n<0?'negative':'positive')
 const percent=h.basis?' ('+fmt(Math.round(10000*h.profit/h.basis)/100)+'٪)':''
 const age=h.since?fmt(Math.floor((Date.now()-h.since)/86400000))+' روز':'—'
 $('portfolio').innerHTML=`
 <div id="holdHeader" class="row"><h2>دارایی من</h2><button onclick="updatePortfolio()">↻ نرخ آزمایشی · ${new Date().toLocaleTimeString('fa-IR')}</button></div>
 <div class="hold"><small>ارزش فروش مس من</small><strong>${cash(h.value)}</strong>
 <b>${fmt(u.mg/1000)} گرم مس</b>
 <div class="flex">${button('خرید مس','startTrade(0)','btn')}${u.mg?button('فروش مس','startTrade(1)'):''}</div></div>
 <div class="stats">
 ${metric('نرخ خرید هر گرم',cash(m.buy))}${metric('نرخ فروش هر گرم',cash(m.sell))}
 ${pnl('سود و زیان باز'+percent,h.profit)}${metric('اعتبار آزمایشی',cash(u.money))}
 </div>
 <details><summary>جزئیات نگهداری و بازده</summary>
 <div class="stats">${metric('بهای خرید موجودی',cash(h.basis))}${metric('میانگین خرید هر گرم',cash(h.average))}${metric('قدمت قدیمی‌ترین خرید باقی‌مانده',age)}${pnl('سود و زیان فروش‌های قبلی',h.realized)}</div>
 <p>در محاسبه، مس قدیمی‌تر ابتدا فروخته یا تبدیل به شمش می‌شود. سفارش‌های لغوشده در محاسبه لحاظ نمی‌شوند. ارزش موجودی بر اساس نرخ فروش به مبداست. اعتبار و قیمت‌ها آزمایشی‌اند.</p></details>
 <div class="row">${button('تاریخچه معاملات',"panel('orders')")}${button('دریافت شمش',"go('shop')")}</div>`
}
async function updatePortfolio(){
 if(busy||$('modal').open||document.hidden)return
 try{
 const previous=data
 const d=await request('state')
 if(previous!==data||busy||$('modal').open)return
 if(!d.user||d.user.id!==previous.user.id){location.reload();return}
 if(JSON.stringify(previous.market)!==JSON.stringify(d.market)||previous.user.mg!==d.user.mg||previous.user.money!==d.user.money)refresh(d)
 else{
 data=d
 $('holdHeader').querySelector('button').textContent='↻ نرخ آزمایشی · '+new Date().toLocaleTimeString('fa-IR')
 }
 }catch{$('holdHeader').querySelector('button').textContent='نرخ قدیمی · تلاش مجدد'}
}
request('state').then(d=>{
 refresh(d)
 if(inApp&&d.holdings)setInterval(updatePortfolio,15000)
 else if(inApp||location.hash==='#account')panel()
}).catch(e=>{console.error(e);$('portfolio').innerHTML=primary('اتصال مجدد','location.reload()')})
