// Cloudflare Realtime is opt-in. Never return the long-lived API token.
module.exports = async function turn(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Access-Control-Allow-Origin","https://creativepros.invalid");
  res.setHeader("Access-Control-Allow-Headers","authorization,content-type");
  res.setHeader("Access-Control-Allow-Methods","POST,OPTIONS");
  if (req.method==="OPTIONS") return res.status(204).end();
  if(process.env.DE_LOCAL_QA==="1"||process.env.VERCEL_ENV==="preview")return res.status(503).end();
  const {TURN_KEY_ID:id,TURN_KEY_API_TOKEN:token,SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:apikey}=process.env;
  if(req.method==="GET")return res.status(200).json({configured:Boolean(id&&token&&url&&apikey)});
  if(req.method!=="POST")return res.status(405).end();
  const authorization=req.headers.authorization;
  if(!authorization?.startsWith("Bearer "))return res.status(401).end();
  if(!id||!token)return res.status(200).json({iceServers:[]});
  try {
    const active=await fetch(url+"/rest/v1/rpc/cp_active",{
      method:"POST",headers:{authorization,apikey,"Content-Type":"application/json"},
      body:"{}",redirect:"error",signal:AbortSignal.timeout(4500)
    });
    if(!active.ok||await active.json()!==true)return res.status(403).end();
    const response=await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/"+encodeURIComponent(id)+"/credentials/generate-ice-servers",{
      method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({ttl:3600}),redirect:"error",signal:AbortSignal.timeout(4500)
    });
    if(!response.ok)throw Error();
    const {iceServers}=await response.json();
    const servers=iceServers.map(({urls,username,credential})=>({
      urls:[urls].flat().filter(x=>/^turns?:[^/]+/i.test(x)&&!x.includes(":53?")),username,credential
    })).filter(s=>s.urls.length&&s.username&&s.credential);
    if(!servers.length)return res.status(503).end();
    return res.status(200).json({iceServers:servers});
  } catch { return res.status(503).end(); }
};
