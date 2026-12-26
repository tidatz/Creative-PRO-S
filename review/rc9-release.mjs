// Release SQL assembler; local only. Does not connect to, modify or copy production.
// RC8 baseline hashes were obtained from read-only pg_get_functiondef metadata.
// Apply only on approved, restored staging then production after release signoff.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export const hashes=Object.freeze({
 'public.cp_active()':'a925a0fa2b3b8a203efb7b0acce485d8',
 'public.cp_app(text,jsonb)':'85fd201f12013eaff05d1fff6fca6d9e',
 'public.de_access()':'803cc281d799d13d456c626ef7417ce5',
 'public.de_file(text,text)':'991af0eb9cf89032264e96a4370ec905',
 'public.de_chat(text,jsonb)':'2ecb1754581b2618bd829cfcc03d9bc6',
 'public.de_cover(bigint)':'6123b4eee478e13f66d27eb7bd8d3730',
 'public.cp_gateway(text,text,uuid,uuid,text,text)':'113837d5563e9acc33bb24b40d857100',
 'cp_private.is_admin(uuid)':'a1ab7fcb1ef535464bd2e6cd39e2b607',
 'cp_private.session_status()':'af370af0fe457839911dfc31442ef9bb'
});
export const scripts=['enable','courses','cover-products','market'];
const guard=`do $preflight$
begin
 if to_regclass('cp_private.products') is not null
 or to_regclass('cp_private.withdrawals') is not null
 or to_regprocedure('public.de_market(text,jsonb)') is not null
 or not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='de_catalog_cover')
 or not exists(select 1 from cp_private.sessions where id=2 and replay and lower(series)='vibe coding') then
  raise exception 'DE RC8 baseline changed; stop and review';
 end if;
 ${Object.entries(hashes).map(([f,h])=>"if md5(pg_get_functiondef(to_regprocedure('"+f+"'))) is distinct from '"+h+"' then raise exception 'DE baseline mismatch: "+f+"'; end if;").join('\n ')}
end
$preflight$;`;
export const sql=()=>['begin;', "set local lock_timeout='5s';", "set local statement_timeout='60s';", guard,...scripts.map(n=>readFileSync(new URL(n+'.sql',import.meta.url),'utf8').replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'')), 'commit;'].join('\n');
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--print'))process.stdout.write(sql());
 else console.log('RC9 transaction SHA-256 (no SQL executed):',createHash('sha256').update(sql()).digest('hex'));
}
