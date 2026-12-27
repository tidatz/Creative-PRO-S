// Dedicated outbound credentials. Never use the collection key as fallback.
const env = process.env;
const base = "https://api.snippe.sh/v1/payouts";
async function request(url,headers,data) {
  const response=await fetch(url,{headers,redirect:"error",signal:AbortSignal.timeout(10000),
    ...(data ? {method:"POST",body:JSON.stringify(data)} : {})});
  if(!response.ok) throw Error("unavailable");
  return response.json();
}
function match(data,row,destination) {
  const bank=row.channel==="bank", recipient=data?.recipient;
  const amount=data?.amount;
  if(!data || (data.object && data.object!=="payout") ||
    typeof data.reference!=="string" || !/^[\w-]{5,100}$/.test(data.reference) ||
    (row.ref && row.ref!==data.reference) ||
    (amount?.currency??data.currency)!=="TZS" || (amount?.value??amount)!==row.amount ||
    !["pending","completed","failed"].includes(data.status) ||
    (bank ? !["bank","TZ-BANK-B2C"].includes(data.channel?.type??data.channel) ||
      recipient?.bank!==destination.recipient_bank || recipient?.account!==destination.recipient_account :
      data.channel?.type!=="mobile_money" || recipient?.phone!==destination.recipient_phone))
    throw Error("mismatch");
  return data;
}
module.exports=async function payout(req,res) {
  if(process.env.DE_LOCAL_QA==="1"||process.env.VERCEL_ENV==="preview")return res.status(503).json({status:"disabled"});
  res.setHeader("Cache-Control","no-store");
  const deny=(code,error)=>res.status(code).json({error});
  if(req.method!=="POST" || !/^application\/json(?:;|$)/i.test(req.headers["content-type"]||"") ||
     !/^Bearer \S+$/.test(req.headers.authorization||"") || req.headers.origin!==env.CP_SITE || !env.CP_SITE)
    return deny(403,"denied");
  const key=env.SNIPPE_PAYOUT_API_KEY;
  if(!env.CP_GATEWAY_TOKEN) return deny(503,"disabled");
  const {op,id,amount,channel,account,name,bank}=req.body||{};
  const rpc=(op,p={})=>request(env.SUPABASE_URL+"/rest/v1/rpc/de_payout",{
    Authorization:req.headers.authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY,
    "Content-Type":"application/json"},{token:env.CP_GATEWAY_TOKEN,op,p});
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  let claimed=false;
  try {
    if(op==="settings"||op==="save"){
      const {limit,revision}=req.body;
      if(op==="save" && (![limit,revision].every(x=>Number.isSafeInteger(x)&&x>=0)||limit>2147483647))
        return deny(400,"invalid");
      const settings=await rpc(op,op==="save"?{limit,revision}:{});
      const ready=Boolean(env.DE_PAYOUT_ENABLED==="yes"&&key&&key!==env.SNIPPE_API_KEY&&env.DE_PAYOUT_NAME);
      return res.json({...settings,mobile:ready&&/^255[67]\d{8}$/.test(env.DE_PAYOUT_PHONE),
        bank:ready&&!!env.DE_PAYOUT_BANK&&/^\d{5,32}$/.test(env.DE_PAYOUT_ACCOUNT)});
    }
    if(op==="list")return res.json(await rpc("list"));
    if(!key||key===env.SNIPPE_API_KEY||(op==="send"&&env.DE_PAYOUT_ENABLED!=="yes"))return deny(503,"disabled");
    if(!["send","check"].includes(op)||typeof id!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
      return deny(400,"invalid");
    let row=op==="check"?await rpc("get",{id}):null;
    if(row && row.status!=="pending")return res.json(row);
    const mobile=(row?.channel??channel)==="mobile";
    const target=mobile?env.DE_PAYOUT_PHONE:env.DE_PAYOUT_ACCOUNT;
    const destination=mobile?{recipient_phone:target}:{recipient_account:target,recipient_bank:env.DE_PAYOUT_BANK};
    if(!target || !(mobile?/^255[67]\d{8}$/:/^\d{5,32}$/).test(target) ||
       (!mobile && !env.DE_PAYOUT_BANK) || !env.DE_PAYOUT_NAME)return deny(503,"disabled");
    if(op==="send") {
      if(!["bank","mobile"].includes(channel)||account!==target||name!==env.DE_PAYOUT_NAME||
        (!mobile && bank!==env.DE_PAYOUT_BANK)||!Number.isSafeInteger(amount)||amount<1||amount>2147483647||
        req.body.confirm!==id)return deny(400,"invalid");
      row=await rpc("claim",{id,amount,channel,suffix:target.slice(-4)});
      if(row?.status!=="review"||row.request_id!==id||row.amount!==amount||row.channel!==channel)throw Error();
      claimed=true;
      const result=await request(base+"/send",{...headers,"Idempotency-Key":id},
        {amount,channel,...destination,recipient_name:name,metadata:{request_id:id}});
      const {reference}=match(result.data,row,destination);
      row=await rpc("bind",{id,ref:reference});
    }
    if(!row?.ref || !/^[\w-]{5,100}$/.test(row.ref))throw Error();
    const result=await request(base+"/"+row.ref,headers);
    const {status}=match(result.data,row,destination);
    if(status!=="pending")row=await rpc("settle",{id,ref:row.ref,status});
    return res.json(row);
  } catch {
    return deny(claimed?502:409,claimed?"review":"hold");
  }
};
