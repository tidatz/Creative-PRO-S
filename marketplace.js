const root=document.querySelector('#market'), feedback=document.querySelector('#feedback');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=v=>'TZS '+Number(v||0).toLocaleString('en-TZ');
const storage={getItem:k=>sessionStorage.getItem(k)??localStorage.getItem(k),setItem(k,v){const temp=sessionStorage.getItem('de:temp')==='1';(temp?sessionStorage:localStorage).setItem(k,v);(temp?localStorage:sessionStorage).removeItem(k);},removeItem(k){sessionStorage.removeItem(k);localStorage.removeItem(k);}};
const db=window.DEClient(PUBLIC_URL,PUBLIC_KEY,{auth:{storage,detectSessionInUrl:false}});
let catalog=[],account=null,tab='catalog',user=null,selected=null,busy=false,epoch=0;
const button=(action,label,extra='')=>'<button type="button" data-action="'+esc(action)+'" '+extra+'>'+esc(label)+'</button>';
const field=(name,label,type='text',attrs='')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" required '+attrs+'></label>';
const textarea=(name,label,attrs='')=>'<label>'+esc(label)+'<textarea name="'+name+'" required '+attrs+'></textarea></label>';
const form=(action,content,label)=>'<form class="form" data-form="'+action+'">'+content+'<button>'+esc(label)+'</button></form>';
const panel=(title,body)=>'<section class="card"><h2>'+esc(title)+'</h2>'+body+'</section>';
const status=(v)=>feedback.textContent=v;
const err=e=>{const m=e?.message||'';status(m.includes('account_security_required')?'Thibitisha usalama wa akaunti kwenye Community (email au 2FA), kisha rudi hapa.':m.includes('purchase_required')?'Course hii inahitaji malipo yaliyothibitishwa.':m.includes('role_required')?'Chagua role yako.':m.includes('lesson_required')?'Ongeza angalau somo moja.':'Imeshindikana. Jaribu tena au wasiliana na support.');};
async function rpc(op,data={}){const token=epoch;const r=await db.rpc('de_marketplace',{op,data});if(token!==epoch)throw Error('session_changed');if(r.error)throw r.error;return r.data;}
async function loadAccount(){const r=await db.auth.getUser();user=r.data?.user??null;account=user?await rpc('account'):null;}
const promo=()=>'<section class="banner"><div><strong class="accent">Digital Elites Community</strong><p>Ungana na tech builders, chat, live sessions na kujifunza pamoja. Membership fee ipo.</p></div><a class="action" href="/">Join Community</a></section>';
const info=c=>'<p class="tag">'+esc(c.category)+'</p><h3>'+esc(c.title)+'</h3><p>'+esc(c.description)+'</p><p>'+esc(c.creator)+' · '+Number(c.lessons)+' lessons</p><strong>'+money(c.price)+'</strong>';
function renderCatalog(){
 root.innerHTML='<section class="hero"><p class="tag">Digital skills marketplace</p><h1>Jifunze skills. Jenga kesho yako.</h1><p>Chagua course, jifunze kwa kasi yako na pata cheti ukimaliza.</p><a class="action" href="#courses">Explore courses</a></section>'+promo()+'<div class="toolbar" id="courses"><h2>Courses</h2><input type="search" id="search" aria-label="Tafuta courses" placeholder="Tafuta course au category"></div><div class="grid" id="course-grid"></div>';
 cards();root.querySelector('#search').oninput=cards;
}
function cards(){const q=root.querySelector('#search').value.trim().toLowerCase();const shown=catalog.filter(c=>(c.title+' '+c.description+' '+c.category).toLowerCase().includes(q));root.querySelector('#course-grid').innerHTML=shown.map(c=>'<article class="card">'+info(c)+'<div class="actions">'+button('course:'+c.id,'Course details')+'</div>'+c.reviews.slice(0,2).map(r=>'<blockquote>'+esc(r.message)+'<small> — '+esc(r.name)+' · '+Number(r.stars)+'/5</small></blockquote>').join('')+'</article>').join('')||'<p class="empty">Hakuna courses zilizochapishwa zinazolingana bado.</p>';}
function courseView(c){selected=c.id;tab='course';root.innerHTML=button('catalog','← Courses','class="secondary"')+panel(c.title,info(c)+'<div class="actions">'+(user?button('account','My account'):button('login','Ingia au jisajili'))+'</div><p>Malipo ya courses bado hayajawashwa kwenye toleo hili. Hutaombwa malipo mpaka checkout ithibitishwe.</p>')+panel('Testimonials',c.reviews.map(r=>'<blockquote>'+esc(r.message)+' — '+esc(r.name)+' · '+Number(r.stars)+'/5</blockquote>').join('')||'<p>Hakuna testimonials zilizothibitishwa bado.</p>');}
function authView(register=false){root.innerHTML=panel(register?'Fungua account':'Ingia kwenye account yako',form(register?'register':'signin',(register?field('name','Jina','text','minlength="2" maxlength="60"')+'<label>Role<select name="role"><option value="learner">Learner</option><option value="creator">Creator</option></select></label>':'')+field('email','Barua pepe','email','autocomplete="email"')+field('password','Nenosiri','password','minlength="8" autocomplete="'+(register?'new-password':'current-password')+'"'),register?'Jisajili':'Ingia')+button(register?'login':'register',register?'Nina account tayari':'Fungua account','class="secondary"')+' <a href="/">Usalama, Google login na password recovery</a>');}
function profileForm(){const saved=sessionStorage.getItem('de:market-role');return panel('Chagua role yako',form('profile',field('name','Jina','text','minlength="2" maxlength="60" value="'+esc(user?.user_metadata?.name??'')+'"')+'<label>Njia yako<select name="role"><option value="learner">Learner</option><option value="creator" '+(saved==='creator'?'selected':'')+'>Creator</option></select></label>','Hifadhi account'));}
function metric(label,value){return '<article class="card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></article>';}
function renderAccount(){
 if(!user)return authView();if(!account?.profile){root.innerHTML=profileForm()+promo()+button('logout','Toka');return;}
 const a=account,p=a.profile;root.innerHTML='<div class="toolbar"><div><p class="tag">'+(p.creator?'Creator & Learner':'Learner')+'</p><h1>Habari, '+esc(p.name)+'</h1></div>'+button('logout','Toka','class="secondary"')+'</div>'+promo()+'<h2>My courses</h2><div class="grid">'+(a.learning.map(c=>'<article class="card"><h3>'+esc(c.title)+'</h3><progress max="'+Math.max(1,Number(c.total))+'" value="'+Number(c.done)+'"></progress><p>'+Math.round(100*Number(c.done)/Math.max(1,Number(c.total)))+'% · '+Number(c.done)+' / '+Number(c.total)+'</p>'+button('learn:'+c.id,'Endelea kusoma')+(c.certificate?button('certificate:'+c.id,'Cheti','class="secondary"'):'')+'</article>').join('')||'<p class="empty">Courses ulizolipia zitaonekana hapa.</p>')+'</div>'+
 (p.creator?'<div class="toolbar"><h2>Creator dashboard</h2>'+button('create','+ New course')+'</div><div class="grid metrics">'+metric('Mapato ya mauzo',money(a.earnings))+metric('Courses',a.courses.length)+'</div><div class="grid">'+(a.courses.map(c=>'<article class="card"><p class="tag">'+esc(c.status)+'</p><h3>'+esc(c.title)+'</h3><p>'+Number(c.lesson_count)+' lessons · '+Number(c.buyers)+' buyers</p><strong>'+money(c.earnings)+'</strong><div class="actions">'+(c.status==='draft'?button('lesson:'+c.id,'Ongeza somo')+button('submit:'+c.id,'Wasilisha kwa admin','class="secondary"') :'')+button('buyers:'+c.id,'Buyers','class="secondary"')+'</div></article>').join('')||'<p class="empty">Anza kwa kuunda course.</p>')+'</div>':'<h2>Fundisha wengine</h2>'+button('creator','Become a Creator'))+(a.admin?'<div class="toolbar"><h2>Admin</h2>'+button('admin','Admin dashboard')+'</div>':'');
}
async function viewAdmin(){const a=await rpc('admin');root.innerHTML=button('account','← Account','class="secondary"')+'<h1>Admin dashboard</h1><div class="grid metrics">'+metric('Courses',a.courses)+metric('Creators',a.creators)+metric('Accounts',a.learners)+metric('Total course sales',money(a.gross))+metric('Platform commission',money(a.commission))+metric('Community members',a.community_members)+metric('Community subscription revenue',money(a.community_revenue))+'</div><h2>Course approvals</h2><div class="grid">'+(a.review_queue.map(c=>'<article class="card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.description)+'</p>'+button('review_course:'+c.id,'Review lessons')+'</article>').join('')||'<p class="empty">Hakuna courses zinazosubiri.</p>')+'</div><h2>Testimonials</h2><div class="grid">'+(a.testimonials.map(r=>'<article class="card"><p>'+esc(r.message)+'</p><p>'+Number(r.stars)+'/5</p>'+button('approve_review:'+r.course+':'+r.buyer,'Approve')+'</article>').join('')||'<p class="empty">Hakuna testimonials zinazosubiri.</p>')+'</div><p>Withdrawals hazijawashwa; payout provider na accounting policy vinahitaji uthibitisho.</p>';}
async function learn(cid){const c=await rpc('learn',{course:cid});tab='learn';root.innerHTML=button('account','← My courses','class="secondary"')+'<h1>'+esc(c.title)+'</h1>'+c.lessons.map(l=>panel(l.position+'. '+l.title,'<p class="lesson">'+esc(l.body)+'</p>'+button('complete:'+cid+':'+l.id,l.done?'Completed':'Mark complete',l.done?'disabled':''))).join('')+panel('Testimonial',form('review:'+cid,'<label>Rating<select name="stars">'+[5,4,3,2,1].map(n=>'<option>'+n+'</option>').join('')+'</select></label>'+textarea('message','Maoni yako','maxlength="600" minlength="3"'),'Wasilisha maoni'));}
async function refreshAccount(){await loadAccount();tab='account';renderAccount();}
async function action(key){
 const [op,id,arg]=key.split(':');status('');
 if(op==='catalog'){tab='catalog';catalog=await rpc('catalog');return renderCatalog();}
 if(op==='account')return refreshAccount();
 if(op==='course'){const c=catalog.find(c=>c.id===id);if(c)courseView(c);return;}
 if(op==='login'||op==='register')return authView(op==='register');
 if(op==='logout'){epoch++;await db.auth.signOut({scope:'local'});user=account=null;return renderCatalog();}
 if(op==='create'){root.innerHTML=button('account','← Account','class="secondary"')+panel('New course',form('create',field('title','Course title','text','maxlength="120"')+field('category','Category','text','maxlength="60"')+textarea('description','Description','minlength="10" maxlength="4000"')+field('price','Bei (TZS)','number','min="100" max="10000000" step="1"'),'Create draft'));return;}
 if(op==='lesson'){root.innerHTML=button('account','← Account','class="secondary"')+panel('Ongeza somo',form('add_lesson:'+id,field('title','Lesson title','text','maxlength="120"')+textarea('body','Lesson text','maxlength="50000"'),'Hifadhi somo'));return;}
 if(op==='creator'){await rpc('profile',{name:account.profile.name,role:'creator'});return refreshAccount();}
 if(op==='submit'){await rpc('submit',{course:id});status('Course imetumwa kwa admin.');return refreshAccount();}
 if(op==='admin')return viewAdmin();
 if(['publish','return_draft','approve_review'].includes(op)){await rpc(op,{course:id,buyer:arg});return viewAdmin();}
 if(op==='review_course'){const c=await rpc(op,{course:id});root.innerHTML=button('admin','← Admin','class="secondary"')+'<h1>'+esc(c.title)+'</h1>'+c.lessons.map(l=>panel(l.title,'<p class="lesson">'+esc(l.body)+'</p>')).join('')+'<div class="actions">'+button('publish:'+id,'Publish course')+button('return_draft:'+id,'Return draft','class="secondary"')+'</div>';return;}
 if(op==='buyers'){const buyers=await rpc(op,{course:id});root.innerHTML=button('account','← Account','class="secondary"')+'<h1>Course buyers</h1><div class="grid">'+(buyers.map(b=>panel(b.name,'<p>'+money(b.amount)+'</p><progress max="'+Math.max(1,Number(b.total))+'" value="'+Number(b.done)+'"></progress><p>'+Math.round(100*Number(b.done)/Math.max(1,Number(b.total)))+'%</p>')).join('')||'<p class="empty">Hakuna buyers bado.</p>')+'</div>';return;}
 if(op==='learn')return learn(id);
 if(op==='complete'){await rpc('complete',{course:id,lesson:arg});return learn(id);}
 if(op==='certificate'){const c=account.learning.find(c=>c.id===id&&c.certificate);if(c)root.innerHTML=button('account','← Account','class="secondary"')+panel('Certificate of Completion','<p>Digital Elites · Creative PRO’S</p><h1>'+esc(account.profile.name)+'</h1><p>Amekamilisha course: '+esc(c.title)+'</p><p>Certificate ID: '+esc(c.certificate)+'</p><p>Cheti cha kukamilisha masomo; si uthibitisho wa accreditation rasmi.</p>'+button('print','Print / Save PDF'));return;}
 if(op==='print')window.print();
}
async function submit(key,data){
 const [op,id]=key.split(':');
 if(op==='register'){
 sessionStorage.setItem('de:market-role',data.role);
 const r=await db.auth.signUp({email:data.email,password:data.password,options:{emailRedirectTo:location.origin+'/',data:{name:data.name}}});if(r.error)throw r.error;
 if(!r.data.session){status('Thibitisha email yako, kisha ingia kwenye marketplace.');authView();return;}
 user=r.data.user;await rpc('profile',{name:data.name,role:data.role});return refreshAccount();
 }
 if(op==='signin'){const r=await db.auth.signInWithPassword({email:data.email,password:data.password});if(r.error)throw r.error;return refreshAccount();}
 await rpc(op,{...data,course:id});status(op==='review'?'Testimonial imetumwa kwa ukaguzi.':'Imehifadhiwa.');
 if(op==='review')return learn(id);return refreshAccount();
}
async function guard(fn){if(busy)return;busy=true;try{await fn();}catch(e){if(e?.message!=='session_changed')err(e);}finally{busy=false;}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action],[data-tab]');if(!b)return;guard(()=>action(b.dataset.action??b.dataset.tab));});
document.addEventListener('submit',e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();guard(()=>submit(f.dataset.form,Object.fromEntries(new FormData(f))));});
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){epoch++;user=account=null;if(tab!=='catalog')renderCatalog();}});
guard(async()=>{try{catalog=await rpc('catalog');renderCatalog();}catch(e){root.innerHTML='<h1>Digital Skills Marketplace</h1>'+promo()+'<p class="empty">Marketplace haijawashwa kwenye database hii bado.</p>';return;}try{await loadAccount();}catch(e){err(e);}});
