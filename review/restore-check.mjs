// Local PGlite only. No production data, credentials, or provider calls.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {testMarket} from '../market.test.mjs';
import {sql as releaseSQL,scripts} from './rc9-release.mjs';
const read=path=>readFileSync(path,'utf8');
const fixture=read('courses.test.mjs');
const section=(start,end)=>{
 const a=fixture.indexOf(start), b=fixture.indexOf(end,a);
 assert(a>=0&&b>a,'Fixture changed, review extraction boundaries');
 return fixture.slice(a,b);
};
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const id=n=>'00000000-0000-4000-8000-00000000000'+n;
const setup=section('await db.exec(`create role','if (process.env.DE_REHEARSE')+
 section('const as =','await db.exec(readFileSync("review/cover.sql"');
const before=new PGlite();
await new AsyncFunction('db','readFileSync','id','assert',setup)(before,readFileSync,id,assert);
if(process.env.DE_BASELINE==='1')await before.exec(read('review/de-functions.txt'));
// RC8 production already has this cover policy and function. Reproduce that baseline.
await before.exec(read('review/cover.sql'));
const fingerprint=async db=>{
 const rows=await db.query(`select table_schema,table_name from information_schema.tables where table_schema in ('cp_private','auth','storage') or (table_schema='public' and table_name='cp_messages') order by 1,2`);
 const hash=createHash('sha256');
 for(const {table_schema:s,table_name:t} of rows.rows){
  assert(/^[a-z_]+$/.test(s+t));
  hash.update(s+'.'+t).update(JSON.stringify((await db.query('select to_jsonb(x) as v from '+s+'.'+t+' x order by 1')).rows));
 }
 // Include the DE schema, privileges, constraints, policies and function definitions,
 // so a data-preserving but authorization-changing rollback cannot pass.
 for(const sql of [
  `select n.nspname,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text,
    pg_get_userbyid(c.relowner) owner from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('cp_private','auth','storage') or (n.nspname='public' and c.relname='cp_messages') order by 1,2`,
  `select n.nspname,c.relname,k.conname,pg_get_constraintdef(k.oid) definition
    from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('cp_private','auth','storage') or (n.nspname='public' and c.relname='cp_messages') order by 1,2,3`,
  `select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies
    where schemaname in ('cp_private','auth','storage') or (schemaname='public' and tablename='cp_messages') order by 1,2,3`,
  `select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args,
    pg_get_functiondef(p.oid) definition,p.proacl::text,pg_get_userbyid(p.proowner) owner
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where p.prokind='f' and (n.nspname in ('cp_private','auth','storage') or
     (n.nspname='public' and (left(p.proname,3) in ('cp_','de_'))))
    order by 1,2,3`
 ])hash.update(JSON.stringify((await db.query(sql)).rows));
 return hash.digest('hex');
};
const baseline=await before.query(`select p.proname,md5(pg_get_functiondef(p.oid)) def_hash
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='public' and p.proname in ('cp_app','cp_active','de_access','de_file','de_chat','cp_gateway','de_cover'))
 or (n.nspname='cp_private' and p.proname in ('is_admin','session_status')) order by p.proname`);
console.log('RC8 function fingerprints',JSON.stringify(baseline.rows));
const reference=await fingerprint(before);
const backup=await before.dumpDataDir();
await before.close();
const restore=async()=>{
 const db=new PGlite({loadDataDir:backup});
 assert.equal(await fingerprint(db),reference);
 assert.equal((await db.query("select to_regclass('cp_private.products') v")).rows[0].v,null);
 return db;
};
const db=await restore();
console.log('PASS isolated backup and restore',backup.size,'bytes, synthetic data only');
// All DE migration scripts must either commit together or roll back together.
const bundle=releaseSQL();
const committed=await restore();
await committed.exec(bundle);
assert.equal((await committed.query('select price from cp_private.products where id=2')).rows[0].price,25000);
assert.ok((await committed.query("select to_regclass('cp_private.withdrawals') v")).rows[0].v);
await committed.close();
console.log('PASS production-matched atomic migration committed on synthetic data');
const fail=await restore();
try{
 await fail.exec(bundle.replace(/commit;\s*$/i,'select 1/0;'));
 assert.fail('Expected simulated database failure');
}catch(e){assert.match(String(e),/division by zero/);await fail.exec('rollback;');}
assert.equal(await fingerprint(fail),reference);
assert.equal((await fail.query("select to_regclass('cp_private.products') v")).rows[0].v,null);
await fail.close();
console.log('PASS atomic DDL rollback, RC8 cover already installed');
// Exercise the first three migration steps before the downstream market test installs market.sql.
for(const sql of scripts.slice(0,3))await db.exec(read('review/'+sql+'.sql'));
const actions=section('const as =','for (let n of [1, 2, 3])')+
 'const video="00000000-0000-4000-8000-000000000099.mp4";'+
 section('const can=async','await db.exec(readFileSync("review/payout.sql"')+
 'await testMarket(db,as,id,rpc);';
await new AsyncFunction('db','id','assert','testMarket',actions)(db,id,assert,testMarket);
await db.exec('reset role');
const rights=await db.query(`select relname from pg_class where relnamespace='cp_private'::regnamespace and relkind='r' and
 (not relrowsecurity or has_table_privilege('anon',oid,'select,insert,update,delete') or has_table_privilege('authenticated',oid,'select,insert,update,delete'))`);
assert.deepEqual(rights.rows,[]);
await db.close();
await (await restore()).close();
console.log('PASS private grants, RLS, and independent rollback from original archive');
