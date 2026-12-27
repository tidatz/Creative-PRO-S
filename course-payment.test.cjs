const assert=require('node:assert/strict'),api=require('./api/payment');
Object.assign(process.env,{DE_COURSE_CHECKOUT:"1",CP_SITE:"https://digital-elites.vercel.app",SNIPPE_API_KEY:"fixture",SNIPPE_WEBHOOK_SECRET:"fixture",CP_GATEWAY_TOKEN:"fixture",SUPABASE_URL:"https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY:"fixture"});
const order={amount:25000,member:"u",product:2,request_id:"course-request",status:"Inasubiri",sent:new Date().toISOString()};
let paid=0,amount=2000,metadata={},submitted=0,status="completed",settlement=null,fees=[];
global.fetch=async (url,opt)=>{
 if(url.endsWith("/user"))return Response.json({id:"u",email_confirmed_at:"ok",email:"test@example.org"});
 if(url.endsWith("/de_access"))return Response.json(true);
 if(url.endsWith("/de_course_reconcile")){
  const d=JSON.parse(opt.body);assert.equal(d.gross,order.amount);
  fees.push(d.fee);
  if(d.result==="completed"&&order.status==="Inasubiri"){paid++;order.status="Imethibitishwa"}
  if(d.result==="reversed")order.status="Imerejeshwa";
  return Response.json(order);
 }
 if(url.endsWith("/de_course_gateway")){
  const d=JSON.parse(opt.body);
  if(d.action==="bind")order.ref=d.reference;
  assert.notEqual(d.action,"settle");
  return Response.json(order);
 }
 if(url.endsWith("/payments")){
  submitted++;const d=JSON.parse(opt.body);
  assert.equal(d.details.amount,25000);assert.equal(d.metadata.order_id,order.request_id);
  assert.match(d.webhook_url,/hook=1&course=1/);assert.equal(opt.headers['Idempotency-Key'],order.request_id);
  return Response.json({data:{reference:"tx_course"}});
 }
 assert(url.endsWith("/payments/tx_course"));
 return Response.json({data:{reference:"tx_course",payment_type:"mobile",amount:{value:amount,currency:"TZS"},status,metadata,settlement}});
};
const {Readable}=require("node:stream"),{createHmac}=require("node:crypto");
const hook=(event,offset=0,invalid=false)=>{
 const body=JSON.stringify(event),time=String(Math.floor(Date.now()/1000)+offset);
 const sig=createHmac("sha256",invalid?"wrong":"fixture").update(time+"."+body).digest("hex");
 return api(Object.assign(Readable.from([Buffer.from(body)]),{method:"POST",query:{course:"1",hook:"1"},
 headers:{"x-webhook-timestamp":time,"x-webhook-signature":sig}}),
 {setHeader(){},status(n){this.n=n;return this},json(){return this.n}});
};
const run=body=>api({method:"POST",headers:{authorization:"Bearer fixture"},query:{course:"1"},body},{setHeader(){},status(n){this.code=n;return this},json(){return this.code}});
(async()=>{
 const form={first:"Test",last:"Client",phone:"255700000000",pid:2,quote:25000,amount:1};
 process.env.VERCEL_ENV="preview";assert.equal(await run(form),503);delete process.env.VERCEL_ENV;
 delete process.env.DE_COURSE_CHECKOUT;assert.equal(await run(form),503);process.env.DE_COURSE_CHECKOUT="1";
 assert.equal(await run({...form,quote:1}),502);
 assert.equal(submitted,0);assert.equal(await run(form),200);
 const check={ref:"tx_course"};
 assert.equal(await run(check),502);metadata.order_id=order.request_id;
 assert.equal(await run(check),502);assert.equal(paid,0);
 const event={type:"payment.completed",data:{reference:"tx_course"}};
 amount=25000;
 assert.equal(await hook(event,-600),401);
 assert.equal(await hook(event,0,true),401);
 assert.equal(await hook({type:"payment.completed",data:{}}),400);
 assert.equal(await hook({type:"payout.completed"}),200);
 assert.equal(paid,0);
 settlement={gross:{currency:"TZS",value:25000},fees:{currency:"TZS",value:250},net:{currency:"TZS",value:24999}};
 assert.equal(await hook(event),502);assert.equal(paid,0);
 settlement.net.value=24750;
 assert.equal(await hook(event),200);
 assert.equal(paid,1);assert.equal(fees[0],250);
 assert.equal(await hook(event),200);
 assert.equal(await hook({event:"payment.completed",reference:"tx_course"}),200);
 assert.equal(await run(check),200);assert.equal(await run(form),200);
 assert.equal(submitted,1);assert.equal(paid,1);
 status="reversed";
 assert.equal(await hook({type:"payment.reversed",data:{reference:"tx_course"}}),200);
 assert.equal(order.status,"Imerejeshwa");assert.equal(paid,1);
 // Already confirmed orders must reconcile despite a sales shutdown.
 delete process.env.DE_COURSE_CHECKOUT;assert.equal(await run(check),200);

 console.log("PASS mock course payment, idempotency, amount and order binding");
})();
