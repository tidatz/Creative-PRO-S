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
await db.exec(readFileSync("chat.sql","utf8"));
const video="00000000-0000-4000-8000-000000000099.mp4";
await db.exec(`insert into cp_private.sessions(title,starts,url,replay) values('Live',now(),'https://example.org',false);
insert into cp_private.sessions(title,starts,video,series,part,replay) values('Lesson A',now(),'${video}','VIBE CODING',1,true);
update cp_private.members set expires=now()+interval '5 days' where id='${id(3)}'`);
const poster=id(9)+".jpg";
await db.exec(`alter table storage.objects add column metadata jsonb;
alter table storage.objects enable row level security;
grant usage on schema storage to anon;
grant select on storage.objects to anon;
update cp_private.sessions set course_cover='${poster}' where id=2;
insert into storage.objects(bucket_id,name,metadata) values ('de-recordings','${poster}','{"mimetype":"image/jpeg"}'),('de-chat','${poster}','{"mimetype":"image/jpeg"}'),('de-recordings','${video}','{"mimetype":"video/mp4"}'),('de-recordings','other.jpg','{"mimetype":"image/jpeg"}');`);
await db.exec(readFileSync("review/cover.sql","utf8"));
async function verifyCover(){
 await db.exec("set role anon");
 assert.deepEqual((await db.query("select name from storage.objects")).rows,[{name:poster}]);
 assert.equal((await db.query("select public.de_cover(1) art")).rows[0].art,null);
 await db.exec("reset role");
}
await verifyCover();
await db.exec(readFileSync("review/courses.sql","utf8"));
await db.exec(readFileSync("review/cover-products.sql","utf8"));
await verifyCover();
if(process.env.DE_MARKET_UI==="1"){
 await db.exec(readFileSync("review/market.sql","utf8"));
 await (await import("./market-harness.mjs")).serve(db,as);
 await db.close();process.exit(0);
}
const can=async()=> (await db.query("select public.de_file('read',$1) ok",[video])).rows[0].ok;
await db.exec("set role anon");
const listing=(await db.query("select public.de_catalog() v")).rows[0].v;
assert.equal(listing[0].price,25000);
assert(!JSON.stringify(listing).includes(video));
await assert.rejects(db.query("select * from cp_private.course_orders"));
await as(3);assert(await can());
await db.exec(`reset role;update cp_private.course_legacy set until_time=now()-interval '1 minute'`);
await as(3);assert.equal(await can(),false);assert.equal((await rpc()).active,true);
await as(2);assert.equal(await can(),false);
assert(!(await rpc()).sessions.find(s=>s.id===2).video);
await assert.rejects(db.query("select public.de_course_settings(2,1,'bad')"),/forbidden/);
await as(1);await db.query("select public.de_course_settings(2,25000,'Demo')");
await db.exec("reset role;set role anon");
const gw=async(action,quote=25000,req=null,ref=null,result=null)=>(await db.query("select public.de_course_gateway('fixture',$1,$2,2,$3,$4,$5,$6) v",[action,id(2),quote,req,ref,result])).rows[0].v;
await assert.rejects(gw("reserve",2000),/price_changed/);
const order=await gw("reserve");assert.equal((await gw("reserve")).request_id,order.request_id);
await gw("bind",25000,order.request_id,"TX-ORDER");
for(let i=0;i<2;i++)await gw("settle",25000,null,"TX-ORDER","completed");
await as(2);
assert(await can());const me=await rpc();assert.equal(me.active,false);assert.equal(me.me.expires,null);
assert.equal(me.sessions.find(x=>x.id===2).video,video);
assert.equal(me.orders.length,1);
await rpc("progress",{lesson:2,source:video,seconds:3,duration:60,done:false});
await assert.rejects(db.query("select public.de_chat('room')"),/inactive/);
await as(3);assert.equal(await can(),false);
await db.exec(`reset role;update cp_private.members set blocked=true where id='${id(2)}'`);
await as(2);assert.equal(await can(),false);
console.log("PASS catalog, settings, server quote, protected legacy expiry, lifetime purchase, progress, block and community isolation");

await db.exec("reset role");
await db.exec(readFileSync("review/payout.sql","utf8"));
await (await import("./payout.test.mjs")).testPayout(db,as,id);
if(process.env.DE_MARKET==="1")await (await import("./market.test.mjs")).testMarket(db,as,id,rpc);
await db.close();
