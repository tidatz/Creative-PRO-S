import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
const release = randomUUID();
import { build } from "esbuild";
const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, CP_SITE: site,
 DE_LOCAL_QA: localFlag, VERCEL_ENV: vercel } = process.env;
const local=localFlag==="1";
const loopback=value=>/^http:\/\/(127\.0\.0\.1|localhost):[1-9][0-9]{3,4}$/.test(value||"");
const localPublicKey=value=>{
 if(value?.startsWith("sb_publishable_"))return true;
 try{return JSON.parse(Buffer.from(value.split(".")[1],"base64url").toString()).role==="anon"&&value.split(".").length===3}catch{return false}
};
if(local){
  if(vercel||!loopback(url)||!loopback(site)||!localPublicKey(key)||
     ["SNIPPE_API_KEY","SNIPPE_WEBHOOK_SECRET","SNIPPE_PAYOUT_API_KEY","TURN_KEY_API_TOKEN"].some(k=>process.env[k]))
    throw Error("Local QA requires loopback, a local public key and no provider credentials");
}else if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url||"")||!key?.startsWith("sb_publishable_")){
  throw Error("Weka SUPABASE_URL na SUPABASE_PUBLISHABLE_KEY pekee");
}
await build({
  entryPoints: ["client.js"],
  bundle: true,
  minify: true,
  target: "chrome95",
  outfile: "public/app.js",
  define: {
    DE_BUILD: JSON.stringify(release),
    DE_LOCAL: JSON.stringify(local),
    SITE: JSON.stringify(
      !process.env.CP_SITE || process.env.CP_SITE === "https://creative-pros-tz.vercel.app" ? "https://digital-elites.vercel.app" : process.env.CP_SITE,
    ),
    PUBLIC_URL: JSON.stringify(url),
    PUBLIC_KEY: JSON.stringify(key),
  },
});

await build({
  stdin: {
    contents:
      'import {createClient} from "@supabase/supabase-js";window.DEClient=createClient;',
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  target: "chrome95",
  outfile: "public/sdk.js",
});
await build({
 stdin:{contents:'import {Upload} from "tus-js-client"; window.DEUpload=Upload;',resolveDir:process.cwd()},
 bundle:true,minify:true,target:'chrome95',outfile:'public/uploader.js'
});

await build({entryPoints:["call-check.js"],bundle:true,minify:true,target:"chrome95",outfile:"public/call-check.js"});

writeFileSync("public/release.json", JSON.stringify({release,local,...(local?{site,url}: {})}));
