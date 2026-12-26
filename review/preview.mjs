// Vercel preview only. Prevent promotion with working backend credentials.
import {readFileSync, writeFileSync} from 'node:fs';
if (process.env.VERCEL_ENV !== "preview" || ["SNIPPE_API_KEY","CP_GATEWAY_TOKEN","SUPABASE_URL","TURN_KEY_API_TOKEN"].some(k=>process.env[k])) throw Error("Isolated preview required");
Object.assign(process.env,{SUPABASE_URL:"https://fixture.supabase.co",SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture",CP_SITE:"https://preview.invalid"});
await import("../build.mjs");
const path="public/index.html";
writeFileSync(path,readFileSync(path,"utf8").replace(/<body[^>]*>/,'$&<p role="status">QA · Preview pekee. Usiingize taarifa binafsi. Login na malipo zimezimwa.</p>'));
