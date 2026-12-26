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
await db.exec(readFileSync("chat.sql","utf8"));
const chat=async(op,data={})=>(await db.query("select public.de_chat($1,$2) v",[op,JSON.stringify(data)])).rows[0].v;
for(const n of [1,2,3]){await as(n);await rpc("join",{name:"User"+n,terms:"2026-12-24"})}
await assert.rejects(chat("room"),/inactive/);
await db.exec("reset role; update cp_private.members set expires=now()+interval '1 day'");
await as(1);
await assert.rejects(chat("post",{body:"A",choices:["yes","Yes"]}),/invalid_poll/);
const poll=await chat("post",{body:"A",choices:["a","b"]});
await chat("vote",{id:poll,choice:0});
await chat("vote",{id:poll,choice:1});
await as(2);await chat("vote",{id:poll,choice:1});
assert.deepEqual((await chat("results",{ids:[poll]}))[poll],{mine:1,counts:{1:2}});
await assert.rejects(chat("vote",{id:poll,choice:2}),/invalid_vote/);
await assert.rejects(chat("post",{body:"file",attachment:id(1)+"/"+id(3),filename:"x"}),/invalid_file/);
await chat("post",{body:"reply",reply:poll});
await chat("join",{peer:id(2)});
await as(1);assert.equal((await chat("join",{peer:id(1)})).peers.length,2);
await chat("signal",{peer:id(1),to:id(2),payload:{type:"offer",sdp:"test"}});
await as(3);await assert.rejects(chat("pulse",{peer:id(2)}),/call_ended/);
assert.deepEqual((await chat("room",{peer:id(2)})).signals,{});
await as(2);assert.equal((await chat("pulse",{peer:id(2)})).signals[id(1)].sdp,"test");
await chat("leave",{peer:id(2)});
await as(1);assert.equal((await chat("room")).peers.length,1);
await db.exec("reset role;insert into storage.objects values('de-chat','"+id(3)+"/"+id(1)+"')");
await as(3);
const file=await chat("post",{body:"Doc",attachment:id(3)+"/"+id(1),filename:"Doc.pdf"});
assert(file>poll);
await db.exec("reset role; update cp_private.members set blocked=true where id='"+id(3)+"'");
await as(3);await assert.rejects(chat("room"),/inactive/);
await db.exec("reset role;set role anon");await assert.rejects(chat("room"),/permission denied/);
for (let n=4;n<=8;n++) {
  await db.exec(`reset role; insert into auth.users(id,email_confirmed_at) values('${id(n)}',now());
    insert into auth.sessions(id,user_id) values('${id(n)}','${id(n)}');
    insert into cp_private.members(id,name,expires) values('${id(n)}','Fixture ${n}',now()+interval '1 day')`);
  await as(n);
  assert.equal((await chat("join",{peer:id(n)})).peers.length,n-2);
}
await as(2);
await assert.rejects(chat("join",{peer:id(2)}),/room_full/);
await as(4);
assert.equal((await chat("join",{peer:id(9)})).peers.length,6);
await assert.rejects(chat("pulse",{peer:id(4)}),/call_ended/);
await db.exec("reset role; update cp_private.de_peers set seen=now()-interval '41 seconds' where peer='"+id(9)+"'");
await as(2);
assert.equal((await chat("join",{peer:id(2)})).peers.length,6);
await db.close(); console.log("PASS chat permissions, replies, voting and calls")
