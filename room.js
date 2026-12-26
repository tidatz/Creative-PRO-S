// Android 18+ requests a new, user-approved MediaProjection per share.
// Only the native main frame can supply frames. Never save captured images.
function shareAndroid(){
 const id=crypto.randomUUID(),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 let stopped=false,pending=false,active=false,stream,timer;
 return new Promise((resolve,reject)=>{
  function end(){
   if(stopped)return;
   stopped=true;clearTimeout(timer);window.removeEventListener("de-projection",frame);
   location.assign("tz.digitalelites.community://share/stop/"+id);
   if(active){
    const tr=stream.getVideoTracks()[0];tr.stop();tr.dispatchEvent(new Event("ended"));
   }else reject(Error("screen_cancelled"));
   canvas.width=1;
  }
  function frame({detail}){
   if(detail?.id!==id||stopped)return;
   if(!detail.jpeg)return end();
   if(pending)return;
   pending=true;
   const img=new Image();
   img.onload=()=>{
    pending=false;if(stopped)return;
    if(!active){canvas.width=img.width;canvas.height=img.height}
    ctx.drawImage(img,0,0);
    clearTimeout(timer);timer=setTimeout(end,12500);
    if(!active){
     try{stream=canvas.captureStream(6)}catch{return end()}
     active=true;stream.release=end;resolve(stream);
    }
   };
   img.onerror=end;img.src="data:image/jpeg;base64,"+detail.jpeg;
  }
  window.addEventListener("de-projection",frame);
  timer=setTimeout(end,60000);
  location.assign("tz.digitalelites.community://share/start/"+id);
 });
}
// One active room per community. Each participant has one audio and one video transceiver.
export async function joinRoom(panel,api,t,notice,video,alive,onEnd,media=navigator.mediaDevices,observe=()=>{},relay=async()=>[]){
 const android=media===navigator.mediaDevices&&location.origin==="https://digital-elites.vercel.app"&&Number(navigator.userAgent.match(/DigitalElitesAndroid\/(\d+)/)?.[1])>=18;
 const peer=crypto.randomUUID(),links=new Map();
 let stream,display,cam,closed=false,busy=false,loop,joined=false,errors=0;
 const stop=s=>{if(!s)return;for(const x of s.getTracks()){x.onended=null;x.stop()}s.release?.()};
 const track=()=>display?.getVideoTracks()[0]||cam||null;
 function leave(){
  if(closed)return;
  closed=true;window.removeEventListener("pagehide",leave);clearInterval(loop);stop(stream);stop(display);cam?.stop();
  for(const {pc} of links.values())pc.close();
  if(joined)api("leave",{peer}).catch(()=>{});
  panel.classList.remove("sharing");panel.replaceChildren();panel.hidden=true;onEnd();
 }
 function warn(e){
  if(e.message==="screen_cancelled"||e.name==="AbortError")return notice(t("Screen sharing cancelled or unavailable.","Ushiriki wa skrini umesitishwa au haupatikani."));
  notice(e.message?.includes("room_full")?t("Call full (6)","Simu imejaa (6)"):t("Call unavailable. Check network and permissions.","Simu haipatikani. Kagua mtandao na ruhusa."));
 }
 try{
  const audioOptions={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
  try{stream=await media.getUserMedia({audio:audioOptions,video:video?{width:{ideal:640},height:{ideal:360}}:false})}
  catch(error){
   if(!video||!alive())throw error;
   stream=await media.getUserMedia({audio:audioOptions});
   notice(t("Camera unavailable. Joined with audio.","Kamera haipatikani. Umejiunga kwa sauti."));
  }
  if(!alive()){stop(stream);return}
  cam=stream.getVideoTracks()[0];
  let servers=await relay();
  let renewAt=Date.now()+(servers.length?3000000:60000);
  let renewal;
  async function refreshServers(){
   if(Date.now()<renewAt)return;
   if(!renewal)renewal=relay().then(next=>{
    servers=next;renewAt=Date.now()+(next.length?3000000:60000);
   }).finally(()=>{renewal=null});
   await renewal;
  }
  if(!alive()){stop(stream);return}
  await api("join",{peer,video:!!cam});joined=true;
  if(!alive()){leave();return}
  panel.hidden=false;
  panel.innerHTML='<div class="line"><strong id="roomSize"></strong><button id="hang">'+t("Leave","Ondoka")+'</button></div><div class="participants"><div><video autoplay muted playsinline></video><small>'+t("You","Wewe")+'</small></div></div><div class="callTools"><button id="mute"></button><button id="camera"></button><button id="screen"></button></div>';
  const q=s=>panel.querySelector(s),audio=stream.getAudioTracks()[0],local=q("video");
  const labels=()=>{
   q("#mute").setAttribute("aria-pressed",String(!audio.enabled));
   q("#mute").textContent=audio.enabled?t("Mute","Nyamazisha"):t("Unmute","Washa sauti");
   q("#camera").textContent=cam?t("Camera off","Zima kamera"):t("Camera on","Washa kamera");
   q("#screen").hidden=!android&&!media.getDisplayMedia;
   q("#camera").disabled=!!display;
   if(cam)cam.enabled=!display;
   panel.classList.toggle("sharing",!!display);
   q("#screen").textContent=display?t("Stop sharing","Acha kushiriki"):t("Share screen","Shiriki skrini");
   local.hidden=!track()||!!display;
   local.srcObject=local.hidden?null:new MediaStream([track()]);
   local.nextElementSibling.textContent=display?t("Sharing your screen","Unashiriki skrini"):t("You","Wewe");
  };
  async function change(){
   if(closed)return;
   labels();
   await Promise.all([...links.values()].map(x=>x.sender?.replaceTrack(track())));
  }
  audio.onended=()=>{if(!closed){leave();notice(t("Microphone disconnected.","Mikrofoni imetenganishwa."))}};
  window.addEventListener("pagehide",leave);
  labels();q("#hang").onclick=leave;
  q("#mute").onclick=()=>{audio.enabled=!audio.enabled;labels()};
  q("#camera").onclick=async e=>{
   const b=e.currentTarget;b.disabled=true;
   try{
    if(cam){cam.stop();cam=null}
    else {const s=await media.getUserMedia({video:{width:{ideal:640}}});if(closed)return stop(s);cam=s.getVideoTracks()[0]}
    await change();
   }catch(e){warn(e)}finally{b.disabled=false}
  };
  q("#screen").onclick=async e=>{
   const b=e.currentTarget;b.disabled=true;
   try{
    if(display){stop(display);display=null}
    else{
     const s=android?await shareAndroid():await media.getDisplayMedia({video:true,audio:false});
     if(closed)return stop(s);
     display=s;s.getVideoTracks()[0].onended=()=>{if(display===s){display=null;change().catch(warn)}};
    }
    await change();
   }catch(e){warn(e)}finally{b.disabled=false}
  };
  async function publish(pc,id,desc){
   const current=()=>!closed&&links.get(id)?.pc===pc;
   await pc.setLocalDescription(desc);
   // The DB keeps only one SDP per direction. Do not consume that slot
   // with an empty description or cut off slow TURN/TLS gathering.
   const until=Date.now()+14500;
   while(current() && pc.iceGatheringState!=="complete" && Date.now()<until){
    const sdp=pc.localDescription?.sdp||"";
    if(sdp.includes(" typ relay") && Date.now()>until-4500)break;
    await new Promise(resolve=>setTimeout(resolve,150));
   }
   if(!current())return;
   if(!pc.localDescription?.sdp.includes("a=candidate:")){
    const link=links.get(id);
    link.label.textContent=t("No media route. Check network and rejoin.","Hakuna njia ya sauti au video. Kagua mtandao na ujiunge tena.");
    link.retryAt=Date.now()+3000;
    renewAt=0;
    return;
   }
   for(let attempt=0;current();attempt++){
    try{await api("signal",{peer,to:id,payload:pc.localDescription.toJSON()});break}
    catch(err){if(attempt>=2){leave();throw err;}await new Promise(r=>setTimeout(r,600*(attempt+1)))}
   }
  }
  async function showRoute(link){
   const {pc,label,name}=link;
   if(pc.connectionState!=="connected"||link.reading||closed)return;
   link.reading=true;
   try{
    const stats=await pc.getStats();
    const transport=[...stats.values()].find(x=>x.type==="transport"&&x.selectedCandidatePairId);
    const pair=transport?stats.get(transport.selectedCandidatePairId):[...stats.values()].find(x=>x.type==="candidate-pair"&&x.nominated&&x.state==="succeeded");
    if(!pair||closed||pc.connectionState!=="connected")return;
    const l=stats.get(pair.localCandidateId),r=stats.get(pair.remoteCandidateId);
    const relayed=l?.candidateType==="relay"||r?.candidateType==="relay";
    if(!relayed&&(!l?.candidateType||!r?.candidateType))return;
    const path=relayed?"TURN":t("Direct","Moja kwa moja");
    label.textContent=name+" · "+t("Live","Hewani")+" · "+path;
   }catch{}finally{link.reading=false}
  }
  async function connect(p,signal){
   let link=links.get(p.id);
   const retry=!!link?.retryAt;
   if(link?.retryAt && Date.now()>=link.retryAt && !link.retried){
    link.pc.close();link.card.remove();links.delete(p.id);
    link=null;
   }
   if(!link){
    await refreshServers();if(closed)return;
    const pc=new RTCPeerConnection({iceServers:[{urls:["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478"]},...servers]});
    observe(pc);
    const card=document.createElement("div"),remote=document.createElement("video"),label=document.createElement("small");
    card.append(remote,label);q(".participants").append(card);label.textContent=p.name+" …";
    remote.autoplay=remote.playsInline=remote.controls=true;
    const incoming=new MediaStream();remote.srcObject=incoming;
    pc.ontrack=e=>{
     incoming.addTrack(e.track);
     const resume=()=>remote.play().catch(()=>{
      if(card.querySelector("button"))return;
      const play=document.createElement("button");
      play.textContent=t("Play call audio","Sikiliza simu");
      play.onclick=()=>remote.play().then(()=>play.remove()).catch(warn);
      card.append(play);
     });
     e.track.onunmute=resume;resume();
    };
    pc.onconnectionstatechange=()=>{label.textContent=p.name+" · "+({connected:t("Live","Moja kwa moja"),failed:(servers.length?t("Reconnect by rejoining","Ondoka ujiunge tena"):t("No connection. TURN unavailable.","Imeshindikana. TURN haipatikani.")),disconnected:t("Disconnected","Imekatika")}[pc.connectionState]||"…")};
    link={pc,card,remote,label,name:p.name,retried:retry,started:Date.now()};links.set(p.id,link);
    if(peer<p.id){
     pc.addTrack(audio,stream);
     link.sender=pc.addTransceiver(track()||"video",{direction:"sendrecv"}).sender;
     await publish(pc,p.id,await pc.createOffer());
    }
   }
   if(!link.checkAt||Date.now()>=link.checkAt){link.checkAt=Date.now()+5000;showRoute(link)}
   link.remote.classList.toggle("audioOnly",p.video===false);
   const {pc}=link;
   // A peer that gathered no candidates sends no SDP. Keep listening for a late retry.
   if(!signal&&!pc.remoteDescription&&!link.retryAt&&Date.now()-link.started>=18000){
    link.label.textContent=p.name+" · "+t("Waiting for peer. Check network and rejoin if needed.","Inasubiri mwenzako. Kagua mtandao na ujiunge tena ikihitajika.");
   }
   if(signal&&!pc.remoteDescription&&signal.type===(peer<p.id?"answer":"offer")){
    await pc.setRemoteDescription(signal);
    if(!signal.sdp.includes("a=candidate:"))link.card.querySelector("small").textContent=t("No media route. Rejoin.","Muunganisho umeshindikana. Jiunge tena.");
    if(signal.type==="offer"){
     // Reuse the offered m-lines. Pre-creating a second transceiver can make the answer receive-only.
     for(const tr of pc.getTransceivers()){
      const isAudio=tr.receiver.track.kind==="audio";
      tr.direction="sendrecv";
      if(!isAudio)link.sender=tr.sender;
      await tr.sender.replaceTrack(isAudio?audio:track());
     }
     await publish(pc,p.id,await pc.createAnswer());
    }
   }
  }
  async function pulse(){
   if(busy||closed)return;
   busy=true;
   try{
    const {peers,signals}=await api("pulse",{peer,video:!!track()});
    if(closed)return;
    q("#roomSize").textContent=t("Group call","Simu ya kundi")+" · "+peers.length+"/6";
    for(const [id,l] of links)if(!peers.some(p=>p.id===id)){l.pc.close();l.card.remove();links.delete(id)}
    await Promise.all(peers.filter(p=>p.id!==peer).map(p=>connect(p,signals[p.id])));
    errors=0;
   }catch(e){if(!closed&&(/inactive|call_ended/.test(e.message)||++errors>=3)){leave();warn(e)}}finally{busy=false}
  }
  loop=setInterval(pulse,2000);pulse();
  return leave;
 }catch(e){leave();warn(e)}
}
