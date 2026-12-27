// Build config negative tests; no actual provider credentials or calls.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const base={...process.env};
for(const key of ['VERCEL_ENV','SNIPPE_API_KEY','SNIPPE_WEBHOOK_SECRET','SNIPPE_PAYOUT_API_KEY','TURN_KEY_API_TOKEN'])delete base[key];
const local={...base,DE_LOCAL_QA:'1',SUPABASE_URL:'http://127.0.0.1:54321',
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',CP_SITE:'http://127.0.0.1:4173'};
const build=env=>spawnSync(process.execPath,['build.mjs'],{env,encoding:'utf8'});
const reject=env=>assert.notEqual(build(env).status,0);
reject({...local,SUPABASE_URL:'https://fixture.supabase.co'});
reject({...local,CP_SITE:'https://digital-elites.vercel.app'});
reject({...local,VERCEL_ENV:'preview'});
reject({...local,SNIPPE_API_KEY:'fixture-not-a-real-key'});
reject({...local,SUPABASE_PUBLISHABLE_KEY:'sb_secret_fixture'});
const jwt=role=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.fixture';
reject({...local,SUPABASE_PUBLISHABLE_KEY:jwt('service_role')});
const result=build({...local,SUPABASE_PUBLISHABLE_KEY:jwt('anon')});
assert.equal(result.status,0,result.stderr);
const manifest=JSON.parse(readFileSync('public/release.json','utf8'));
assert.equal(manifest.local,true);assert.equal(manifest.url,local.SUPABASE_URL);
// restore fixture browser build; never create a production-targeting artifact.
const fixture={...base,DE_LOCAL_QA:'0',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',CP_SITE:'https://digital-elites.vercel.app'};
const restore=build(fixture);assert.equal(restore.status,0,restore.stderr);
assert.equal(JSON.parse(readFileSync('public/release.json','utf8')).local,false);
console.log("PASS local build restricts origins and rejects remote endpoints, service keys and provider credentials");
