// One active room per community. Each participant has one audio and one video transceiver.
export async function joinRoom(panel,api,t,notice,video,alive,onEnd,media=navigator.mediaDevices,observe=()=>{},relay=async()=>[]){
 const peer=crypto.randomUUID(),links=new Map();
 let stream,display,cam,closed=false,busy=false,loop,joined=false,errors=0;
 const stop=s=>s?.getTracks().forEach(x=>x.stop());
 const track=()=>display?.getVideoTracks()[0]||cam||null;
 function leave(){
  if(closed)return;
  closed=true;clearInterval(loop);stop(stream);stop(display);cam?.stop();
  for(const {pc} of links.values())pc.close();
  if(joined)api("leave",{peer}).catch(()=>{});
  panel.replaceChildren();panel.hidden=true;onEnd();
 }
 function warn(e){
  notice(e.message?.includes("room_full")?t("Call full (6)","Simu imejaa (6)"):t("Call unavailable. Check network and permissions.","Simu haipatikani. Kagua mtandao na ruhusa."));
 }
 try{
  stream=await media.getUserMedia({audio:true,video:video?{width:{ideal:640},height:{ideal:360}}:false});
  if(!alive()){stop(stream);return}
  cam=stream.getVideoTracks()[0];
  const servers=await relay();
  if(!alive()){stop(stream);return}
  await api("join",{peer,video});joined=true;
  if(!alive()){leave();return}
  panel.hidden=false;
  panel.innerHTML='<div class="line"><strong id="roomSize"></strong><button id="hang">'+t("Leave","Ondoka")+'</button></div><div class="participants"><div><video autoplay muted playsinline></video><small>'+t("You","Wewe")+'</small></div></div><div class="callTools"><button id="mute"></button><button id="camera"></button><button id="screen"></button></div>';
  const q=s=>panel.querySelector(s),audio=stream.getAudioTracks()[0],local=q("video");
  const labels=()=>{
   q("#mute").textContent=audio.enabled?t("Mute","Nyamazisha"):t("Unmute","Washa sauti");
   q("#camera").textContent=cam?t("Camera off","Zima kamera"):t("Camera on","Washa kamera");
   q("#screen").hidden=!media.getDisplayMedia;
   q("#screen").textContent=display?t("Stop sharing","Acha kushiriki"):t("Share screen","Shiriki skrini");
   local.hidden=!track();local.srcObject=track()?new MediaStream([track()]):null;
  };
  async function change(){
   if(closed)return;
   labels();
   await Promise.all([...links.values()].map(x=>x.sender.replaceTrack(track())));
  }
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
     const s=await media.getDisplayMedia({video:true,audio:false});
     if(closed)return stop(s);
     display=s;s.getVideoTracks()[0].onended=()=>{if(display===s){display=null;change().catch(warn)}};
    }
    await change();
   }catch(e){warn(e)}finally{b.disabled=false}
  };
  async function publish(pc,id,desc){
   await pc.setLocalDescription(desc);
   if(pc.iceGatheringState!=="complete")await new Promise(resolve=>{
    const timeout=setTimeout(resolve,5000);
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete"){clearTimeout(timeout);resolve()}};
   });
   if(!closed&&links.has(id)&&!pc.localDescription.sdp.includes("a=candidate:")){
    links.get(id).card.querySelector("small").textContent=t("No media route. Check network and rejoin.","Mtandao haujaunganisha simu. Jaribu kujiunga tena.");
   }
   if(!closed&&links.has(id))await api("signal",{peer,to:id,payload:pc.localDescription.toJSON()});
  }
  async function connect(p,signal){
   let link=links.get(p.id);
   if(!link){
    const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},...servers]});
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
    pc.onconnectionstatechange=()=>{label.textContent=p.name+" · "+({connected:t("Live","Moja kwa moja"),failed:t("Reconnect by rejoining","Ondoka ujiunge tena"),disconnected:t("Disconnected","Imekatika")}[pc.connectionState]||"…")};
    pc.addTrack(audio,stream);
    const sender=pc.addTransceiver(track()||"video",{direction:"sendrecv"}).sender;
    link={pc,sender,card};links.set(p.id,link);
    if(peer<p.id)await publish(pc,p.id,await pc.createOffer());
   }
   const {pc}=link;
   if(signal&&!pc.remoteDescription&&signal.type===(peer<p.id?"answer":"offer")){
    await pc.setRemoteDescription(signal);
    if(!signal.sdp.includes("a=candidate:"))link.card.querySelector("small").textContent=t("No media route. Rejoin.","Muunganisho umeshindikana. Jiunge tena.");
    if(signal.type==="offer")await publish(pc,p.id,await pc.createAnswer());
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
  loop=setInterval(pulse,2500);pulse();
  return leave;
 }catch(e){leave();warn(e)}
}
