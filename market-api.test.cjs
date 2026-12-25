const assert=require('node:assert/strict'),{Readable}=require('node:stream'),{createHmac}=require('node:crypto');
const handler=require('./api/market');
for(const k of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SNIPPE_API_KEY','SNIPPE_WEBHOOK_SECRET','CP_GATEWAY_TOKEN','CP_SITE'])process.env[k]='fixture';
const id='00000000-0000-4000-8000-000000000001',course='00000000-0000-4000-8000-000000000002',wid='00000000-0000-4000-8000-000000000005';
const order={id,amount:10000,phone:'255700000000',created:new Date().toISOString(),status:'pending'};
let outcome='completed',amount=10000,charged=0,settled=0,authorized=true,payoutCount=0,fee=1000;
const withdrawal={id:wid,scope:'creator',amount:5000,fee_reserved:1000,phone:order.phone,recipient:'Test User',created:new Date().toISOString(),status:'pending'};
let payoutStatus='completed',payoutPhone=order.phone;
global.fetch=async(url,opts)=>{
 let result;
 if(url.endsWith('/auth/v1/user'))result={id,email:'test@example.org',email_confirmed_at:'today'};
 else if(url.endsWith('/de_marketplace'))result={profile:{name:'Test User'}};
 else if(url.endsWith('/de_market_wallet'))result={authorized};
 else if(url.endsWith('/de_market_gateway')){
 const {op,data}=JSON.parse(opts.body);
 if(op==='payment'){if(data.status==='completed'){assert.equal(data.fee,200);settled++;}result={...order,status:data.status,reference:data.reference};}
 else if(op==='reference')result=data.kind==='payment'?id:wid;
 else if(op==='payout_reserve'){assert.equal(data.fee,1000);result=withdrawal;}
 else if(op==='withdrawal')result=withdrawal;
 else if(op==='payout')result={...withdrawal,status:data.status,reference:data.reference};
 else result=order;
 }
 else if(url.endsWith('/payments')){charged++;const b=JSON.parse(opts.body);assert.equal(b.details.amount,10000);assert.equal(opts.headers['Idempotency-Key'].length,30);result={data:{reference:'PAY12345'}};}
 else if(url.endsWith('/payments/PAY12345'))result={data:{reference:'PAY12345',amount:{currency:'TZS',value:amount},payment_type:'mobile',status:outcome,settlement:{gross:{currency:'TZS',value:10000},fees:{currency:'TZS',value:200},net:{currency:'TZS',value:9800}}}};
 else if(url.endsWith('/payouts/fee?amount=5000'))result={data:{currency:'TZS',amount:5000,fee_amount:fee,total_amount:5000+fee}};
 else if(url.endsWith('/payouts/send')){payoutCount++;const b=JSON.parse(opts.body);assert.equal(b.amount,5000);assert.equal(b.recipient_phone,order.phone);assert.equal(opts.headers['Idempotency-Key'].length,30);result={data:{reference:'PAYOUT123'}};}
 else if(url.endsWith('/payouts/PAYOUT123'))result={data:{reference:'PAYOUT123',object:'payout',amount:{currency:'TZS',value:5000},recipient:{phone:payoutPhone},status:payoutStatus,fees:{currency:'TZS',value:1000},total:{currency:'TZS',value:6000}}};
 else throw Error(url);
 return Response.json(result);
};
const res={setHeader(){},status(n){this.n=n;return this;},json(v){return {code:this.n,body:v};}};
const post=(body)=>handler({method:'POST',query:{},headers:{authorization:'Bearer fixture'},body},res);
const hook=(type,data,valid=true,t=Math.floor(Date.now()/1000))=>{
 const raw=JSON.stringify({type,data}),ts=String(t),sig=valid?createHmac('sha256','fixture').update(ts+'.'+raw).digest('hex'):'0'.repeat(64);
 return handler(Object.assign(Readable.from([Buffer.from(raw)]),{method:'POST',query:{hook:'1'},headers:{'x-webhook-timestamp':ts,'x-webhook-signature':sig}}),res);
};
(async()=>{
 assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).code,503);assert.equal(charged,0);
 process.env.DE_MARKET_CHECKOUT='1';
 assert.equal((await post({op:'checkout',course,phone:order.phone,amount:1})).code,409);assert.equal(charged,0);
 amount=1;assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).code,502);assert.equal(settled,0);
 amount=10000;assert.equal((await post({op:'checkout',course,phone:order.phone,amount:10000})).body.status,'completed');assert.equal(settled,1);
 const data={reference:'PAY12345',metadata:{de_market:'1',de_id:id}};
 assert.equal((await hook('payment.completed',data,false)).code,401);assert.equal(settled,1);
 assert.equal((await hook('payment.completed',data,true,Math.floor(Date.now()/1000)-350)).code,401);
 assert.equal((await hook('payment.completed',data)).code,200);assert.equal(settled,2);
 outcome='reversed';assert.equal((await hook('payment.reversed',data)).body.status,'reversed');
 assert.equal((await post({op:'payout',id:wid})).code,503);
 process.env.DE_MARKET_PAYOUTS='1';
 assert.equal((await post({op:'payout_quote',scope:'creator',amount:4999})).code,400);
 authorized=false;assert.equal((await post({op:'payout_quote',scope:'creator',amount:5000})).code,403);authorized=true;
 const q=await post({op:'payout_quote',scope:'creator',amount:5000});assert.deepEqual(q.body,{amount:5000,fee:1000,total:6000});
 const request={op:'payout_request',id:wid,scope:'creator',amount:5000,fee:1000,phone:order.phone,recipient:'Test User'};
 fee=1200;assert.equal((await post(request)).code,409);assert.equal(payoutCount,0);fee=1000;
 assert.equal((await post(request)).body.id,wid);assert.equal(payoutCount,0);
 fee=1200;assert.equal((await post({op:'payout',id:wid})).code,409);assert.equal(payoutCount,0);fee=1000;
 assert.equal((await post({op:'payout',id:wid})).body.status,'completed');assert.equal(payoutCount,1);
 payoutStatus='reversed';assert.equal((await hook('payout.reversed',{reference:'PAYOUT123',metadata:{de_market:'1',de_id:wid}})).body.status,'reversed');
 payoutPhone='255711111111';assert.equal((await hook('payout.reversed',{reference:'PAYOUT123',metadata:{de_market:'1',de_id:wid}})).code,502);
 console.log('PASS mocked checkout, canonical payment, signature/replay, reversals, MFA, payout quote, amount and recipient verification');
})().catch(e=>{console.error(e);process.exitCode=1;});
