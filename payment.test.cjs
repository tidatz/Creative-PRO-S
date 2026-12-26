const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createHmac } = require("node:crypto");
const handler = require("./api/payment");
for (const name of [
  "SNIPPE_API_KEY",
  "SNIPPE_WEBHOOK_SECRET",
  "CP_GATEWAY_TOKEN",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "CP_SITE",
])
  process.env[name] = "fixture";
const reference = "tx_example";
let orderId = "123", currency = "TZS", owner = "one";
let outcome = "completed",
  value = 2000,
  settled = 0;
global.fetch = async (url, opts) => {
  let reply;
  if (url.endsWith("user"))
    reply = {
      id: "one",
      email_confirmed_at: "today",
      email: "test@example.com",
    };
  else if (url.endsWith("/de_access")) reply = true;
  else if (url.endsWith("/cp_gateway")) {
    const { action } = JSON.parse(opts.body);
    if (action === "settle") settled++;
    reply = { member:owner, ref:action==="lookup"?reference:null, request_id: "123", status: "Inasubiri" };
  } else if (url.endsWith("/payments")) {
    assert.equal(JSON.parse(opts.body).details.amount, 2000);
    reply = { data: { reference } };
  } else
    reply = {
      data: {
        reference,
        metadata:{order_id:orderId},
        amount:
          outcome === "completed" ? { currency, value } : undefined,
        payment_type: "mobile",
        status: outcome,
      },
    };
  return Response.json(reply);
};
const res = {
  setHeader() {},
  status(n) {
    this.n = n;
    return this;
  },
  json() {
    return this.n;
  },
};
async function test() {
  assert.equal(
    await handler(
      {
        method: "POST",
        query: {},
        headers: { authorization: "Bearer test" },
        body: { phone: "255700000000", first: "A", last: "B", amount: 1 },
      },
      res,
    ),
    200,
  );
  const body = JSON.stringify({
      type: "payment.completed",
      data: { reference },
    }),
    ts = Math.floor(Date.now() / 1000);
  const hook = (sig) =>
    handler(
      Object.assign(Readable.from([Buffer.from(body)]), {
        method: "POST",
        query: { hook: "1" },
        headers: {
          "x-webhook-timestamp": String(ts),
          "x-webhook-signature": sig,
        },
      }),
      res,
    );
  const sig = createHmac("sha256", "fixture")
    .update(ts + "." + body)
    .digest("hex");
  assert.equal(await hook("0".repeat(64)), 401);
  orderId = "different";
  assert.equal(await hook(sig),502);
  orderId = "123";
  currency = "USD";
  assert.equal(await hook(sig),502);
  currency = "TZS";
  const check = ref => handler({method:"POST",query:{},headers:{authorization:"Bearer test"},body:{ref}},res);
  assert.equal(await check([reference]),400);
  owner = "other";
  assert.equal(await check(reference),502);
  owner = "one";
  value = 1;
  assert.equal(await hook(sig), 502);
  assert.equal(settled, 0);
  value = 2000;
  assert.equal(await hook(sig), 200);
  assert.equal(settled, 1);
  for (outcome of ["pending", "failed", "expired"]) {
    const before = settled;
    assert.equal(
      await handler(
        {
          method: "POST",
          query: {},
          headers: { authorization: "Bearer test" },
          body: { ref: reference },
        },
        res,
      ),
      200,
    );
    assert.equal(settled, before + Number(outcome !== "pending"));
  }
  console.log("Snippe mock PASS");
}
test();
