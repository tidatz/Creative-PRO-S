/* Node VM UI-flow test with fixture SDK. Not a real browser or Android test. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const local=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
const course={id:'course1',title:'Systems <script>',category:'Dev',description:'Learn <img onerror=1>',creator:'Creator',price:10000,lessons:2,reviews:[{message:'Excellent',name:'Reader',stars:5}]};
let user=null,profile=null,learning=[];
const root={innerHTML:'',querySelector(sel){if(sel==='#search')return search;if(sel==='#course-grid')return grid;return null;}},search={value:''},grid={innerHTML:''},feedback={textContent:''};
const db={auth:{getUser:async()=>({data:{user}}),onAuthStateChange(){},getSession:async()=>({data:{session:user?{access_token:'fixture'}:null}}),signInWithPassword:async()=>{user={id:'learner'};return {data:{user}}},signOut:async()=>{user=null;return {}}},rpc:async(fn,{op,data}={})=>{
 if(fn==='de_market_wallet')return {data:{balance:8000,withdrawals:[]}};
 if(op==='catalog')return {data:[course]};
 if(op==='account')return {data:{profile,learning,community:false,admin:false,courses:[],earnings:0}};
 if(op==='profile'){profile={name:data.name,creator:data.role==='creator'};return {data:profile}};throw Error('Unexpected '+op);
}};
const context=vm.createContext({document:{querySelector:s=>s==='#market'?root:feedback,addEventListener(){}},window:{DEClient:()=>db,print(){}},sessionStorage:local(),localStorage:local(),PUBLIC_URL:'https://fixture.supabase.co',PUBLIC_KEY:'sb_publishable_fixture',fetch:async()=>({json:async()=>({checkout:true,payouts:false})}),URL,URLSearchParams,console,confirm:()=>true,location:{origin:'https://fixture.test'},setTimeout});
vm.runInContext(fs.readFileSync('marketplace.js','utf8'),context);
(async()=>{
 await new Promise(r=>setTimeout(r,15));
 assert.match(root.innerHTML,/Digital Elites Community/);assert.match(root.innerHTML,/community\.html/);
 assert.match(grid.innerHTML,/Systems &lt;script&gt;/);assert.doesNotMatch(grid.innerHTML,/<script>/);
 search.value='nomatch';vm.runInContext('cards()',context);assert.match(grid.innerHTML,/Hakuna courses/);
 search.value='';await vm.runInContext('action("course:course1")',context);assert.match(root.innerHTML,/Jisajili/);
 await vm.runInContext('action("register")',context);assert.match(root.innerHTML,/Learner/);assert.match(root.innerHTML,/Creator/);
 user={id:'learner'};profile={name:'Reader',creator:false};
 await vm.runInContext('refreshAccount(true)',context);assert.match(root.innerHTML,/Nunua course/);
 await vm.runInContext('action("account")',context);assert.match(root.innerHTML,/My courses/);
 await vm.runInContext('action("course:course1")',context);await vm.runInContext('action("buy:course1")',context);assert.match(root.innerHTML,/10,000/);
 learning=[{id:'course1',title:'Systems',total:2,done:2,certificate:'certificate-id'}];
 await vm.runInContext('refreshAccount()',context);assert.match(root.innerHTML,/100%/);await vm.runInContext('action("certificate:course1")',context);assert.match(root.innerHTML,/certificate-id/);
 profile={name:'Creator',creator:true};await vm.runInContext('refreshAccount()',context);assert.match(root.innerHTML,/Creator dashboard/);assert.match(root.innerHTML,/My courses/);
 await vm.runInContext('action("wallet:creator")',context);assert.match(root.innerHTML,/8,000/);assert.match(root.innerHTML,/bado zimefungwa/);
 // OAuth callback and native start route must preserve callback tokens/hash.
 const route=fs.readFileSync('public/auth-route.js','utf8');let target=null;
 for(const [search,hash,wanted] of [['?code=fixture','#','/community.html?code=fixture#'],['','#access_token=fixture','/community.html#access_token=fixture'],['?build=6','',null]]){
  target=null;vm.runInNewContext(route,{URLSearchParams,location:{search,hash,replace:s=>target=s}});assert.equal(target,wanted);
 }
 console.log('PASS fixture UI flow, escaping, account navigation, purchase screen, certificate, creator dashboard, callback and native start route');
})().catch(e=>{console.error(e);process.exitCode=1});
