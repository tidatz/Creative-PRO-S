import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-00000000000" + n;
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text,deleted_at timestamptz);
insert into auth.users(id,email_confirmed_at) values ('${id(1)}',now()),('${id(2)}',now()),('${id(3)}',now());
create function auth.uid() returns uuid language sql as $$ select current_setting('cp.id')::uuid $$;
create publication supabase_realtime;`);
await db.exec(readFileSync("schema.sql", "utf8"));
const as = (n) =>
  db.exec("reset role; set role authenticated; set cp.id='" + id(n) + "'");
const rpc = async (op = "read", data = {}) =>
  (
    await db.query("select public.cp_app($1,$2) result", [
      op,
      JSON.stringify(data),
    ])
  ).rows[0].result;
for (let n of [1, 2, 3]) {
  await as(n);
  await assert.rejects(rpc("join",{name:"Test"}),/terms_required/);
  await rpc("join", { name: "User" + n,terms:"2026-12-24" });
}
await db.exec(
  "reset role;insert into cp_private.owners values('admin@example.org');update auth.users set email='admin@example.org' where id='" +
    id(1) +
    "'",
);
await as(1);
const recipient = "TEST merchant";
await db.exec(
  "reset role;insert into cp_private.gateway(digest) values(sha256(convert_to('fixture','UTF8')))",
);
await as(1);
await rpc("publish", {
  title: "Testing",
  starts: new Date(),
  replay: false,
  url: "https://example.org",
});
await as(2);
assert.equal((await rpc()).sessions[0].url, undefined);
await assert.rejects(rpc("send", { body: "abc" }), /expired/);
await assert.rejects(rpc("publish", { recipient }), /forbidden/);
const gw = async (action, request = null, reference = null, result = null) =>
  (
    await db.query(
      "select public.cp_gateway('fixture',$1,$2,$3,$4,$5) result",
      [action, id(2), request, reference, result],
    )
  ).rows[0].result;
await assert.rejects(gw("reserve"));
await db.exec("set role anon");
await assert.rejects(db.query("select public.cp_gateway('wrong','reserve')"));
const order = await gw("reserve");
assert.equal((await gw("reserve")).id, order.id);
await gw("bind", order.request_id, "REF1234");
await as(3);
assert.equal((await rpc()).payments, null);
await db.exec("reset role; set role anon");
await gw("settle", null, "REF1234", "completed");
await as(2);
const until = (await rpc()).me.expires;
await db.exec("reset role;set role anon");
await gw("settle", null, "REF1234", "completed");
await as(2);
assert.equal((await rpc()).me.expires, until);
assert.equal((await rpc()).sessions[0].url, "https://example.org");
await rpc("send", { body: "abc" });
const messages = async () =>
  (await db.query("select * from public.cp_messages")).rows.length;
assert.equal(await messages(), 1);
await as(3);
assert.equal(await messages(), 0);
await db.exec(
  "reset role;update cp_private.members set expires=now()-interval '1 minute'",
);
await as(2);
assert.equal(await messages(), 0);
await assert.rejects(db.exec("update cp_private.members set admin=true"));
await db.close();
console.log("PASS");
