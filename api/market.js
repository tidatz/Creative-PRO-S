const {createHmac,createHash,timingSafeEqual}=require('node:crypto');
const env=process.env, base='https://api.snippe.sh/v1';
const refOK=r=>typeof r==='string'&&/^[a-zA-Z0-9_-]{5,100}$/.test(r);
const uuid=r=>typeof r==='string'&&/^[a-f0-9-]{36}$/.test(r);
const key=id=>createHash('sha256').update(id).digest('base64url').slice(0,30);
async function call(url,options){const r=await fetch(url,{...options,signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)throw Error('remote_failure');return r.json();}
const sup=(path,body,auth)=>call(env.SUPABASE_URL+path,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',...(auth?{authorization:auth}:{})},body:JSON.stringify(body)});
const gate=(op,data)=>sup('/rest/v1/rpc/de_market_gateway',{token:env.CP_GATEWAY_TOKEN,op,data});
const provider=(path,method='GET',body,id)=>call(base+path,{method,headers:{Authorization:'Bearer '+env.SNIPPE_API_KEY,'Content-Type':'application/json',...(id?{'Idempotency-Key':key(id)}:{})},...(body?{body:JSON.stringify(body)}:{})});
function site(){return env.CP_SITE==='https://creative-pros-tz.vercel.app'?'https://digital-elites.vercel.app':env.CP_SITE;}
async function reconcile(kind,id,reference,who,canBind=false){
 if(!uuid(id)||!refOK(reference))throw Error('invalid_reference');
 const payout=kind==='payout',o=await gate(payout?'withdrawal':'order',{id,who});
 const {data:p}=await provider((payout?'/payouts/':'/payments/')+reference);
 if(!p||p.reference!==reference||p.amount?.currency!=='TZS'||p.amount?.value!==o.amount)throw Error('invalid_amount');
 // A reference received from our own create call or a verified signed webhook can bind an unbound order.
 if(o.reference?o.reference!==reference:!canBind)throw Error('unbound_reference');
 if(p.metadata?.de_id&&p.metadata.de_id!==id)throw Error('invalid_metadata');
 if(payout?(p.object!=='payout'||p.recipient?.phone?.replace(/^\+/,'')!==o.phone):p.payment_type!=='mobile')throw Error('invalid_type');
 let status=p.status;
 if(payout&&status==='pending')status='processing';
 if(!payout&&status==='cancelled')status='voided';
 const updated=await gate(payout?'payout':'payment',{id,who,reference,status,amount:o.amount});
 return {id:updated.id,status:updated.status,amount:updated.amount};
}
async function webhook(req){
 const t=req.headers['x-webhook-timestamp'],sig=req.headers['x-webhook-signature']||'';
 if(!/^\d{10}$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300||!/^[0-9a-f]{64}$/i.test(sig))throw Error('signature');
 const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>65536)throw Error('size');chunks.push(Buffer.from(chunk));}
 const raw=Buffer.concat(chunks),expected=createHmac('sha256',env.SNIPPE_WEBHOOK_SECRET).update(t+'.').update(raw).digest();
 if(!timingSafeEqual(expected,Buffer.from(sig,'hex')))throw Error('signature');
 const e=JSON.parse(raw),m=e.data?.metadata;
 if(!['payment.completed','payment.failed','payment.expired','payment.cancelled','payout.completed','payout.failed'].includes(e.type)||m?.de_market!=='1')return {status:'ignored'};
 return reconcile(e.type.startsWith('payout.')?'payout':'payment',m.de_id,e.data.reference,null,true);
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const send=(n,v)=>res.status(n).json(typeof v==='string'?{status:v}:v);
 if(!['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SNIPPE_API_KEY','SNIPPE_WEBHOOK_SECRET','CP_GATEWAY_TOKEN','CP_SITE'].every(k=>env[k]))return send(503,'closed');
 if(req.method==='GET')return send(200,{status:'ready',checkout:env.DE_MARKET_CHECKOUT==='1',payouts:env.DE_MARKET_PAYOUTS==='1'});
 if(req.method!=='POST')return send(405,'method');
 try{
 if(req.query?.hook==='1')return send(200,await webhook(req));
 const authorization=req.headers.authorization;
 if(!authorization?.startsWith('Bearer '))return send(401,'login');
 const user=await call(env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization}});
 if(!user.id||!user.email_confirmed_at)return send(403,'login');
 const a=await sup('/rest/v1/rpc/de_marketplace',{op:'account',data:{}},authorization);
 if(!a.profile)return send(403,'profile');
 const b=req.body||{},who=user.id;
 if(b.op==='checkout'){
 if(env.DE_MARKET_CHECKOUT!=='1')return send(503,'checkout_closed');
 if(!uuid(b.course)||!/^255[67]\d{8}$/.test(b.phone))return send(400,'details');
 const o=await gate('reserve',{who,course:b.course,phone:b.phone,expected_amount:b.amount});
 if(o.reference)return send(200,await reconcile('payment',o.id,o.reference,who));
 if(o.amount!==b.amount)return send(409,'price_changed');
 // Never retry an unknown creation past the provider's idempotency window.
 if(Date.now()-Date.parse(o.created)>23*3600000)return send(409,'manual_review');
 const {data:p}=await provider('/payments','POST',{payment_type:'mobile',details:{amount:o.amount,currency:'TZS'},phone_number:o.phone,customer:{firstname:a.profile.name,lastname:'Digital Elites',email:user.email},metadata:{de_market:'1',de_id:o.id},webhook_url:site()+'/api/market?hook=1'},o.id);
 if(!refOK(p?.reference))throw Error('reference');
 await gate('payment',{id:o.id,who,reference:p.reference,amount:o.amount,status:'pending'});
 return send(200,await reconcile('payment',o.id,p.reference,who,true));
 }
 if(b.op==='check'){
 const o=await gate('order',{who,id:b.id});return send(200,o.reference?await reconcile('payment',o.id,o.reference,who):{id:o.id,status:o.status,amount:o.amount});
 }
 if(b.op==='payout'){
 if(env.DE_MARKET_PAYOUTS!=='1')return send(503,'payout_closed');
 const o=await gate('withdrawal',{who,id:b.id});
 if(['completed','failed'].includes(o.status))return send(200,{id:o.id,status:o.status,amount:o.amount});
 if(o.reference)return send(200,await reconcile('payout',o.id,o.reference,who));
 if(Date.now()-Date.parse(o.created)>23*3600000)return send(409,'manual_review');
 const {data:p}=await provider('/payouts/send','POST',{amount:o.amount,channel:'mobile',recipient_phone:o.phone,recipient_name:o.recipient,narration:'Digital Elites withdrawal',metadata:{de_market:'1',de_id:o.id},webhook_url:site()+'/api/market?hook=1'},o.id);
 if(!refOK(p?.reference))throw Error('reference');
 await gate('payout',{id:o.id,who,reference:p.reference,amount:o.amount,status:'processing'});
 return send(200,await reconcile('payout',o.id,p.reference,who,true));
 }
 return send(400,'operation');
 }catch(e){return send(e.message==='signature'?401:502,'retry');}
};
