const assert=require("node:assert/strict"),turn=require("./api/turn.js");
const res={setHeader(){},status(c){this.code=c;return this},end(){},json(v){this.body=v}};
async function test(){
 delete process.env.TURN_KEY_API_TOKEN;
 const req={method:"POST",headers:{}};
 await turn(req,res);assert.equal(res.code,401);
 req.headers.authorization="Bearer fixture";
 await turn(req,res);assert.deepEqual(res.body.iceServers,[]);
 Object.assign(process.env,{TURN_KEY_ID:"fixture",TURN_KEY_API_TOKEN:"private-test-key",SUPABASE_URL:"https://fixture.supabase.co"});
 let allowed=false,calls=0;
 global.fetch=async url=>{
   calls++;
   if(url.endsWith("/cp_active"))return {ok:true,json:async()=>allowed};
   return {ok:true,json:async()=>({iceServers:[{urls:["turn:example.org:3478","stun:example.org:3478"],username:"temporary",credential:"short"}]})};
 };
 await turn(req,res);assert.equal(res.code,403);assert.equal(calls,1);
 allowed=true;await turn(req,res);assert.deepEqual(res.body.iceServers,[{urls:["turn:example.org:3478"],username:"temporary",credential:"short"}]);
 console.log("PASS TURN auth, opt-in, active membership and short credential handling");
}
test().catch(e=>{console.error(e);process.exitCode=1});
