const assert=require('node:assert/strict'),{Readable}=require('node:stream'),{createHmac}=require('node:crypto');
const handler=require('./api/market');
for(const k of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SNIPPE_API_KEY','SNIPPE_WEBHOOK_SECRET','CP_GATEWAY_TOKEN','CP_SITE'])process.env[k]='fixture';
const id='00000000-0000-4000-8000-000000000001',course='00000000-0000-4000-8000-000000000002';
const order={id,amount:10000,phone:'255700000000',created:new Date().toISOString(),status:'pending'};
let outcome='completed',amount=10000,charged=0,settled=0;
global.fetch=async(url,opts)=>{
 let result;
 if(url.endsWith('/auth/v1/user'))result={id,email:'test@example.org',email_confirmed_at:'today'};
 else if(url.endsWith('/de_marketplace'))result={profile:{name:'Test User'}};
 else if(url.endsWith('/de_market_gateway')){const {op,data}=JSON.parse(opts.body);if(op==='payment'){if(data.status==='completed')settled++;result={...order,status:data.status,reference:data.reference};}else result=order;}
 else if(url.endsWith('/payments')){charged++;const b=JSON.parse(opts.body);assert.equal(b.details.amount,10000);assert.equal(opts.headers['Idempotency-Key'].length,30);result={data:{reference:'PAY12345'}};}
 else if(url.endsWith('/payments/PAY12345'))result={data:{reference:'PAY12345',amount:{currency:'TZS',value:amount},payment_type:'mobile',status:outcome}};
 else throw Error(url);
 return Response.json(result);
};
const res={setHeader(){},status(n){this.n=n;return this;},json(v){return {code:this.n,body:v};}};
const post=(body)=>handler({method:'POST',query:{},headers:{authorization:'Bearer fixture'},body},res);
(async()=>{
 assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).code,503);assert.equal(charged,0);
 process.env.DE_MARKET_CHECKOUT='1';
 assert.equal((await post({op:'checkout',course,phone:order.phone,amount:1})).code,409);assert.equal(charged,0);
 amount=1;assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).code,502);assert.equal(settled,0);
 amount=10000;assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).body.status,'completed');assert.equal(settled,1);
 const ts=String(Math.floor(Date.now()/1000)),raw=JSON.stringify({type:'payment.completed',data:{reference:'PAY12345',metadata:{de_market:'1',de_id:id}}});
 const hook=sig=>handler(Object.assign(Readable.from([Buffer.from(raw)]),{method:'POST',query:{hook:'1'},headers:{'x-webhook-timestamp':ts,'x-webhook-signature':sig}}),res);
 assert.equal((await hook('0'.repeat(64))).code,401);assert.equal(settled,1);
 assert.equal((await hook(createHmac('sha256','fixture').update(ts+'.'+raw).digest('hex'))).code,200);assert.equal(settled,2);
 assert.equal((await post({op:'payout',id})).code,503);
 console.log('PASS market checkout disabled by default, price confirmation, canonical provider amount, signature, payout lock');
})().catch(e=>{console.error(e);process.exitCode=1;});
