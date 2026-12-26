import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-00000000000" + n;
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text,deleted_at timestamptz);
insert into auth.users(id,email_confirmed_at) values ('${id(1)}',now()),('${id(2)}',now()),('${id(3)}',now());
create function auth.uid() returns uuid language sql as $$ select current_setting('cp.id')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('session_id',coalesce(nullif(current_setting('cp.sid',true),''),auth.uid()::text),'aal',coalesce(current_setting('cp.aal',true),'aal1')) $$;
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now(),user_agent text,not_after timestamptz);
insert into auth.sessions(id,user_id) select id,id from auth.users;
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
create publication supabase_realtime;create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);`);
await db.exec(readFileSync("schema.sql", "utf8"));
await db.exec(readFileSync("security38-hardening.sql", "utf8"));
if (process.env.DE_REHEARSE === "1") {
  const count = async () => Number((await db.query("select count(*) n from pg_class where relnamespace='cp_private'::regnamespace and relkind='r' and relrowsecurity")).rows[0].n);
  for(const [op,n] of [["enable",11],["disable",0],["enable",11]]) {
    await db.exec(readFileSync("review/"+op+".sql","utf8"));
    assert.equal(await count(),n);
  }
}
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
await db.exec("reset role; set time zone 'Africa/Dar_es_Salaam'; update cp_private.members set expires='2096-01-31 14:00+03' where id='"+id(2)+"'; update cp_private.payments set sent=now()-interval '2 minutes';set role anon");
const renewal=await gw("reserve");
await gw("bind",renewal.request_id,"RENEW01");
await gw("settle",null,"RENEW01","completed");
await as(2);
assert.equal(Date.parse((await rpc()).me.expires),Date.parse("2096-02-29T14:00:00+03:00"));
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
await as(2);
await assert.rejects(rpc("grant_admin",{target:id(2)}),/forbidden/);
await as(1);await rpc("grant_admin",{target:id(2)});
await as(2);assert.equal((await rpc()).me.admin,true);
await assert.rejects(rpc("revoke_admin",{target:id(1)}),/forbidden/);
const lesson={title:"Intro",starts:new Date(),url:"https://example.org",series:"Basics",part:1,replay:true};
await rpc("publish",lesson);
await assert.rejects(rpc("publish",lesson),/duplicate/);
await rpc("grant_admin",{target:id(3)});
await as(1);await rpc("revoke_admin",{target:id(2)});
await as(2);await assert.rejects(rpc("publish",{...lesson,part:2}),/forbidden/);
const advance={lesson:(await rpc()).sessions.find(s=>s.series==="Basics").id,source:lesson.url,seconds:20,duration:120,done:false};
await assert.rejects(rpc("progress",advance),/expired/);
await as(1);
await rpc('publish',{...lesson,video:null,id:advance.lesson,instructor:'Amina'});
await rpc('progress',advance);
assert.equal((await rpc()).viewing[advance.lesson].seconds,20);
await assert.rejects(rpc('progress',{...advance,seconds:125}),/check constraint/);
await as(3);
assert.deepEqual((await rpc()).viewing,{});
await as(1);
await rpc('publish',{...lesson,video:null,id:advance.lesson,url:'https://example.org/new'});
assert.deepEqual((await rpc()).viewing,{});
await as(2);await assert.rejects(rpc('block_member',{target:id(1)}),/forbidden/);
await as(1);
await assert.rejects(rpc('delete_member',{target:id(1)}),/forbidden/);
await rpc('block_member',{target:id(2)});
await as(2);await assert.rejects(rpc(),/account_blocked/);
await as(1);await rpc('unblock_member',{target:id(2)});
const batch={batch:id(2),lessons:[1,2].map(part=>({...lesson,series:'Learn',unit:'day',part}))};
await rpc('publish_many',batch);
assert.equal((await rpc('publish_many',batch)).sessions.filter(x=>x.unit==='day').length,2);
await assert.rejects(rpc('delete_member',{target:id(2)}),/confirm_delete/);
await rpc('delete_member',{target:id(2),confirm:'00000000'});
assert(!(await rpc()).members.some(m=>m.id===id(2)));
await as(1);
await assert.rejects(rpc('delete_self',{confirmation:'DELETE'}),/protected_admin/);
await db.exec("reset role;insert into auth.mfa_factors values('"+id(1)+"','verified','totp');insert into auth.sessions(id,user_id) values('"+id(4)+"','"+id(1)+"')");
await as(1);await assert.rejects(rpc(),/need_mfa/);
await db.exec("set cp.aal='aal2';set cp.sid='"+id(4)+"'");
await rpc();await db.exec("set cp.sid='"+id(1)+"'");
assert.equal((await rpc('security')).length,2);
await rpc('disconnect',{sid:id(4)});
await db.exec("set cp.sid='"+id(4)+"'");await assert.rejects(rpc(),/session_revoked/);
await db.exec("set cp.sid='"+id(3)+"'");await as(3);
await assert.rejects(rpc('delete_member',{target:id(3),self:true,confirm:'00000000'}),/forbidden/);
await db.exec("reset role;delete from cp_private.delegates where member='"+id(3)+"'");await as(3);
await assert.rejects(rpc('delete_self',{confirmation:'no'}),/confirm_delete/);
assert.equal((await rpc('delete_self',{confirmation:'DELETE'})).removed,true);
// Private helper is not client-callable; public wrappers retain access.
await db.exec("reset role");
assert.equal((await db.query("select has_function_privilege('authenticated','cp_private.session_status()','EXECUTE') allowed")).rows[0].allowed,false);
assert.equal((await db.query("select has_function_privilege('anon','cp_private.session_status()','EXECUTE') allowed")).rows[0].allowed,false);
await db.exec("update auth.users set email_confirmed_at=null where id='"+id(1)+"'");
await as(1);await db.exec("set cp.sid='"+id(1)+"'");
await assert.rejects(rpc(),/confirm_email/);
assert.equal((await db.query("select public.de_access() allowed")).rows[0].allowed,false);
await db.exec("reset role; update auth.users set email_confirmed_at=now() where id='"+id(1)+"'");
await as(1);await rpc();
await db.close();
console.log("PASS");
