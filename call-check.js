// Uses the same join, negotiation and screen replacement code as the group.
// Only local signaling and test inputs. No real user media or member data.
import {joinRoom} from "./room.js";
const run=document.querySelector("#run"),status=document.querySelector("#result"),list=document.querySelector("#checks");
run.onclick=async()=>{
 run.disabled=true;list.replaceChildren();status.textContent="Inaunganisha…";
 const ctx=new AudioContext(),peers=new Map(),signals=new Map(),stops=[],intervals=[],pcs=[];
 const frame=(color,width)=>{
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=180;
  const g=canvas.getContext("2d");let tick=0;
  const paint=()=>{g.fillStyle=color;g.fillRect(0,0,width,180);g.fillStyle="white";g.fillRect(tick++%width,0,3,10)};
  paint();intervals.push(setInterval(paint,100));return canvas.captureStream(10);
 };
 const media={
  getUserMedia:async options=>{
   const stream=new MediaStream();
   if(options.audio){
    const sink=ctx.createMediaStreamDestination(),silence=ctx.createConstantSource();
    silence.offset.value=0;silence.connect(sink);silence.start();
    stream.addTrack(sink.stream.getAudioTracks()[0]);
   }
   if(options.video)stream.addTrack(frame("red",320).getVideoTracks()[0]);
   return stream;
  },
  getDisplayMedia:async()=>frame("blue",480)
 };
 const api=async(op,d)=>{
  if(op==="join")peers.set(d.peer,{id:d.peer,name:"Digital Elites"});
  if(op==="signal")signals.set(d.to,{[d.peer]:d.payload});
  if(op==="leave")peers.delete(d.peer);
  return {peers:[...peers.values()],signals:signals.get(d.peer)||{}};
 };
 async function until(test,title,timeout=20000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
   if(await test()){
    const li=document.createElement("li");li.textContent="✓ "+title;list.append(li);return;
   }
   await new Promise(r=>setTimeout(r,250));
  }
  throw Error(title);
 }
 const panels=[document.createElement("div"),document.createElement("div")];
 for(const panel of panels){panel.hidden=true;document.body.append(panel)}
 try{
  await ctx.resume();
  for(const panel of panels)stops.push(await joinRoom(panel,api,x=>x,()=>{},false,()=>true,()=>{},media,pc=>pcs.push(pc)));
  await until(()=>pcs.length===2&&pcs.every(pc=>pc.connectionState==="connected"),"Muunganisho wa WebRTC",35000);
  await until(async()=> (await Promise.all(pcs.map(async pc=>[...(await pc.getStats()).values()].some(x=>x.type==="inbound-rtp"&&x.kind==="audio"&&x.packetsReceived>3)))).every(Boolean),"Pakiti za sauti kimya pande zote mbili");
  for(const i of [0,1]){
  const receiver=panels[1-i].querySelector(".participants div:nth-child(2) video");
  const canvas=document.createElement("canvas"),context=canvas.getContext("2d",{willReadFrequently:true});
  const received=channel=>{
   if(receiver.readyState<2)return false;
   context.drawImage(receiver,0,0,20,20);
   return context.getImageData(10,10,1,1).data[channel]>180;
  };
  panels[i].querySelector("#camera").click();
  await until(()=>received(0),"Picha ya majaribio ya kamera");
  panels[i].querySelector("#screen").click();
  await until(()=>received(2),"Kubadili kwenda picha ya skrini ya majaribio");
  panels[i].querySelector("#screen").click();
  await until(()=>received(0),"Kurudi kwenye picha ya kamera");
  }
  status.textContent="Jaribio la ndani limefaulu. Jaribu pia kwenye vifaa viwili.";
 }catch(e){
  for(const pc of pcs)console.info(JSON.stringify([pc.connectionState,...[...(await pc.getStats()).values()].filter(x=>["inbound-rtp","outbound-rtp"].includes(x.type)).map(x=>[x.kind,x.type,x.packetsSent,x.packetsReceived])]));
  status.textContent="Jaribio halijakamilika · "+e.message}
 finally{
  stops.forEach(stop=>stop?.());panels.forEach(p=>p.remove());intervals.forEach(clearInterval);await ctx.close();run.disabled=false;
 }
};
