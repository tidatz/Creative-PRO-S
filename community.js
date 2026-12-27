import { joinRoom } from "./room.js";
const paths={
 refresh:"M20 11a8 8 0 1 0-2 7M20 4v7h-7",
 mic:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0M12 18v4",
 video:"M3 5h12v14H3z M15 10l6-4v12l-6-4",
 phone:"M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q-1 3-7 0Q4 16 2 6z",
 reply:"M10 5l-7 7 7 7v-4q7-1 11 4-1-10-11-10z",
 send:"M3 3l18 9-18 9 3-9z M6 12h15",
 file:"M8 12l7-7a4 4 0 0 1 6 6L11 21a6 6 0 0 1-8-9l10-10 M7 14l9-9 M7 14a2 2 0 0 0 3 3l8-8",
 poll:"M4 20V10M11 20V4M18 20v-7",search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
 close:"M5 5l14 14M19 5L5 19", stop:"M5 5h14v14H5z",more:"M5 12h14M12 5v14"
};
function icon(action,label,key=action){
 return '<button type="button" data-chat="'+action+'" title="'+label+'" aria-label="'+label+'"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg></button>';
}
export function shell(t){
 const placeholder=t("Message","Ujumbe");
 return `<section id="community"><div class="groupHead"><span class="mark"></span><div><strong>Digital Elites</strong><small>${t("Members group","Kundi la wanachama")}</small></div>${icon("refresh",t("Check for updates","Sasisha app")).replace('data-chat=','data-action=')}${icon("search",t("Search","Tafuta"))}${icon("phone",t("Voice call","Simu ya sauti"))}${icon("video",t("Video call","Simu ya video"))}</div>
 <input id="chatFilter" type="text" hidden placeholder="${t("Search last 100 messages","Tafuta ujumbe 100 wa mwisho")}" maxlength="100">
 <div id="room" hidden></div><div id="noChat" hidden>${t("No results","Hakuna matokeo")}</div>
 <section id="messages" role="log" aria-live="polite">${t("Loading…","Inapakia…")}</section>
 <div class="writeBox"><div id="quote" hidden></div><div id="pendingFile" hidden></div>
 <div id="extras" hidden><button data-chat="file">${t("File","Faili")}</button><button data-chat="media">${t("Photo or video","Picha au video")}</button><button data-chat="poll">${t("Poll","Kura")}</button></div>
 <div class="writeRow">${icon("more",t("Attach or poll","Ambatisha au kura"))}<textarea rows="1" maxlength="1000" aria-label="${placeholder}" placeholder="${placeholder}"></textarea>${icon("mic",t("Record voice","Rekodi sauti"))}${icon("send",t("Send","Tuma"))}</div></div></section>`;
}
export function community({db,user,admin,t,esc,notice,fail,showDialog,dt,searchMessages}){
 const root=document.querySelector("#community"), q=s=>root.querySelector(s), log=q("#messages"), box=q("textarea");
 const bucket=db.storage.from("de-chat");
 let rows=[],reply,file,rec,timer,recording=false,call,alive=true,sending=false,version=0,last="",preview,starting=false;
 const api=async(op,data={})=>{
  if(!alive&&op!=="leave")throw Error("session_changed");
  const r=await db.rpc("de_chat",{op,data});
  if(r.error)throw r.error;
  return r.data;
 };
 const hide=s=>q(s).hidden=true;
 function clearFile(){
  if(preview)URL.revokeObjectURL(preview);
  preview=file=null; hide("#pendingFile"); q("#pendingFile").replaceChildren();
 }
 function selected(f){
  if(!alive||!f)return;
  if(!f.size||f.size>52428800)return notice(t("Choose a non-empty file up to 50 MiB","Chagua faili lenye data hadi MiB 50"));
  clearFile();file=f;
  const node=q("#pendingFile");node.hidden=false;
  node.innerHTML='<span>'+esc(f.name)+' · '+Math.ceil(f.size/1024)+' KB</span>'+icon("discard",t("Remove","Ondoa"),"close");
  if(/^(audio|video)\//.test(f.type)){
   const audio=document.createElement(f.type.split("/")[0]);audio.controls=true;audio.playsInline=true;audio.src=preview=URL.createObjectURL(f);node.append(audio);
  }
 }
 async function record(){
  if(rec?.state==="recording"){rec.stop();return}
  if(file||recording||starting||call)return notice(t("Finish the current action first","Maliza unachofanya kwanza"));
  recording=true;let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive){stream.getTracks().forEach(x=>x.stop());return}
   const chunks=[], recorder=rec=new MediaRecorder(stream);
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onstop=()=>{
    stream.getTracks().forEach(x=>x.stop());clearInterval(timer);recording=false;
    if(!alive)return;
    q('[data-chat=mic]').outerHTML=icon("mic",t("Record voice","Rekodi sauti"));
    box.placeholder=t("Message","Ujumbe");box.readOnly=false;
    const type=recorder.mimeType.split(";")[0]||"audio/webm";
    selected(new File(chunks,"Voice-"+Date.now()+(type.includes("mp4")?".m4a":type.includes("ogg")?".ogg":".webm"),{type}));
   };
   recorder.start(1000);box.readOnly=true;box.placeholder="● 0:00";
   q('[data-chat=mic]').outerHTML=icon("mic",t("Stop recording","Maliza kurekodi"),"stop");
   let sec=0;timer=setInterval(()=>{sec++;box.placeholder="● "+Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0");if(sec>=300&&recorder.state==="recording")recorder.stop()},1000);
  }catch(e){stream?.getTracks().forEach(x=>x.stop());recording=false;notice(t("Microphone unavailable. Check permissions.","Mikrofoni haipatikani. Kagua ruhusa."))}
 }
 function clearReply(){reply=null;hide("#quote")}
 async function send(poll){
  if(sending||recording||!alive)return;
  const draftText=box.value;
  const body=poll?.body||box.value.trim()||file?.name.slice(0,180);
  if(!body)return;
  sending=true;
  const data={body,reply:reply?.id,choices:poll?.choices};
  const controls=[...q(".writeBox").querySelectorAll("button")];
  controls.forEach(x=>x.disabled=true);
  try{
   if(file&&!poll){
    const path=user.id+"/"+crypto.randomUUID();
    const r=await bucket.upload(path,file.slice(0,file.size,"application/octet-stream"),{contentType:"application/octet-stream"});
    if(r.error)throw r.error;
    data.attachment=path;data.filename=file.name.slice(0,180);
   }
   await api("post",data);
   if(!poll){if(box.value===draftText)box.value="";clearFile()}
   clearReply();await refresh(true);return true;
  }catch(e){
   if(data.attachment)await bucket.remove([data.attachment]).catch(()=>{});
   fail(e);
  }finally{sending=false;controls.forEach(x=>x.disabled=false)}
 }
 function poll(){
  const modal=showDialog('<h2>'+t("Create poll","Anzisha kura")+'</h2><label>'+t("Question","Swali")+'<input maxlength="280"></label><label>'+t("2–8 options, one per line","Chaguo 2–8, moja kila mstari")+'<textarea rows="5" maxlength="728"></textarea></label><p role="alert"></p><button class="wide" id="postPoll">'+t("Send poll","Tuma kura")+'</button>');
  const submit=modal.querySelector("#postPoll");
  submit.onclick=async()=>{
    const body=modal.querySelector("input").value.trim(),choices=modal.querySelector("textarea").value.split("\n").map(x=>x.trim()).filter(Boolean);
    const error=modal.querySelector("p");
    if(!body||choices.length<2||choices.length>8||choices.some(x=>x.length>90)||new Set(choices.map(x=>x.toLowerCase())).size!==choices.length){error.textContent=t("Enter a question and 2–8 distinct options, up to 90 characters each.","Andika swali na chaguo 2–8 tofauti, herufi 90 kila moja.");return}
    submit.disabled=true;
    if(await send({body,choices}))modal.close();else error.textContent=t("Could not send. Try again.","Imeshindikana kutuma. Jaribu tena.");
    submit.disabled=false;
  };
 }
 function kind(name=""){
  if(/^Voice-.*[.]webm$/i.test(name)||/[.](mp3|aac|m4a|ogg|wav|opus|weba|flac)$/i.test(name))return "audio";
  if(/[.](webm|mp4|mov|m4v|ogv)$/i.test(name))return "video";
  if(/[.](jpg|jpeg|webp|png|gif|avif)$/i.test(name))return "img";
 }
 function summary(m){
  if(m.body!==m.filename)return m.body;
  return ({audio:t("Voice message","Ujumbe wa sauti"),video:"Video",img:t("Photo","Picha")})[kind(m.filename)]||m.body;
 }
 function attachment(m){
  const tag=kind(m.filename);
  return '<div class="attachment '+(tag||"document")+'">'+
   (tag?'<div class="inlineMedia" data-media="'+m.id+'"><span>'+esc(summary({...m,body:m.filename}))+'</span></div>':"")+
   '<button class="fileLink" data-chat="open:'+m.id+'">↓ '+(tag?t("Download","Pakua"):esc(m.filename))+'</button></div>';
 }
 async function signed(m){
  const {data,error}=await bucket.createSignedUrl(m.attachment,300,{download:m.filename});
  if(error)throw error;
  return data.signedUrl;
 }
 async function openFile(m,button){
  button.disabled=true;
  try{
   const url=await signed(m);
   if(!alive||!button.isConnected)return;
   const link=document.createElement("a");link.href=url;link.rel="noreferrer";link.download=m.filename;
   link.click();
  }finally{button.disabled=false}
 }
 async function loadMedia(node){
  const m=rows.find(x=>String(x.id)===node.dataset.media);
  if(!m||!alive||node.dataset.loading)return;
  node.dataset.loading="1";
  const retry=()=>{
   if(!alive||!node.isConnected)return;
   delete node.dataset.loading;
   const b=document.createElement("button");
   b.textContent=t("Reload preview","Pakia tena");b.onclick=()=>loadMedia(node);node.replaceChildren(b);
  };
  try{
   const url=await signed(m);
   if(!alive||!node.isConnected)return;
   const tag=kind(m.filename),el=document.createElement(tag);
   el.onerror=retry;
   if(tag==="img"){el.alt=m.filename;el.loading="lazy"}
   else{
    el.controls=true;el.playsInline=true;el.preload="metadata";
    el.onplay=()=>log.querySelectorAll("audio,video").forEach(x=>{if(x!==el)x.pause()});
   }
   el.src=url;node.replaceChildren(el);
  }catch{retry()}
 }
 const visible=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){visible.unobserve(e.target);loadMedia(e.target)}
 },{root:log,rootMargin:"180px"});
 function markup(m,results){
  const p=rows.find(x=>x.id===m.reply_to),vote=results[m.id]||{},counts=vote.counts||{};
  return '<div class="bubble '+(m.sender===user.id?"mine":"")+'" id="msg-'+m.id+'"><b>'+esc(m.name)+'</b>'+
  (m.reply_to?'<button class="quoted" data-chat="jump:'+m.reply_to+'">'+(p?esc(p.name)+" · "+esc(summary(p).slice(0,110)):t("Earlier message","Ujumbe wa awali"))+'</button>':'')+
  (m.body!==m.filename?'<div class="msgText">'+esc(m.body)+'</div>':'')+
  (m.attachment?attachment(m):"")+
  (m.choices?m.choices.map((choice,i)=>'<button aria-pressed="'+(vote.mine===i)+'" class="vote" data-chat="vote:'+m.id+':'+i+'"><span>'+(vote.mine===i?"✓ ":"")+esc(choice)+'</span><strong>'+(counts[i]||0)+'</strong></button>').join("")+'<small>'+t("Votes","Kura")+' · '+Object.values(counts).reduce((a,b)=>a+b,0)+'</small>':'')+
  '<div class="msgMeta">'+(admin?'<button data-action="moderate:'+m.id+'" class="clear">'+t("Remove","Ondoa")+'</button>':'')+'<time title="'+esc(dt(m.sent))+'">'+new Date(m.sent).toLocaleTimeString("en-GB",{timeZone:"Africa/Dar_es_Salaam",hour:"2-digit",minute:"2-digit"})+'</time>'+icon("reply:"+m.id,t("Reply","Jibu"),"reply")+'</div></div>';
 }
 async function refresh(force=false){
  const seq=++version;
  try{
   const r=await db.from("cp_messages").select("*").order("id",{ascending:false}).limit(100);
   if(r.error)throw r.error;
   if(!alive||seq!==version)return;
   const fingerprint=JSON.stringify(r.data);
   if(fingerprint===last)return;
   const ids=r.data.filter(x=>x.choices).map(x=>x.id);
   const results=ids.length?await api("results",{ids}):{};
   if(!alive||seq!==version)return;
   const bottom=!last||force===true||log.scrollHeight-log.scrollTop-log.clientHeight<80;
   rows=r.data.reverse();last=fingerprint;
   const keep=new Set(rows.map(x=>"msg-"+x.id));
   for(const child of [...log.children])if(!keep.has(child.id)){child.querySelectorAll(".inlineMedia").forEach(n=>visible.unobserve(n));child.remove()}
   if(!log.children.length)log.textContent="";
   for(const m of rows){
    const old=q("#msg-"+m.id),html=markup(m,results);
    if(!old)log.insertAdjacentHTML("beforeend",html);
    else if(old.dataset.rev!==String(m.revision)||old.dataset.reply!==String(m.reply_to))old.outerHTML=html;
    const el=q("#msg-"+m.id);el.dataset.rev=m.revision;el.dataset.reply=m.reply_to;
   }
   if(!rows.length)log.textContent=t("Start the conversation","Anzisha mazungumzo");
   log.querySelectorAll(".inlineMedia:not([data-loading])").forEach(n=>visible.observe(n));
   searchMessages();if(bottom)log.scrollTop=log.scrollHeight;
  }catch(e){if(alive)fail(e)}
 }
 async function roomStatus(){
  if(!alive||call||starting||document.hidden)return;
  try{
   const {peers}=await api("room");
   if(!alive||call||starting||document.hidden)return;
   const banner=q("#room");banner.hidden=!peers.length;
   banner.innerHTML=peers.length?'<div class="line"><strong>'+t("Live call","Simu inaendelea")+' · '+peers.length+'/6</strong><button data-chat="phone">'+t("Join","Jiunge")+'</button></div>':"";
  }catch(e){if(alive&&e.message==="inactive"){dispose();root.replaceChildren(t("Access expired","Muda wa uanachama umeisha"))}}
 }
 async function relay(){
  try{
   const token=(await db.auth.getSession()).data.session?.access_token;
   if(!token)return [];
   const url=!DE_LOCAL&&location.hostname==="creativepros.invalid"?"https://digital-elites.vercel.app/api/turn":"/api/turn";
   const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(11000)});
   if(response.ok)return (await response.json()).iceServers||[];
  }catch{}
  return [];
 }
 async function handle(button){
  const [key,id,option]=button.dataset.chat.split(":"),m=rows.find(x=>String(x.id)===id);
  if(key==="search"){const f=q("#chatFilter");f.hidden=!f.hidden;f.value="";searchMessages();if(!f.hidden)f.focus();return}
  if(key==="more"){q("#extras").hidden=!q("#extras").hidden;return}
  hide("#extras");
  if(key==="mic")return record();
  if(key==="send")return send();
  if(key==="discard")return clearFile();
  if(key==="cancel")return clearReply();
  if(key==="poll")return recording?notice(t("Finish recording first","Maliza kurekodi kwanza")):poll();
  if(key==="file"||key==="media"){
   const picker=document.createElement("input");picker.type="file";picker.accept=key==="file"?"*/*":"image/*,video/*";
   picker.onchange=()=>selected(picker.files[0]);picker.click();return;
  }
  if(key==="phone"||key==="video"){
   if(starting||recording||call)return;
   starting=true;
   try{call=await joinRoom(q("#room"),api,t,notice,key==="video",()=>alive,()=>{call=null;roomStatus()},navigator.mediaDevices,undefined,relay)}
   finally{starting=false}
   return;
  }
  if(!m)return notice(t("Outside the last 100 messages","Ujumbe uko nje ya 100 ya mwisho"));
  if(key==="reply"){
   if(sending||recording)return;
   reply=m;q("#quote").hidden=false;
   q("#quote").innerHTML="<span>"+esc(m.name)+" · "+esc(summary(m).slice(0,90))+"</span>"+icon("cancel",t("Cancel","Ghairi"),"close");box.focus({preventScroll:true});
  }
  if(key==="jump"){q("#chatFilter").value="";searchMessages();q("#msg-"+id).scrollIntoView({block:"center",behavior:"smooth"})}
  if(key==="open")await openFile(m,button);
  if(key==="vote"){await api("vote",{id,choice:Number(option)});last="";await refresh()}
 }
 let gesture,skipClick=0;
 const bubbleAt=e=>e.target.closest("button,a,video,audio,input,textarea")?null:e.target.closest(".bubble");
 function finish(e,cancel=false){
  if(!gesture||gesture.id!==e.pointerId)return;
  const {el,dx}=gesture;gesture=null;
  el.style.transform="";el.classList.remove("moving","readyReply");
  if(!cancel&&Math.abs(dx)>8){
   skipClick=performance.now()+450;
   if(Math.abs(dx)>=54)el.querySelector('[data-chat^="reply:"]').click();
  }
 }
 log.addEventListener("pointerdown",e=>{
  const el=bubbleAt(e);
  if(!el||!e.isPrimary||e.button!==0)return;
  gesture={el,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0};
 });
 log.addEventListener("pointermove",e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const {el,x,y}=gesture,dx=e.clientX-x,dy=e.clientY-y;
  if(!gesture.dx&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>6)return finish(e,true);
  if(!gesture.dx&&Math.abs(dx)<9)return;
  if(!gesture.dx)el.setPointerCapture(e.pointerId);
  gesture.dx=dx;el.classList.add("moving");el.classList.toggle("readyReply",Math.abs(dx)>=54);
  el.style.transform="translateX("+Math.max(-72,Math.min(72,dx))+"px)";
 });
 log.addEventListener("pointerup",e=>finish(e));
 log.addEventListener("pointercancel",e=>finish(e,true));
 log.addEventListener("lostpointercapture",e=>finish(e,true));
 log.addEventListener("click",e=>{
  const el=bubbleAt(e);
  if(el&&performance.now()>skipClick&&window.getSelection().isCollapsed)el.querySelector('[data-chat^="reply:"]').click();
 });
 root.onclick=e=>{const b=e.target.closest("[data-chat]");if(b)handle(b).catch(fail)};

 box.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}};
 const interval=setInterval(roomStatus,8000);
 function dispose(){
  if(!alive)return;
  visible.disconnect();call?.();alive=false;clearInterval(interval);clearInterval(timer);
  if(rec?.state==="recording")rec.stop();
  rec?.stream.getTracks().forEach(x=>x.stop());clearFile();
  window.removeEventListener("pagehide",dispose);
  window.removeEventListener("de-background",pauseMedia);
 }
 function pauseMedia(){
  call?.();
  if(rec?.state==="recording")rec.stop();
  root.querySelectorAll("audio,video").forEach(el=>el.pause());
 }
 window.addEventListener("de-background",pauseMedia);
 window.addEventListener("pagehide",dispose);roomStatus();
 return {refresh,dispose,busy:()=>!!(call||sending||starting||recording),hasDraft:()=>!!(reply||file||box.value)};
}
