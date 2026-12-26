import handler from "./api/payout.js";
import assert from "node:assert/strict";
export async function testPayout(db,as,id){
 const origin='https://fixture.invalid';
 Object.assign(process.env,{CP_SITE:origin,SUPABASE_URL:origin,CP_GATEWAY_TOKEN:'fixture',SNIPPE_PAYOUT_API_KEY:'fixture-out',DE_PAYOUT_PHONE:'255700000000',DE_PAYOUT_NAME:'Fixture',DE_PAYOUT_BANK:'ABSA',DE_PAYOUT_ACCOUNT:'0000000000',DE_PAYOUT_ENABLED:'no'});
 const original=global.fetch;
 let sends=0,scenario='pending',sent;
 global.fetch=async(url,opts)=>{
  const body=opts.body&&JSON.parse(opts.body);
  if(url===origin+'/rest/v1/rpc/de_payout'){
   const result=await db.query("select public.de_payout($1,$2,$3) r",[body.token,body.op,JSON.stringify(body.p)]);
   return {ok:true,json:()=>result.rows[0].r};
  }
  assert.ok(url.startsWith('https://api.snippe.sh/v1/payouts/'));
  if(body){
   sends++;sent=body;
   assert.equal(opts.headers['Idempotency-Key'],body.metadata.request_id);
   if(scenario==='timeout')throw Error();
  }
  const bank=sent.channel==='bank',amount=sent.amount;
  return {ok:true,json:()=>({data:{reference:'test_'+sent.metadata.request_id,status:scenario==='mismatch'?'completed':scenario,
    ...(bank?{channel:'TZ-BANK-B2C',recipient:{account:'0000000000',bank:'ABSA'},amount,currency:'TZS'}:
    {channel:{type:'mobile_money'},recipient:{phone:'255700000000'},amount:{value:scenario==='mismatch'?1:amount,currency:'TZS'}})}})};
 };
 async function run(body,site=origin){
  const res={code:200,setHeader(){},status(n){this.code=n;return this},json(value){this.value=value}};
  await handler({method:'POST',headers:{origin:site,authorization:'Bearer fixture','content-type':'application/json'},body},res);
  return res;
 }
 const send={op:'send',id:id(4),confirm:id(4),amount:5000,channel:'mobile',account:'255700000000',name:'Fixture'};
 await as(1);
 assert.equal((await run(send)).code,503);
 process.env.DE_PAYOUT_ENABLED='yes';
 assert.equal((await run(send)).code,409);
 await db.exec("set cp.aal='aal2'");
 const save={op:'save',limit:10000,revision:0};
 await as(3);assert.equal((await run(save)).code,409);assert.equal((await run(send)).code,409);
 await as(2);
 assert.equal((await run(send)).code,409);
 await as(1);
 await assert.rejects(db.query("select * from cp_private.payouts"));
 await assert.rejects(db.query("select public.de_payout('bad','list','{}')"));
 assert.equal((await run(send,'https://other.invalid')).code,403);
 const settings=()=>run({op:'settings'}).then(r=>r.value);
 assert.equal((await settings()).limit,0);
 assert.equal((await run({...send,cap:10000})).code,409);
 for(const limit of [-1,1.1,'10000',2147483648])assert.equal((await run({...save,limit})).code,400);
 assert.equal((await run(save)).value.remaining,10000);
 assert.equal((await run(save)).code,409);
 assert.equal((await run({...send,amount:11000,cap:99999})).code,409);
 for(const patch of [{account:'255700000001'},{confirm:null},{amount:0}])assert.equal((await run({...send,...patch})).code,400);
 assert.equal(sends,0);
 const pair=await Promise.all([run(send),run(send)]);
 assert.equal(pair.filter(r=>r.value.status==='pending').length,1);
 assert.equal(sends,1);
 const check={op:'check',id:id(4)};
 scenario='mismatch';
 assert.equal((await run(check)).code,409);
 assert.equal((await run({op:'list'})).value[0].status,'pending');
 scenario='completed';
 assert.equal((await run(check)).value.status,'completed');
 scenario='failed';
 assert.equal((await run(check)).value.status,'completed');
 assert.equal((await settings()).remaining,5000);
 assert.equal((await run({...save,revision:1,limit:0})).value.remaining,0);
 assert.equal((await run({...save,revision:2})).value.remaining,5000);
 const advance=()=>db.exec("reset role;update cp_private.payouts set created_at=now()-interval '2 minutes';set role authenticated");
 await advance();
 const bank={...send,channel:'bank',account:'0000000000',bank:'ABSA',id:id(5),confirm:id(5)};
 assert.equal((await run({...bank,amount:5001})).code,409);
 assert.equal((await run(bank)).value.status,'failed');
 await advance();
 assert.equal((await settings()).remaining,5000);
 scenario='completed';
 assert.equal((await run({...bank,id:id(8),confirm:id(8)})).value.status,'completed');
 assert.equal((await settings()).remaining,0);
 await db.exec("reset role;update cp_private.payouts set created_at=now()-interval '25 hours';set role authenticated");
 assert.equal((await settings()).remaining,10000);
 assert.equal((await run(bank)).code,409); // replay after the rolling window
 scenario='timeout';
 assert.equal((await run({...send,id:id(6),confirm:id(6)})).code,502);
 await advance();
 assert.equal((await run({...send,id:id(7),confirm:id(7)})).code,409);
 assert.equal(sends,4);
 await db.exec("reset role;update auth.sessions set created_at=now()-interval '11 minutes';set role authenticated");
 assert.equal((await run({op:'list'})).code,409);
 assert.equal((await run({...save,revision:3})).code,409);
 assert.equal(sends,4);
 global.fetch=original;
 console.log("PASS payout owner, MFA, restricted destination, concurrent send, verification, cap, bank, timeout hold");
}
