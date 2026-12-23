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
function auth(){
if(screen==='welcome')return `<article class="hero"><small>CREATIVE PRO'S  /  TANZANIA</small><h1>Umekwama kwenye mradi wako?</h1><p>Uliza wenzako kwenye chat, jiunge na kipindi cha moja kwa moja au rudi kwenye rekodi kwa muda wako.</p><b>TSh 2,000 kwa mwezi</b>${btn('register','Fungua akaunti →')}</article>${btn('login','Nina akaunti · Ingia','wide soft')}<h2>Utaanzaje?</h2><article><h3>1. Angalia ratiba</h3><p>Ukijisajili utaona mada na tarehe kabla hujalipa.</p><h3>2. Lipia mwezi mmoja</h3><p>Thibitisha malipo kwenye simu. Snippe ikithibitisha kuwa tumepokea pesa, chat na vipindi vitafunguka.</p><b>Hakuna makato ya moja kwa moja.</b></article>`
const reg=screen==='register'
return '<h1>'+(reg?'Fungua akaunti':'Karibu tena')+'</h1>'+form(screen,(reg?input('name','Jina litakaloonekana kwenye chat','text','','required minlength=2 maxlength=60'):'')+input('email','Barua pepe','email')+input('password','Nenosiri'+(reg?' · herufi 8 au zaidi':''),'password','','required minlength=8'),reg?'Jisajili':'Ingia')+btn(reg?'login':'register',reg?'Nina akaunti':'Fungua akaunti','wide clear')
}
const badge=x=>'<span class="badge '+(x?'yes':'')+'">'+(x?'Hai':'Haijalipiwa')+'</span>'
function session(s,admin=false){
const url=s.url&&/^https:\/\//i.test(s.url)?s.url:null
return `<article><small>${s.replay?'REKODI':'KIPINDI'} · ${dt(s.starts)} EAT</small><h2>${esc(s.title)}</h2>${url?'<a class="wide" rel="noopener noreferrer" href="'+esc(url)+'">'+ic('play-circle')+(s.replay?'Tazama rekodi':'Fungua kiungo cha kipindi')+'</a>':btn('pay','Lipia ili ufungue','wide soft')}${admin?btn('edit:'+s.id,'Hariri','clear')+btn('remove:'+s.id,'Ondoa','clear'):''}</article>`
}
function dashboard(){
const {me,active,recipient}=state, sessions=state.sessions||[],payments=state.payments||[],mine=payments.filter(p=>p.member===user.id),pending=mine.some(p=>p.status==='Inasubiri')
const until=me.expires?'Hadi '+dt(me.expires)+' EAT':me.admin?'Msimamizi':'TSh 2,000 kwa mwezi'
const access=active?'Uanachama hai':pending?'Malipo yanahakikiwa':me.expires?'Muda wako umeisha':'Lipia uanachama'
const up=sessions.filter(s=>!s.replay).reverse(),old=sessions.filter(s=>s.replay)
const next=up.find(s=>Date.parse(s.starts)>=Date.now()-7200000)
const list=p=>'<article><div class="line"><b>'+esc(p.name)+'</b><span class="badge">'+p.status+'</span></div><p>'+esc(p.ref)+' · TSh 2,000<br>'+dt(p.sent)+'</p>'+ (screen==='admin'?esc(p.method):'')+'</article>'
switch(screen){
case 'home':return `<h1>Habari, ${esc(me.name.trim().split(' ')[0])}!</h1>${tile('pay','ribbon',access,pending?'Angalia hali ya ombi':until)}<article class="hero"><small>${next?'KIPINDI KIJACHO':'VIPINDI VYA TECH'}</small><h1>${next?esc(next.title):'Ratiba mpya itaonekana hapa.'}</h1><p>${next?dt(next.starts)+' EAT':'Angalia rekodi za vipindi vilivyopita.'}</p>${btn(next?'sessions':'replays',next?'Angalia ratiba':'Angalia rekodi','wide')}</article>${tile('chat','chatbubbles','Uliza wenzako','Shiriki swali au mradi wako')}<h2>Rekodi za karibuni</h2>${old.slice(0,2).map(s=>session(s)).join('')||'<p>Bado hakuna rekodi.</p>'}`
case 'sessions':return '<h1>Vipindi</h1><p>Saa za Tanzania</p><div class="tabs">'+btn('up','Ratiba',filter==='up'?'dark':'soft')+btn('replays','Rekodi',filter==='replays'?'dark':'soft')+'</div>'+((filter==='up'?up:old).map(s=>session(s)).join('')||'<article>Hakuna vipindi kwenye sehemu hii bado.</article>')
case 'pay':{
const order=mine.find(p=>p.status==='Inasubiri')
return '<h1>Malipo</h1><article class="hero"><small>'+access+'</small><h1>TSh 2,000 / mwezi</h1><p>'+until+'</p></article>'+(me.admin?'Una ruhusa za msimamizi.':order?.ref?'<article>Thibitisha kwenye simu. Kama umeshalipa, usilipe tena.</article>'+btn('check','Angalia malipo'):!enabled?'<article>Malipo bado hayajafunguliwa. Tafadhali usitume pesa.</article>':form('charge','<h3>Lipa kwa simu</h3><p>Tutatumia jina, barua pepe na namba yako kuomba malipo kupitia Snippe. Weka PIN kwenye ujumbe wa mtandao wako pekee.</p>'+input('first','Jina la kwanza')+input('last','Jina la mwisho')+input('phone','Namba ya simu · 07 au 06','tel')+'<p>Mwezi mmoja utaongezwa baada ya malipo. Hakuna makato ya moja kwa moja.</p>',order?'Endelea na ombi':'Lipa TSh 2,000'))+'<h2>Historia yako</h2>'+(mine.map(list).join('')||'Hujalipa bado.')
}
case 'chat':return '<h1>Gumzo la jamii</h1>'+(active?'<section id="messages">Inatafuta ujumbe…</section>'+form('send','<input name="body" aria-label="Ujumbe" placeholder="Andika ujumbe…" required maxlength=1000>',ic('send')+' Tuma','row composer'):'<p>Ukishalipia utaweza kuzungumza na wanachama.</p>'+btn('pay',access))
case 'me':return '<h1>Wasifu</h1><p>'+esc(user.email)+'</p>'+tile('pay','wallet',access,until)+(me.admin?tile('admin','shield-checkmark','Usimamizi','Malipo, wanachama na vipindi'):'')+form('rename',input('name','Jina lako kwenye chat','text',me.name,'required minlength=2 maxlength=60'),'Hifadhi jina')+btn('logout','Toka','wide soft')
case 'admin':if(me.admin){
const waiting=payments.filter(p=>p.status==='Inasubiri')
return '<h1>Usimamizi</h1><article class="hero"><small>JUMLA ILIYOTHIBITISHWA</small><h1>TSh '+(payments.filter(p=>p.status==='Imethibitishwa').length*2000).toLocaleString('en-US')+'</h1>'+state.members.length+' wanachama · '+waiting.length+' maombi</article><h2>Malipo yanayosubiri</h2><p>Snippe ikithibitisha malipo, muda utaongezeka moja kwa moja.</p>'+ (waiting.map(list).join('')||'Hakuna ombi jipya.')+'<details><summary>Historia ya maombi</summary>'+payments.filter(p=>p.status!=='Inasubiri').map(list).join('')+'</details><details><summary>Wanachama</summary>'+state.members.map(m=>'<article>'+esc(m.name)+' '+(m.admin?'Admin':badge(Date.parse(m.expires)>Date.now()))+'<br><small>'+esc(m.id)+'<br>'+(m.expires?dt(m.expires):'')+'</small></article>').join('')+'</details><h2>Vipindi</h2>'+btn('new','Ongeza kipindi')+sessions.map(s=>session(s,true)).join('')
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
function render(){
stop()
const ready=!!state?.me
main.innerHTML='<header><div class="logo" aria-label="Creative PRO\'S"></div>'+(ready?btn('refresh',ic('refresh')+' Sasisha','clear'):user?btn('logout','Toka','clear'):'<span class="badge">Jamii ya tech</span>')+'</header>'+(ready?dashboard()+'<nav>'+tabs.map(([k,i,t])=>btn(k,ic(i)+t,k===screen?'on':'')).join('')+'</nav>':user?form('join',input('name','Jina la kuonyesha kwenye chat','text',user.user_metadata?.name,'required minlength=2 maxlength=60'),'Endelea'):auth())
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
