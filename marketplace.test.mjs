import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-00000000000" + n;
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text,deleted_at timestamptz);
insert into auth.users(id,email_confirmed_at) values ('${id(1)}',now()),('${id(2)}',now()),('${id(3)}',now());
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('cp.id',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('session_id',coalesce(nullif(current_setting('cp.sid',true),''),auth.uid()::text),'aal',coalesce(current_setting('cp.aal',true),'aal1')) $$;
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now(),user_agent text,not_after timestamptz);
insert into auth.sessions(id,user_id) select id,id from auth.users;
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
create publication supabase_realtime;create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);`);
await db.exec(readFileSync("schema.sql", "utf8"));
await db.exec(readFileSync("security38-hardening.sql", "utf8"));
const as = (n) =>
  db.exec("reset role; set role authenticated; set cp.id='" + id(n) + "'");
const rpc = async (op = "read", data = {}) =>
  (
    await db.query("select public.cp_app($1,$2) result", [
      op,
      JSON.stringify(data),
    ])
  ).rows[0].result;
await db.exec(readFileSync("marketplace.sql","utf8"));
const market=async(op,data={})=>(await db.query("select public.de_marketplace($1,$2) result",[op,JSON.stringify(data)])).rows[0].result;
await db.exec("reset role; set role anon");
assert.deepEqual(await market("catalog"),[]);
await assert.rejects(market("account"),/login_required|configuration parameter/);
await as(1);await market("profile",{name:"Creator",role:"creator"});
const course=await market("create",{title:"Build secure systems",category:"Tech",description:"Build practical skills with text lessons.",price:10000});
const lesson=await market("add_lesson",{course,title:"Intro",body:"Start by identifying the problem."});
await as(2);await market("profile",{name:"Learner",role:"learner"});
assert.deepEqual(await market("catalog"),[]);
await assert.rejects(market("add_lesson",{course,title:"Bad",body:"Bad"}),/forbidden/);
await assert.rejects(market("learn",{course}),/purchase_required/);
await assert.rejects(market("admin"),/forbidden/);
await assert.rejects(db.query("select public.de_market_verified_sale($1,$2,$3,$4)",[id(2),course,"REF12345",10000]),/permission denied/);
await as(1);await market("submit",{course});
await assert.rejects(market("publish",{course}),/forbidden/);
await db.exec("reset role;insert into cp_private.owners values('admin@example.org');update auth.users set email='admin@example.org' where id='"+id(3)+"'");
await as(3);await rpc("join",{name:"Admin",terms:"2026-12-24"});await market("profile",{name:"Admin",role:"learner"});
assert.equal((await market("review_course",{course})).lessons.length,1);
await market("publish",{course});
assert.equal((await market("catalog"))[0].title,"Build secure systems");
assert.equal((await market("catalog"))[0].body,undefined);
await as(2);await assert.rejects(market("complete",{course,lesson}),/purchase_required/);
await db.exec("reset role;set role service_role");
const sale=async(buyer,ref,amount)=>(await db.query("select public.de_market_verified_sale($1,$2,$3,$4) result",[buyer,course,ref,amount])).rows[0].result;
await assert.rejects(sale(id(2),"PAY12345",10000),/invalid_sale/);
await db.exec("reset role; update de_market.settings set commission_bps=2000;set role service_role");
await assert.rejects(sale(id(2),"PAY12345",9000),/invalid_sale/);
await assert.rejects(sale(id(1),"PAY12345",10000),/invalid_sale/);
const saleId=await sale(id(2),"PAY12345",10000);
assert.equal(await sale(id(2),"PAY12345",10000),saleId);
await as(2);assert.equal((await market("learn",{course})).lessons[0].body,"Start by identifying the problem.");
const complete=await market("complete",{course,lesson});
assert.equal(complete.done,1);assert.ok(complete.certificate);
assert.equal((await market("complete",{course,lesson})).certificate,complete.certificate);
await market("review",{course,stars:5,message:"Helpful course"});
assert.deepEqual((await market("catalog"))[0].reviews,[]);
await as(3);await market("approve_review",{course,buyer:id(2)});
assert.equal((await market("catalog"))[0].reviews[0].message,"Helpful course");
let admin=await market("admin");assert.equal(admin.gross,10000);assert.equal(admin.commission,2000);assert.equal(admin.community_revenue,0);
await as(1);assert.equal((await market("account")).earnings,8000);
assert.equal((await market("buyers",{course}))[0].done,1);
await as(2);assert.equal((await market("account")).learning[0].certificate,complete.certificate);
await assert.rejects(market("buyers",{course}),/forbidden/);
assert.equal((await market("account")).community,false);
await assert.rejects(db.query("select * from de_market.sales"),/permission denied/);
await db.close();console.log("PASS marketplace catalog, roles, moderation, paid access, settlement idempotency, separate community, progress, certificates and accounting");
