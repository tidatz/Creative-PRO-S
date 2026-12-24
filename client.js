import {createClient} from '@supabase/supabase-js'
import glyph from './glyph.json'
const $=x=>document.querySelector(x),main=$('main'),toast=$('aside')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ic=x=>'<i aria-hidden="true">'+String.fromCodePoint(glyph[x]||glyph.star)+'</i>'
const btn=(a,t,c='wide')=>'<button type="button" class="'+c+'" data-action="'+a+'">'+t+'</button>'
const input=(k,t,type='text',v='',rules='required')=>'<label>'+t+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+rules+'></label>'
const form=(k,body,label,cls='')=>'<form class="'+cls+'" data-op="'+k+'">'+body+'<button class="'+(cls?'':'wide')+'">'+label+'</button></form>'
const dt=t=>new Date(t).toLocaleString('sw-TZ',{timeZone:'Africa/Dar_es_Salaam',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const tile=(a,i,t,d)=>btn(a,ic(i)+'<span>'+t+'<small>'+d+'</small></span>›','wide tile')
let db,state,user,screen='welcome',stream,timer,epoch=0,busy=false,edit,filter='up',mode='login'
const tabs=[['home','home','Mwanzo'],['sessions','play-circle','Vipindi'],['chat','chatbubbles','Chat'],['pay','wallet','Malipo'],['me','person','Wasifu']]
function notice(t){clearTimeout(timer);toast.hidden=false;toast.textContent=t;timer=setTimeout(()=>toast.hidden=true,5500)}
function fail(e){let m=e.message||'';notice(e.code==='23505'?'Kumbukumbu imetumika au una ombi linalosubiri uhakiki.':/confirm/i.test(m)?'Thibitisha barua pepe yako, kisha ingia tena.':/Invalid login/.test(m)?'Barua pepe au nenosiri si sahihi.':/slow/.test(m)?'Subiri sekunde moja.':/expired/.test(m)?'Muda wako umeisha. Fungua Malipo.':/rate limit/.test(m)?'Subiri kidogo kabla ya kujaribu tena.':'Imeshindikana. Kagua taarifa na mtandao, kisha jaribu tena.')}
async function rpc(op='read',data={}){const r=await db.rpc('cp_app',{op,data});if(r.error)throw r.error;return r.data}
const brand=`<button type="button" class="brand" data-action="start"><span class="mark"></span><span>Digital <em>Elites</em><small>BY CREATIVE PRO’S</small></span></button>`
const photos=['AI','HTML','Canva','Python','Excel','CSS']
const topic=t=>photos.find(x=>new RegExp('\\b'+x+'\\b','i').test(t))||'Tech'
function cover(t){
 const n=photos.indexOf(topic(t))
 return '<div class="cover '+(n<0?'team':'lesson l'+n)+'">'+ic('play-circle')+'</div>'
}
function auth(){
if(screen==='welcome')return `<section class="intro"><div class="pitch"><h1>Jifunze tech.<br><em>Kua pamoja.</em></h1><p>Jamii ya teknolojia kwa Kiswahili.</p><div class="row">${btn('register','Jiunge sasa '+ic('arrow-forward'),'')}<b>TSh 2,000 <span>/ mwezi</span></b></div></div><div class="team photo" role="img" aria-label="Wabunifu wakijifunza pamoja"></div></section>
<section class="topics">${[['hardware-chip-outline','AI','Tumia AI kupanga kazi na kupata mawazo mapya.'],['code-slash-outline','Programu','Jifunze kuandika msimbo na kujenga tovuti.'],['brush-outline','Ubunifu','Buni mabango na picha za mitandao ya kijamii.']].map(([i,t,p])=>'<article><h3>'+ic(i)+t+'</h3><p>'+p+'</p></article>').join('')}</section>
<details><summary>Ninapata nini kwa TSh 2,000?</summary><p>Jiunge na vipindi vya moja kwa moja, tazama rekodi na uliza maswali kwenye chat kwa mwezi mmoja. Unaweza kuangalia ratiba kabla ya kulipa. Hakuna makato ya moja kwa moja.</p></details>`
const reg=screen==='register'
return `<section class="sign"><div class="photo ${reg?'join':'login'}"></div><div class="fields"><h1>${reg?'Fungua akaunti':'Karibu tena'}</h1>${form(screen,(reg?input('name','Jina kamili','text','','placeholder="Jina lako" required minlength=2 maxlength=60 autocomplete=name'):'')+input('email','Barua pepe','email','','required placeholder="Barua pepe" autocomplete=email')+input('password','Nenosiri','password','','required minlength=8 placeholder="Angalau herufi 8" autocomplete='+(reg?'new-password':'current-password'))+(reg?input('confirm','Thibitisha nenosiri','password','','required placeholder="Rudia nenosiri" autocomplete=new-password'):'' )+btn('eye','Onyesha nenosiri','clear eye'),reg?'Jisajili':'Ingia')}<div class="switch">${reg?'Una akaunti?':'Huna akaunti?'} ${btn(reg?'login':'register',reg?'Ingia':'Jisajili','clear')}</div></div></section>`
}
function filters(kind){
 return '<div class="search">'+ic('search-outline')+'<input type="search" placeholder="Tafuta '+kind+'" aria-label="Tafuta '+kind+'"></div><p id="nothing" hidden>Hakuna matokeo.</p>'
}
function members(){
 return '<h1>Orodha ya wanachama</h1>'+filters('kwa jina au ID')+'<div class="tabs">'+['Wote','Hai','Imeisha','Mpya'].map((t,i)=>btn('find:'+t,t,i?'soft':'dark')).join('')+'</div>'+state.members.map(m=>{
 const status=Date.parse(m.expires)>Date.now()?'Hai':m.expires?'Imeisha':'Mpya'
 return '<article class="member line" data-item="'+status+'"><span class="avatar">'+esc(m.name.slice(0,1))+'</span><div><b>'+esc(m.name)+'</b><small>'+esc(m.id.slice(0,8))+' · '+(m.admin?'Msimamizi':m.expires?dt(m.expires):'Bado hajalipa')+'</small></div><span class="badge '+(status==='Hai'?'yes':'')+'">'+status+'</span></article>'}).join('')
}
function stats(){
 const paid=state.payments?.filter(p=>p.status==='Imethibitishwa')||[],m=state.members
 const month=d=>new Date(+d+10800000).toISOString().slice(0,7)
 const counts=Array.from({length:6},(_,i)=>{const d=new Date(Date.now()+10800000);d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i-5);return [d.toLocaleDateString('sw-TZ',{month:'short'}),paid.filter(p=>month(Date.parse(p.reviewed||p.sent))===d.toISOString().slice(0,7)).length]})
 const max=Math.max(1,...counts.map(c=>c[1]))
 return '<h1>Muhtasari wa jamii</h1><section class="stats">'+[['people-outline','Wanachama',m.length],['pulse-outline','Hai',m.filter(x=>Date.parse(x.expires)>Date.now()).length],['cash-outline','Mapato ya mwezi','TSh '+(counts[5][1]*2000).toLocaleString('en-US')]].map(([i,t,v])=>'<article>'+ic(i)+'<small>'+t+'</small><strong>'+v+'</strong></article>').join('')+'</section><article><h3>Malipo yaliyothibitishwa</h3><div class="chart">'+counts.map(([t,v])=>'<div>'+v+'<progress max="'+max+'" value="'+v+'"></progress>'+esc(t)+'</div>').join('')+'</div></article>'+tile('members','people-outline','Wanachama','Tafuta kwa jina au ID')
}
const badge=x=>'<span class="badge '+(x?'yes':'')+'">'+(x?'Hai':'Haijalipiwa')+'</span>'
function session(s,admin=false){
const url=s.url&&/^https:\/\//i.test(s.url)?s.url:null
return `<article data-item="${topic(s.title)}" class="course">${cover(s.title)}<small>${s.replay?'REKODI':'KIPINDI'} · ${dt(s.starts)} EAT</small><h2>${esc(s.title)}</h2>${url?'<a class="wide" rel="noopener noreferrer" href="'+esc(url)+'">'+ic('play-circle')+(s.replay?'Tazama rekodi':'Fungua kiungo cha kipindi')+'</a>':btn('pay','Lipia ili ufungue','wide soft')}${admin?btn('edit:'+s.id,'Hariri','clear')+btn('remove:'+s.id,'Ondoa','clear'):''}</article>`
}
function dashboard(){
const {me,active,recipient}=state, sessions=state.sessions||[],payments=state.payments||[],mine=payments.filter(p=>p.member===user.id),pending=mine.some(p=>p.status==='Inasubiri')
const until=me.expires?'Hadi '+dt(me.expires)+' EAT':me.admin?'Msimamizi':'TSh 2,000 kwa mwezi'
const access=active?'Uanachama hai':pending?'Malipo yanahakikiwa':me.expires?'Muda wako umeisha':'Lipia uanachama'
const up=sessions.filter(s=>!s.replay).reverse(),old=sessions.filter(s=>s.replay)
const next=up.find(s=>Date.parse(s.starts)>=Date.now()-7200000)
const list=p=>'<article><div class="line"><b>'+esc(p.name)+'</b><span class="badge">'+p.status+'</span></div><p>'+esc(p.ref)+' · TSh 2,000<br>'+dt(p.sent)+'</p>'+ (screen==='admin'?esc(p.method):'')+'</article>'
switch(screen){
case 'home':return `<h1>Karibu, ${esc(me.name.trim().split(' ')[0])}!</h1><div class="panels"><article><h3>${ic('checkmark-circle-outline')}Uanachama wako</h3><strong class="status">${active?'Hai':pending?'Inasubiri':'Haujaanza'}</strong><p>${until}</p>${btn('pay',active?'Angalia malipo':access)}</article><article class="next"><h3>${ic('videocam-outline')}Kipindi kijacho</h3><h2>${next?esc(next.title):'Ratiba mpya itaonekana hapa'}</h2><p>${next?dt(next.starts)+' EAT':'Unaweza kutafuta rekodi za awali.'}</p>${btn(next?'sessions':'replays',next?'Angalia ratiba':'Tazama rekodi')}</article></div><div class="line"><h2>Masomo ya karibuni</h2>${btn('replays','Yote →','clear')}</div><section class="grid">${old.slice(0,3).map(s=>session(s)).join('')||'<p>Hakuna rekodi bado.</p>'}</section>${tile('chat','chatbubbles-outline','Gumzo la jamii','Uliza swali au shiriki kazi yako')}`
case 'members':if(me.admin)return members();break
case 'sessions':return '<h1>'+(filter==='up'?'Ratiba ya vipindi':'Vipindi vilivyopita')+'</h1><p>Saa za Tanzania</p><div class="tabs">'+btn('up','Ratiba',filter==='up'?'dark':'soft')+btn('replays','Rekodi',filter==='replays'?'dark':'soft')+'</div>'+filters('kipindi kwa mada')+(filter==='replays'?'<div class="tabs">'+['Zote',...photos,'Tech'].map((t,i)=>btn('find:'+t,t,i?'soft':'dark')).join('')+'</div>':'')+'<section class="grid">'+((filter==='up'?up:old).map(s=>session(s)).join('')||'<article>Hakuna vipindi kwenye sehemu hii bado.</article>')+'</section>'
case 'pay':{
const order=mine.find(p=>p.status==='Inasubiri')
return '<h1>Lipia uanachama</h1><div class="panels"><div><article class="hero"><small>'+access+'</small><h1>TSh 2,000 / mwezi</h1><p>'+until+'</p></article>'+(me.admin?'Una ruhusa za msimamizi.':order?.ref?'<article>Thibitisha kwenye simu. Kama umeshalipa, usilipe tena.</article>'+btn('check','Angalia malipo'):!enabled?'<article>Malipo bado hayajafunguliwa. Tafadhali usitume pesa.</article>':form('charge','<h3>Lipa kwa simu</h3><p>Tutatumia jina, barua pepe na namba yako kuomba malipo kupitia Snippe. Weka PIN kwenye ujumbe wa mtandao wako pekee.</p>'+input('first','Jina la kwanza')+input('last','Jina la mwisho')+input('phone','Namba ya simu · 07 au 06','tel')+'<p>Mwezi mmoja utaongezwa baada ya malipo. Hakuna makato ya moja kwa moja.</p>',order?'Endelea na ombi':'Lipa TSh 2,000'))+'</div><div><h2>Historia ya malipo</h2>'+(mine.map(list).join('')||'Hujalipa bado.')+'</div></div>'
}
case 'chat':return '<h1>Gumzo la jamii</h1>'+(active?'<section id="messages">Inatafuta ujumbe…</section>'+form('send','<input name="body" aria-label="Ujumbe" placeholder="Andika ujumbe…" required maxlength=1000>',ic('send')+' Tuma','row composer'):'<p>Ukishalipia utaweza kuzungumza na wanachama.</p>'+btn('pay',access))
case 'me':return '<h1>Wasifu</h1><p>'+esc(user.email)+'</p>'+tile('pay','wallet',access,until)+(me.admin?tile('admin','shield-checkmark','Usimamizi','Malipo, wanachama na vipindi'):'')+form('rename',input('name','Jina lako kwenye chat','text',me.name,'required minlength=2 maxlength=60'),'Hifadhi jina')+btn('logout','Toka','wide soft')
case 'admin':if(me.admin){
const waiting=payments.filter(p=>p.status==='Inasubiri')
return stats()+'<h2>Malipo yanayosubiri</h2><p>Snippe ikithibitisha malipo, muda utaongezeka moja kwa moja.</p>'+ (waiting.map(list).join('')||'Hakuna ombi jipya.')+'<details><summary>Historia ya maombi</summary>'+payments.filter(p=>p.status!=='Inasubiri').map(list).join('')+'</details><h2>Vipindi</h2>'+btn('new','Ongeza kipindi')+sessions.map(s=>session(s,true)).join('')
}break
case 'editor':if(me.admin)return '<h1>Kipindi</h1>'+form('publish',input('title','Mada','text',edit?.title,'required minlength=3 maxlength=110')+input('starts','Tarehe na saa za Tanzania','datetime-local',edit?new Date(Date.parse(edit.starts)+10800000).toISOString().slice(0,16):'')+input('url','Kiungo cha HTTPS','url',edit?.url)+'<label>Aina<select name="replay"><option value="false">Moja kwa moja</option><option value="true" '+(edit?.replay?'selected':'')+'>Rekodi</option></select></label>','Chapisha')+btn('admin','Ghairi','wide soft')
}
return ''
}
function stop(){epoch++;if(stream)db.removeChannel(stream);stream=null}
async function messages(){
const node=$('#messages');if(!node)return
const {data,error}=await db.from('cp_messages').select('*').order('id',{ascending:false}).limit(100)
if(!node.isConnected)return
if(error){node.textContent='Imeshindikana kupata ujumbe.';return}
const bottom=innerHeight+scrollY>=document.body.scrollHeight-160
node.innerHTML=data.reverse().map(m=>'<div class="bubble '+(m.sender===user.id?'mine':'')+'"><b>'+esc(m.name)+'</b>'+esc(m.body)+'<small>'+dt(m.sent)+'</small>'+(state.me.admin?btn('moderate:'+m.id,'Ondoa','clear'):'')+'</div>').join('')||'<article>Anzisha mazungumzo kwa kuuliza swali.</article>'
if(bottom)scrollTo(0,document.body.scrollHeight)
}
function search(){
const q=main.querySelector('input[type=search]').value.trim().toLowerCase(),v=main.dataset.filter
const items=[...main.querySelectorAll('[data-item]')]
for(const x of items)x.hidden=!(x.textContent.toLowerCase().includes(q)&&(!v||['Zote','Wote'].includes(v)||x.dataset.item===v))
$('#nothing').hidden=!items.length||items.some(x=>!x.hidden)
}
main.oninput=e=>{if(e.target.type==='search')search()}
function render(){
main.dataset.filter=''
stop()
const ready=!!state?.me
main.className=ready?'inside':screen
const menu=[...tabs,...(state?.me?.admin?[['admin','shield-checkmark','Admin']]:[])]
main.innerHTML='<header>'+brand+(ready?btn('refresh',ic('refresh')+' Sasisha','clear'):user?btn('logout','Toka','clear'):screen==='welcome'?'<div class="row">'+btn('login','Ingia','soft')+btn('register','Jiunge','')+'</div>':btn('start','Mwanzo','soft'))+'</header>'+(ready?dashboard()+'<nav>'+menu.map(([k,i,t])=>btn(k,ic((k==='pay'?'card':i)+'-outline')+t,k===screen?'on':'')).join('')+'</nav>':user?form('join',input('name','Jina la kuonyesha kwenye chat','text',user.user_metadata?.name,'required minlength=2 maxlength=60'),'Endelea'):auth())
scrollTo(0,0)
if($('#messages')){
stream=db.channel('cp-'+epoch).on('postgres_changes',{event:'*',schema:'public',table:'cp_messages'},messages).subscribe()
messages()
}
}
async function sync(op='read',data={},dest=screen){
const current=epoch
const next=await rpc(op,data)
if(current!==epoch)return
state=next;screen=dest;render()
}
async function init(){
const {data,error}=await db.auth.getSession()
if(error)throw error
user=data.session?.user
if(user){try{await sync('read',{},'home')}catch(e){main.innerHTML='<h2>Hatukupata taarifa zako.</h2>'+btn('retry','Jaribu tena')+btn('logout','Toka','clear');throw e}}
else render()
}
async function act(k,d,el){
if(k==='start'){if(user&&state?.me)screen='home';else screen='welcome';return render()}
if(k==='eye'){let f=main.querySelector('[name=password]');let type=f.type==='password'?'text':'password';main.querySelectorAll('[name=password],[name=confirm]').forEach(x=>x.type=type);$('.eye').textContent=type==='text'?'Ficha nenosiri':'Onyesha nenosiri';return}
if(k.startsWith('find:')){const v=k.slice(5);main.querySelectorAll('[data-action^="find:"]').forEach(b=>b.className=b.dataset.action===k?'dark':'soft');main.dataset.filter=v;return search()}
if(k==='register'&&d&&d.confirm!==d.password)return notice('Manenosiri hayafanani. Rudia tena.')
if(k==='retry')return init()
if(k==='logout'){await db.auth.signOut({scope:'local'});state=user=null;screen='welcome';return render()}
if(k==='login'||k==='register'){
if(!d){screen=k;return render()}
const arg={email:d.email.trim(),password:d.password}
const res=k==='register'?await db.auth.signUp({...arg,options:{emailRedirectTo:SITE,data:{name:d.name.trim()}}}):await db.auth.signInWithPassword(arg)
if(res.error)throw res.error
if(!res.data.session){screen='login';render();return notice('Angalia barua pepe yako. Baada ya kuthibitisha, rudi hapa uingie.')}
await init()
if(state?.join&&user?.user_metadata?.name)await sync('join',{name:user.user_metadata.name},'home')
return
}
if(!user)return
if(k==='refresh')return sync()
if(k==='join')return sync(k,d,'home')
if(!state?.me)return
if(k==='charge'||k==='check'){
const ref=state.payments?.find(p=>p.member===user.id&&p.status==='Inasubiri')?.ref
if(!ref){
 if(!d)return
 d.phone=d.phone.replace(/[ +()-]/g,'').replace(/^0/,'255')
 if(!/^255[67]\d{8}$/.test(d.phone))return notice('Kagua namba yako ya simu.')
 if(!confirm('Tuma ombi la TSh 2,000 kwa '+d.phone+'?'))return
}
const session=(await db.auth.getSession()).data.session
const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(ref?{ref}:d)})
await sync()
notice(!res.ok?'Hatukuweza kuthibitisha. Kagua historia kabla ya kurudia.':state.payments?.[0]?.status==='Imethibitishwa'?'Malipo yamethibitishwa.':state.payments?.[0]?.status==='Imekataliwa'?'Malipo hayajakamilika.':'Angalia ombi kwenye simu yako.')
return
}
if(k==='send'){if(!d.body.trim())return;await rpc(k,d);el.reset();await messages();scrollTo(0,document.body.scrollHeight);return}
if(k==='publish'){
if(!/^https:\/\//i.test(d.url))return notice('Kiungo kianze na https://')
d.starts=new Date(d.starts+':00+03:00').toISOString();d.replay=d.replay==='true';if(edit)d.id=edit.id
return sync(k,d,'admin')
}
if(d){

await sync(k,d);notice(k==='pay'?'Ombi limepokelewa.':'Taarifa zimehifadhiwa.');return
}
const [op,num]=k.split(':'),id=Number(num)
if(['remove','moderate'].includes(op)){
if(confirm('Ondoa taarifa hii?'))await sync(op,{id})
return
}
if(k==='new'||op==='edit'){edit=state.sessions?.find(s=>s.id===id);screen='editor';return render()}
if(['up','replays','sessions'].includes(k)){filter=k==='replays'?k:'up';k='sessions'}
if(k==='chat'||k==='admin'||k==='pay'||k==='home'||k==='sessions')return sync('read',{},k)
screen=k;render()
}
async function run(...args){if(busy)return;busy=true;toast.hidden=true;try{await act(...args)}catch(e){fail(e)}finally{busy=false}}
main.onclick=e=>{const b=e.target.closest('[data-action]');if(b)run(b.dataset.action)}
main.onsubmit=e=>{e.preventDefault();run(e.target.dataset.op,Object.fromEntries(new FormData(e.target)),e.target)}
window.goBack=()=>{if(busy)return true;if(screen==='welcome'||screen==='home'||state?.join)return false;screen=user?screen==='editor'?'admin':'home':'welcome';render();return true}
setInterval(()=>{if(!document.hidden&&$('#messages')&&!busy){if(!state.me.admin&&Date.parse(state.me.expires)<=Date.now()){state.active=false;state.sessions=[];render()}else messages()}},15000)
const endpoint=SITE+'/api/payment'
let enabled=false
fetch(endpoint).then(r=>{enabled=r.ok;if(screen==='pay'&&enabled&&!main.querySelector('form'))render()}).catch(()=>{})
if(!PUBLIC_URL||!PUBLIC_KEY){main.textContent='Huduma bado haijaunganishwa.'}
else{
db=createClient(PUBLIC_URL,PUBLIC_KEY,{auth:{detectSessionInUrl:location.origin===SITE}})
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){state=user=null;screen='login';render()}})
init().catch(fail)
}
