const webpush=require("web-push");
const {createHash}=require("node:crypto");
const hash=s=>createHash("sha256").update(s).digest("hex");
const ownerKey=u=>hash(JSON.stringify([u.id,u.email,u.version||"1"]));
const keyFile="private-notifications/keys-v1.json";
const {get,put}=require("@vercel/blob");
async function keys(){
 const read=async()=>{const obj=await get(keyFile,{access:"private",useCache:false});return obj?new Response(obj.stream).json():null};
 const current=await read();
 if(current)return current;
 const generated=webpush.generateVAPIDKeys();
 try{await put(keyFile,JSON.stringify(generated),{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/json"});return generated}
 catch(error){const latest=await read();if(latest)return latest;throw error}
}
function valid(sub){
 try{
  const u=new URL(sub.endpoint);
  const allowed=["fcm.googleapis.com","updates.push.services.mozilla.com","push.services.mozilla.com","web.push.apple.com","wns.windows.com","notify.windows.com"];
  return typeof sub.endpoint==="string"&&sub.endpoint.length<2048&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.href===sub.endpoint&&allowed.some(h=>u.hostname===h||u.hostname.endsWith("."+h))&&/^[\w-]{87}$/.test(sub.keys.p256dh)&&/^[\w-]{22}$/.test(sub.keys.auth);
 }catch{return false}
}
async function send(sub,message,k){
 return webpush.sendNotification(sub,JSON.stringify(message),{TTL:message.ttl||600,urgency:"high",timeout:5000,vapidDetails:{subject:"mailto:affes.zied@aiesec.net",...k}});
}
async function control(store,user,p,check,persist){
 const devices=store.db.devices??=[];
 const uid=ownerKey(user);
 const sub=p.subscription;
 if(p.mode==="key")return {key:(await keys()).publicKey,enabled:devices.some(d=>d.uid===uid&&d.sub.endpoint===p.endpoint)};
 check(valid(sub),"Invalid push subscription. Check this browser’s notification permissions.",400);
 const existing=devices.find(d=>d.sub.endpoint===sub.endpoint);
 if(p.mode==="off"){
   if(existing?.uid===uid){devices.splice(devices.indexOf(existing),1);await persist(store)}
   return {enabled:false};
 }
 check(["on","test"].includes(p.mode));
 const clean={endpoint:sub.endpoint,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}};
 if(p.mode==="test"){
  check(existing?.uid===uid);
  try{await send(existing.sub,{title:"BcX Connect",body:"Your reminders are ready on this device.",tag:"test",ttl:120},await keys())}
  catch{check(false,"This phone did not accept the test. Turn alerts off and reconnect.",400)}
  return {enabled:true};
 }
 if(existing)devices.splice(devices.indexOf(existing),1);
 check(devices.filter(d=>d.uid===uid).length<10,"Ten devices already connected.",400);
 devices.push({uid,sub:clean});
 await persist(store);
 return {enabled:true};
}
function dueFor(store,snapshot,assignment,now){
 const jobs=[];
 const partners=new Map(snapshot.partners.map(r=>[r.ID,r]));
 const add=(user,id,type,start,lead)=>{
  if(!user||user.disabled||!Number.isFinite(start)||start-lead>now||now>=start+(lead?0:3600000))return;
  const time=new Date(start+3600000).toISOString().slice(11,16);
  jobs.push({uid:ownerKey(user),title:type+" · "+time,body:"Open BcX Connect for details. Times are in Tunis time.",tag:hash(JSON.stringify([id,type,start])),ttl:Math.max(60,Math.min(3600,Math.ceil((start+(lead?0:3600000)-now)/1000))),partner:id});
 };
 for(const r of snapshot.partners){
  const day=r["Next follow-up"];
  if(!r.ID||!r.Owner||!day||r.Status==="DO NOT CONTACT"||["CONTRACT_SIGNED","LOST"].includes(r["Funnel Stage"])||!/^\d{4}-\d\d-\d\d$/.test(day))continue;
  const vp=store.users.find(u=>u.role==="VP"&&!u.disabled&&u.name===r.Owner&&(!u.department||u.department===r.Department));
  if(!vp)continue;
  const person=assignment(store,r);
  let time="";
  try{time=JSON.parse(String(r.Notes||"").split("\n[BCX4] ")[1]||"{}").time||""}catch{}
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))time="";
  add(person&&!person.disabled?person:vp,r.ID,time?"Callback":"Follow-up",Date.parse(day+"T"+(time||"09:00")+":00+01:00"),time?600000:0);
 }
 for(const event of snapshot.activities){
  const actor=store.db.actors[event["Event ID"]],r=partners.get(event["Partner ID"]);
  if(!r||!actor?.meeting||actor.partner!==r.ID||r.Status==="DO NOT CONTACT"||r["Funnel Stage"]==="LOST"||event.Delivery!=="Recorded"||event.Outcome!=="Meeting booked")continue;
  const who=store.users.find(u=>u.id===actor.id&&u.email===actor.invitee&&!u.disabled);
  if(who&&actor.owner===r.Owner&&(!who.vp||store.users.some(v=>v.id===who.vp&&v.name===r.Owner&&!v.disabled)))add(who,r.ID,"Meeting",actor.meeting.start,3600000);
 }
 return jobs;
}
async function dispatch(store,snapshot,assignment,persist,now=Date.now()){
 const jobs=dueFor(store,snapshot,assignment,now);
 const devices=store.db.devices||[];
 const pending=devices.flatMap(d=>jobs.filter(j=>j.uid===d.uid&&!d.sent?.[j.tag]).map(job=>({d,job}))).slice(0,40);
 if(!pending.length)return 0;
 const k=await keys();
 let changes=false,count=0;
 await Promise.all(pending.map(async({d,job})=>{
   const {uid,...payload}=job;
   try{
     await send(d.sub,payload,k);
     d.sent=Object.fromEntries(Object.entries(d.sent||{}).filter(([,t])=>now-t<86400000));
     d.sent[job.tag]=now;changes=true;count++;
   }catch(e){
     if([404,410].includes(e.statusCode)){store.db.devices=store.db.devices.filter(x=>x!==d);changes=true}
     else console.warn("Reminder unavailable",e.statusCode||0);
   }
 }));
 if(changes)await persist(store);
 return count;
}
module.exports={control,dispatch,dueFor,valid,ownerKey};
