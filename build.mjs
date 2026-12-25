import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
const release = randomUUID();
import { build } from "esbuild";
const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
if (
  !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url || "") ||
  !key?.startsWith("sb_publishable_")
)
  throw Error("Weka SUPABASE_URL na SUPABASE_PUBLISHABLE_KEY pekee");
await build({
  entryPoints: ["client.js"],
  bundle: true,
  minify: true,
  target: "chrome95",
  outfile: "public/app.js",
  define: {
    DE_BUILD: JSON.stringify(release),
    SITE: JSON.stringify(
      process.env.CP_SITE || "https://creative-pros-tz.vercel.app",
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

writeFileSync("public/release.json", JSON.stringify({release}));

await build({entryPoints:["marketplace.js"],bundle:true,minify:true,target:"chrome95",outfile:"public/marketplace-app.js",define:{PUBLIC_URL:JSON.stringify(url),PUBLIC_KEY:JSON.stringify(key)}});
