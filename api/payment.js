const { createHmac, timingSafeEqual } = require("node:crypto");
const env = process.env;
async function call(url, options) {
  const r = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
  if (!r.ok) throw Object.assign(Error("request failed"), { status: r.status });
  return r.json();
}
function dispatch(course,action,args) {
  return call(env.SUPABASE_URL + "/rest/v1/rpc/" + (course?"de_course_gateway":"cp_gateway"), {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token: env.CP_GATEWAY_TOKEN, action, ...args }),
  });
}
function courseReconcile(reference,result,gross,fee) {
  return call(env.SUPABASE_URL+"/rest/v1/rpc/de_course_reconcile",{
    method:"POST",headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({token:env.CP_GATEWAY_TOKEN,reference,result,gross,fee})
  });
}
function settlementFee(settlement,gross){
 if(settlement==null)return null;
 const parts=[settlement.gross,settlement.fees,settlement.net];
 if(!parts.every(p=>p?.currency==="TZS"&&Number.isSafeInteger(p.value)&&p.value>=0)||
    parts[0].value!==gross||parts[0].value-parts[1].value!==parts[2].value)throw Error("invalid_settlement");
 return parts[1].value;
}
const payment = "https://api.snippe.sh/v1/payments";
const headers = () => ({
  Authorization: "Bearer " + env.SNIPPE_API_KEY,
  "Content-Type": "application/json",
});
function validRef(ref) {
  return typeof ref === "string" && /^[a-zA-Z0-9_-]{5,100}$/.test(ref);
}
async function verifyPayment(course,reference,who) {
  const gateway=dispatch.bind(null,course);
  if (!validRef(reference)) throw Error();
  const p = await gateway("lookup", { reference, who });
  if (p.ref !== reference || !p.request_id || (who && p.member !== who)) throw Error();
  if(course && (!Number.isSafeInteger(p.amount)||p.amount<=0||!p.product))throw Error();
  if (!course && p.status !== "Inasubiri") return p.status;
  const { data } = await call(payment + "/" + reference, {
    headers: headers(),
  });
  if (course && data.metadata?.order_id !== p.request_id) throw Error();
  if (data.reference !== reference ||
      (data.metadata?.order_id != null && data.metadata.order_id !== p.request_id)) throw Error();
  if(course){
    if(data.amount?.value!==p.amount||data.amount?.currency!=="TZS"||data.payment_type!=="mobile")throw Error("invalid_course_amount");
    if(!["completed","pending","expired","failed","reversed","cancelled"].includes(data.status))throw Error("invalid_course_status");
    if(data.status==="pending")return p.status;
    const fee=data.status==="completed"||data.status==="reversed"?settlementFee(data.settlement,p.amount):null;
    return (await courseReconcile(reference,data.status,p.amount,fee)).status;
  }
  if (["expired", "failed"].includes(data.status))
    return (await gateway("settle", { reference, result: data.status })).status;
  if (data.status === "pending") return p.status;
  if (
    data.status !== "completed" ||
    data.amount?.value !== (course?p.amount:2000) ||
    data.amount?.currency !== "TZS" ||
    data.payment_type !== "mobile"
  )
    throw Error();
  return (await gateway("settle", { reference, result: data.status })).status;
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "https://creativepros.invalid");
  res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST,GET,OPTIONS");
  const course=req.query?.course==="1";
  const gateway=dispatch.bind(null,course);
  const verify=verifyPayment.bind(null,course);
  const send = (n, status) => res.status(n).json({ status });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (env.DE_LOCAL_QA==="1"||env.VERCEL_ENV==="preview") return send(503,"closed");
  if (
    ![
      "SNIPPE_API_KEY",
      "SNIPPE_WEBHOOK_SECRET",
      "CP_GATEWAY_TOKEN",
      "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_URL",
      "CP_SITE",
    ].every((k) => env[k])
  )
    return send(503, "closed");
  if (req.method === "GET") return course&&env.DE_COURSE_CHECKOUT!=="1"?send(503,"closed"):send(200,"ready");
  if (req.method !== "POST") return send(405, "error");
  try {
    if (req.query.hook === "1") {
      const t = req.headers["x-webhook-timestamp"],
        sig = req.headers["x-webhook-signature"] || "";
      if (
        !/^\d{10}$/.test(t) ||
        Math.abs(Date.now() / 1000 - Number(t)) > 300 ||
        !/^[0-9a-f]{64}$/i.test(sig)
      )
        return send(401, "invalid");
      const parts = [];
      let n = 0;
      for await (const chunk of req) {
        n += chunk.length;
        if (n > 65536) return send(413, "size");
        parts.push(Buffer.from(chunk));
      }
      const raw = Buffer.concat(parts);
      const expected = createHmac("sha256", env.SNIPPE_WEBHOOK_SECRET)
        .update(t + ".")
        .update(raw)
        .digest();
      if (!timingSafeEqual(expected, Buffer.from(sig, "hex")))
        return send(401, "invalid");
      const event = JSON.parse(raw);
      const type=event.type ?? event.event;
      if (!(course?["payment.completed","payment.failed","payment.expired","payment.reversed","payment.cancelled"]:["payment.completed","payment.failed","payment.expired"]).includes(type))
        return send(200, "ignored");
      const ref=event.type ? event.data?.reference : event.reference;
      if (!validRef(ref)) return send(400,"invalid");
      return send(200, await verify(ref, null));
    }
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return send(401, "login");
    const user = await call(env.SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization },
    });
    if (!user.id || !user.email_confirmed_at) return send(403, "login");
    const allowed = await call(env.SUPABASE_URL + "/rest/v1/rpc/de_access", {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        authorization,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (allowed !== true) return send(403, "login");
    const who = user.id;
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return send(400,"details");
    const { phone, first, last, ref } = req.body;
    if (ref != null && !validRef(ref)) return send(400,"details");
    if (ref) return send(200, await verify(ref, who));
    if (
      typeof phone !== "string" || !/^255[67]\d{8}$/.test(phone) ||
      ![first, last].every(
        (x) => typeof x === "string" && x.trim() && x.length < 60,
      )
    )
      return send(400, "details");
    if(course&&env.DE_COURSE_CHECKOUT!=="1")return send(503,"closed");
    const {pid,quote}=req.body;
    if(course && (!Number.isSafeInteger(pid)||pid<=0||!Number.isSafeInteger(quote)||quote<1))return send(400,"details");
    const p = await gateway("reserve", course?{who,pid,quote}:{who});
    if(course && (p.member!==who||p.product!==pid||!p.request_id))throw Error();
    if(course && p.status==="Imethibitishwa")return send(200,p.status);
    if(course && p.status!=="Inasubiri")throw Error();
    if (p.ref) return send(200, await verify(p.ref, who));
    if(course && p.amount!==quote)throw Error();
    if(course && (!Number.isFinite(Date.parse(p.sent))||Date.now()-Date.parse(p.sent)>23*3600000))return send(409,"manual_review");
    let created;
    try {
      created = await call(payment, {
        method: "POST",
        headers: { ...headers(), "Idempotency-Key": p.request_id },
        body: JSON.stringify({
          payment_type: "mobile",
          details: { amount: course?p.amount:2000, currency: "TZS" },
          phone_number: phone,
          customer: { firstname: first, lastname: last, email: user.email },
          metadata: { order_id: p.request_id },
          webhook_url:
            (env.CP_SITE === "https://creative-pros-tz.vercel.app"
              ? "https://digital-elites.vercel.app"
              : env.CP_SITE) + "/api/payment?hook=1" + (course?"&course=1":""),
        }),
      });
    } catch (e) {
      if ([400, 422].includes(e.status))
        await gateway("cancel", { who, request: p.request_id });
      throw e;
    }
    const reference = created.data?.reference;
    if (!validRef(reference) ||
        (created.data.metadata?.order_id != null && created.data.metadata.order_id !== p.request_id)) throw Error();
    const bound=await gateway("bind", { who, request: p.request_id, reference });
    if(course&&(bound.ref!==reference||bound.request_id!==p.request_id||bound.member!==who||bound.amount!==p.amount))throw Error();
    return send(200, "Inasubiri");
  } catch {
    return send(502, "retry");
  }
};
