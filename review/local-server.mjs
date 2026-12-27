// Explicitly local-only app shell against an existing local Supabase stack.
// No live payment, payout, TURN, proxy, remote configuration or external credentials.
import http from "node:http";
import {readFile,stat,realpath} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
const {DE_LOCAL_QA,SUPABASE_URL,CP_SITE}=process.env;
const loopback=value=>/^http:\/\/(127\.0\.0\.1|localhost):[1-9][0-9]{3,4}$/.test(value||"");
if(DE_LOCAL_QA!=="1"||process.env.VERCEL_ENV||!loopback(SUPABASE_URL)||!loopback(CP_SITE))throw Error("Local-only setup required");
if(["SNIPPE_API_KEY","SNIPPE_WEBHOOK_SECRET","SNIPPE_PAYOUT_API_KEY","TURN_KEY_API_TOKEN"].some(k=>process.env[k]))throw Error("Provider credentials forbidden");
const root=resolve("public"), site=new URL(CP_SITE), api=new URL(SUPABASE_URL);
const release=JSON.parse(await readFile(resolve(root,"release.json"),"utf8"));
if(release.local!==true||release.site!==CP_SITE||release.url!==SUPABASE_URL)throw Error("Run local QA build before serving");
const content={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".webp":"image/webp",".jpg":"image/jpeg",".ttf":"font/ttf"};
const server=http.createServer(async (req,res)=>{
 res.setHeader("Cache-Control","no-store");
 res.setHeader("X-Content-Type-Options","nosniff");
 res.setHeader("Referrer-Policy","no-referrer");
 res.setHeader("Content-Security-Policy",`default-src 'self'; connect-src 'self' ${api.origin} ws://${api.host}; img-src 'self' data: blob: ${api.origin}; media-src 'self' blob: ${api.origin}; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);
 try{
 if(req.headers.host!==site.host) {res.writeHead(403);return res.end();}
 const path=decodeURIComponent(new URL(req.url,site).pathname);
 if(path.startsWith("/api/")){
   // No payment services in local QA. Handler tests simulate provider responses separately.
   res.writeHead(503,{"Content-Type":"application/json"});return res.end(JSON.stringify({status:"closed",local:true}));
 }
 if(!["GET","HEAD"].includes(req.method)){res.writeHead(405);return res.end();}
 if(path.startsWith("/download/")){res.writeHead(404);return res.end();}
 const file=resolve(root,"."+ (path==="/"?"/index.html":path));
 if(!file.startsWith(root+sep)||!(await stat(file)).isFile()||!(await realpath(file)).startsWith(root+sep))throw Error("missing");
 let data=await readFile(file);
 if(path==="/"||path==="/index.html")data=data.toString().replace("<body>","<body><div role='status' class='deLocalNotice'>LOCAL QA · Synthetic data only · Payments disabled</div>");
 res.writeHead(200,{"Content-Type":content[extname(file)]||"application/octet-stream"});res.end(req.method==="HEAD"?undefined:data);
 }catch{res.writeHead(404);res.end("Not found")}
});
server.listen(Number(site.port),site.hostname,()=>console.log("Local QA listening on "+site.origin));
