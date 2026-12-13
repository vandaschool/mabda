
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
function mode(i){sell=i;[...$('modes').children].forEach((b,j)=>b.classList.toggle('active',i===j));$('submitOrder').textContent=i?'فروش مس':'خرید مس';sync()}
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
 sync();graph(0)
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
 if(['login','register','logout'].includes(op)){history.replaceState(null,'',location.pathname+(op==='logout'?'':'#account'));location.reload();return}
 refresh(d)
 if(op==='order')show('سفارش آزمایشی ثبت شد',balances()+primary('مشاهده سفارش‌ها',"panel('orders')"))
 else panel(page)
 }catch(e){error(e.message)}finally{busy=false}
}
function auth(reg=false){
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
 }else html+=balances()+primary('خرید و فروش',"go('market')")+primary('تبدیل به شمش',"go('shop')")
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
 draft={kind,weight,cost,nonce:crypto.randomUUID()}
 show('بررسی سفارش',row(names[kind],fmt(weight/1000)+' گرم')+(bar?row('ساخت و ارسال',cash(130000))+input('address','نشانی فرضی تحویل، حداقل ۵ حرف'):'')+row(cost<0?'واریز':'پرداخت کل',cash(Math.abs(cost)))+balances()+primary('تأیید سفارش آزمایشی','submitDraft()'))
}
function submitDraft(){apply('order',{...draft,address:$('address')?.value})}
function trade(){const mg=Math.round(num(w.value)*1000);if(!Number.isSafeInteger(mg)||mg<1000)return error('حداقل یک گرم وارد کنید');review(sell?'sell':'buy',mg)}
function choose(g){show('شمش '+fmt(g)+' گرمی',row('قیمت مس',cash(g*priceBuy()))+row('ساخت و ارسال',cash(130000))+primary('خرید مستقیم',"review('bar',"+g*1000+")")+primary('تبدیل از موجودی مس',"review('convert',"+g*1000+")"))}
request('state').then(d=>{refresh(d);if(location.hash==='#account')panel()}).catch(()=>error('ارتباط با سرور برقرار نشد'))
