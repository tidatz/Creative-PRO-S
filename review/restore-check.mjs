// Local PGlite only. No production data, credentials, or provider calls.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {testMarket} from '../market.test.mjs';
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
const fingerprint=async db=>{
 const rows=await db.query(`select table_schema,table_name from information_schema.tables where table_schema in ('cp_private','auth','storage') or (table_schema='public' and table_name='cp_messages') order by 1,2`);
 const hash=createHash('sha256');
 for(const {table_schema:s,table_name:t} of rows.rows){
  assert(/^[a-z_]+$/.test(s+t));
  hash.update(s+'.'+t).update(JSON.stringify((await db.query('select to_jsonb(x) as v from '+s+'.'+t+' x order by 1')).rows));
 }
 return hash.digest('hex');
};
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
for(const sql of ['enable','cover','courses','cover-products'])await db.exec(read('review/'+sql+'.sql'));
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
