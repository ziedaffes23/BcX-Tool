const reminders=require("../scripts/reminders.cjs");
const {createHmac, scrypt, timingSafeEqual} = require("node:crypto");
const derive = require("node:util").promisify(scrypt);
const ttl = 12 * 60 * 60;
const cookieName = "__Host-bcx";
function signature(config, value) {
  return createHmac("sha256",config.secret).update(value).digest("hex");
}
function cookie(res, value, seconds) {
  res.setHeader("Set-Cookie", cookieName+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+seconds);
}
const {get,put,head,del,BlobPreconditionFailedError}=require("@vercel/blob");
const {randomUUID,randomBytes}=require("node:crypto");
const file="team/directory-v1.json";
const staff={
 "affes.zied":["Zied Affes","Admin"],
 "abderrahmen.louhichi":["Abderrahmen Louhichi","LCP"],
 "adem.bahri":["Adem Bahri","VP"],
 "abderrahmenbouderbala":["Abderrahmen Bouderbala","VP"],
 "fatmaguermazi":["Fatma Guermazi","VP"]
};
function check(ok,message="Access denied.",status=403){
 if(!ok)throw Object.assign(new Error(message),{clientStatus:status});
}
async function directory(config){
 const result=await get(file,{access:"private",useCache:false});
 const db=result?await new Response(result.stream).json():{members:[],blocked:[],tasks:[],versions:{}};
 const original=JSON.stringify(db);
 db.assignments??=[];db.actors??={};db.vpAuth??={};db.viewers??=[];
 const seats=config.users.map((u,i)=>{
   const [name,role]=staff[u.email.split("@")[0]];
   const id="u"+i;
   return {...u,id,name,role,disabled:db.blocked.includes(id),version:db.versions[id]||"1"};
 });
 for(const u of db.leadership||[]){
   if(u.department)continue;
   if(u.role==="LCP"){u.department="LCP";continue}
   const department={"Adem Bahri":"iGT","Fatma Guermazi":"iGV","Abderrahmen Bouderbala":"BD&EwA"}[u.name];
   check(department,"Officer role unavailable.",503);
   Object.assign(u,{department,activity:true,performance:true,teamAccess:true});
 }
 const users=seats.filter(x=>x.role==="Admin"||!db.leadership).concat((db.leadership||[]).map(x=>({...x,key:seats.find(v=>v.role==="Admin")?.key})),db.members,db.viewers);
 return {users,db,original,etag:result?.blob.etag};
}
async function persist({db,etag,original}){
 const serialized=JSON.stringify(db);
 const write=tag=>put(file,serialized,{access:"private",addRandomSuffix:false,contentType:"application/json",...(tag?{ifMatch:tag,allowOverwrite:true}:{allowOverwrite:false})});
 const conflict=e=>e instanceof (BlobPreconditionFailedError||class {})||/Precondition|AlreadyExists/i.test(e.constructor.name);
 try{
   // Compressed GETs can expose a weak ETag. Use the storage version for conditional writes.
   if(typeof etag==="string"&&etag.startsWith("W/"))etag=etag.slice(2);
   try{await write(etag);}
   catch(err){
     if(!etag||!conflict(err))throw err;
     const metadata=await head(file);
     const latest=await get(file,{access:"private",useCache:false});
     if(!latest||!metadata.etag||original!==JSON.stringify(await new Response(latest.stream).json()))throw err;
     await write(metadata.etag);
   }
 }catch(error){
   console.error("Team write",error.constructor.name);
   if(conflict(error))check(false,"Another update arrived. Refresh and try again.",409);
   check(false,"Team storage could not confirm this change. Refresh before retrying.",503);
 }
}
function junior(u){
 return ["Member","Team leader"].includes(u?.role);
}
function visible(user,p){
 if(user.role==="Admin")return true;
 if(!junior(p))return false;
 return user.id===p.id||user.role==="VP"&&p.vp===user.id||
   user.role==="Team leader"&&p.vp===user.vp&&p.leader===user.id;
}
function teamView({users,db},user){
 const people=users.filter(p=>user.teamAccess===false?false:user.role==="LCP"?p.role==="VP"||junior(p):visible(user,p)).map(({id,name,email,role,vp,leader,disabled,departments,activity,details,department,performance,teamAccess})=>({id,name,...(department?{department,performance,teamAccess,activity}:{}),...(role==="Viewer"?{departments,activity,details}:{}),...(user.role==="LCP"?{}:{email}),role,vp,leader,disabled}));
 const tasks=db.tasks.filter(t=>people.some(p=>p.id===t.person));
 const manager=users.find(p=>p.id===user.vp);
 const leader=users.find(p=>p.id===user.leader);
 return {people,tasks,manager:manager?.name,leader:leader?.name,self:user.id};
}
function position(store,p,person){
 const role=p.role||person?.role||"Member";
 check(junior({role}),"Choose Member or Team leader.",400);
 const leader=role==="Member"?p.leader||"":"";
 const vp=store.users.find(x=>x.id===p.vp&&x.role==="VP"&&!x.disabled);
 check(vp,"Choose an active VP.",400);
 if(leader)check(store.db.members.some(m=>!m.disabled&&m.role==="Team leader"&&m.id===leader&&m.vp===vp.id&&m!==person),"Choose a team leader under this VP.",400);
 if(person&&person.role==="Team leader"&&(person.vp!==vp.id||role!==person.role)){
   check(!store.db.members.some(m=>m.leader===person.id),"Move this leader’s members first.",409);
 }
 if(person&&person.vp!==vp.id)store.db.assignments=store.db.assignments.filter(x=>x.person!==person.id);
 return {vp:vp.id,role,leader};
}
function welcomeRequest(store,person){
 const supervisor=store.users.find(u=>u.id===person.vp&&u.role==="VP");
 return {action:"welcome",email:person.email,name:person.name,role:person.role,department:person.department||supervisor?.department||""};
}
async function workbook(endpoint,vp,request){
 const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...request,...(vp.role==="VP"&&vp.department?{officer:vp.name}:{}),key:vp.key}),signal:AbortSignal.timeout(50000)});
 const body=await result.json();
 if(body.error)check(false,/spreadsheet|workbook|sheet|google|tab missing/i.test(body.error)?"Data service unavailable. Please refresh.":body.error,400);
 return body.data;
}
function assignment(store,r){
 const a=store.db.assignments.find(x=>x.partner===r.ID);
 if(!a)return;
 const person=store.db.members.find(m=>m.id===a.person&&m.vp===a.vp);
 if(person&&store.users.some(v=>v.id===a.vp&&v.name===r.Owner&&!v.disabled))return person;
}
function scopeData(store,user,snapshot){
 const team=teamView(store,user);
 const managers=store.users.filter(u=>u.role==="VP"&&u.department);
 const limited=user.role==="VP"&&user.department;
 const units=managers.filter(u=>junior(user)?u.id===user.vp:!limited||u.id===user.id).map(u=>({name:u.name,department:u.department}));
 const targets=(snapshot.targets||[]).filter(t=>!limited||user.performance&&t.Department===user.department).map(t=>({...t,"Department owner":units.find(u=>u.department===t.Department)?.name||(store.db.leadership?"":t["Department owner"])}));
 const partners=snapshot.partners.flatMap(r=>{
   if(limited&&r.Department!==user.department)return [];
   if(junior(user)&&store.users.find(x=>x.id===user.vp)?.department&&store.users.find(x=>x.id===user.vp).department!==r.Department)return [];
   const assigned=user.teamAccess===false?null:assignment(store,r);
   if(junior(user)&&(!assigned||!visible(user,assigned)))return [];
   return [{...r,delegate:assigned?.id||"",delegateName:assigned?.name||""}];
 });
 const ids=new Set(partners.map(x=>x.ID));
 const activities=snapshot.activities.flatMap(e=>{
   if(limited&&(!ids.has(e["Partner ID"])||!user.activity))return [];
   const actor=store.db.actors[e["Event ID"]];
   const tracked=actor?.partner===e["Partner ID"]&&actor?.owner===e["Responsible VP"]&&actor?.name;
   const mine=tracked&&team.people.some(p=>p.id===actor.id&&p.vp===actor.vp);
   if(junior(user)&&!ids.has(e["Partner ID"])&&!mine)return [];
   return [{...e,...(tracked&&actor.meeting?{meeting:{...actor.meeting,invite:actor.invite}}:{}),Actor:tracked?actor.name:e.Actor||e["Responsible VP"],proposal4:!!actor?.proposal4,actorId:tracked?actor.id:"",actorRole:tracked?actor.role:"VP"}];
 });
 const library=(store.db.library||[]).filter(d=>d.vp===(junior(user)?user.vp:user.id)||user.role==="Admin");
 const history4=(store.db.history4||[]).filter(x=>["Admin","LCP"].includes(user.role)||ids.has(x.partner)&&user.role==="VP"&&user.activity!==false);
 return {term6:store.db.term6||"27.28",rules6:store.db.rules6,...(user.role==="Admin"?{archives6:store.db.archives6||[]}:{}),library,history4,partners,activities,targets:junior(user)?[]:targets,units,department:user.department,permissions:limited?{performance:user.performance,team:user.teamAccess,activity:user.activity}:undefined,senderEmail:user.email,mailClientId:store.db.googleClientId,member:user.name,role:user.role,team,
   ...(user.role==="Admin"?{sheet:"https://docs.google.com/spreadsheets/d/1z1mDq9hf3hDdhuCxKNcwryuEYOFcAc2SnnJNbIslRlw/edit#gid=0"}:{})};
}
function milestone(p){
 if(p.type==="Email")return p.proposal==="yes"?"PROPOSAL":"";
 if(p.outcome==="Negotiation started")return "NEGOTIATION";
 if(p.outcome==="Proposal sent")return "PROPOSAL";
 if(p.outcome==="Meeting booked")return "FIRST_MEETING";
 if(p.type.endsWith("Meeting")&&p.outcome==="Completed")return "MET";
 if(p.outcome==="Interested"||p.outcome==="Proposal requested")return "INTERESTED";
 if(["Connected","Declined","Call back"].includes(p.outcome))return "CONNECTED";
 return "";
}
function viewerData(store,user,snapshot){
 const rows=snapshot.partners.filter(r=>r.ID&&user.departments.includes(r.Department));
 const summary=user.departments.map(unit=>{
   const partners=rows.filter(r=>r.Department===unit);
   const signed=partners.filter(r=>r["Funnel Stage"]==="CONTRACT_SIGNED").length;
   const contacted=partners.filter(r=>r["Funnel Stage"]&&r["Funnel Stage"]!=="LEAD").length;
   const goal=Number(snapshot.targets.find(t=>t.Department===unit)?.["Signed target"])||0;
   return {unit,count:partners.length,contacted,signed,goal};
 });
 const names=new Map(rows.map(r=>[r.ID,r.Name]));
 const partners=user.details?rows.map(r=>Object.fromEntries(["Name","Department","Owner","Funnel Stage","Next follow-up","City","Phone","Email","Priority"].map(k=>[k,r[k]]))):[];
 const activities=user.activity?snapshot.activities.filter(e=>names.has(e["Partner ID"])).map(e=>{
   const actor=store.db.actors[e["Event ID"]];
   return {at:e["Recorded at"],actor:actor?.partner===e["Partner ID"]?actor.name:e["Responsible VP"],type:e.Type,outcome:e.Outcome,partner:user.details?names.get(e["Partner ID"]):undefined,unit:rows.find(r=>r.ID===e["Partner ID"]).Department};
 }):[];
 return {role:"Viewer",member:user.name,summary,details:user.details,activity:user.activity,partners,activities,targets:[],team:{people:[],tasks:[]}};
}
function accessChange(store,user,p){
 const {db,users}=store;
 check(user.role==="Admin");
 const person=users.find(u=>u.id===p.person);
 if(p.action==="access"){
   check(person&&person.role!=="Admin"&&typeof p.disabled==="boolean");
   check(!!person.disabled!==p.disabled,"Access already changed. Refresh the list.",409);
   person.disabled=p.disabled;
   person.version=randomUUID();
   if(person.slot){
     Object.assign(db.leadership.find(x=>x.id===person.id),{disabled:p.disabled,version:person.version});
   }else if(!junior(person)&&person.role!=="Viewer"){
     db.blocked=db.blocked.filter(id=>id!==person.id);
     if(p.disabled)db.blocked.push(person.id);
     db.versions[person.id]=person.version;
   }
   return;
 }
 check(!p.person||person?.role==="Viewer");
 const email=clean(p.email,180).toLowerCase();
 check(db.googleClientId&&/^[^\s@]+@aiesec\.net$/.test(email)&&!users.some(x=>x!==person&&x.email===email),"Enter a unique @aiesec.net email.",400);
 const departments=["iGT","iGV","BD&EwA"].filter(d=>Array.isArray(p.departments)&&p.departments.includes(d));
 check(departments.length,"Select at least one department.",400);
 const viewer={name:clean(p.name,75),email,role:"Viewer",departments,details:p.details===true,activity:p.activity===true,version:randomUUID()};
 if(person)Object.assign(person,viewer);
 else db.viewers.push({...viewer,id:randomUUID()});
}

const dashboardFile="team/dashboard-v1.json";
async function dashboardCopy(){
 try{
   const result=await get(dashboardFile,{access:"private",useCache:false,abortSignal:AbortSignal.timeout(1000)});
   if(!result)return;
   const copy=await new Response(result.stream).json();
   if(copy.at>Date.now()-300000&&Array.isArray(copy.rows?.partners))return copy.rows;
 }catch{}
}
async function dashboardRows(endpoint,reader,p){
 if(p.copy)return p.copy;
 const at=Date.now();
 const rows=await workbook(endpoint,reader,{action:"read"});
 if(p.prime){
   try{
     await put(dashboardFile,JSON.stringify({at,rows}),{access:"private",addRandomSuffix:false,allowOverwrite:true,contentType:"application/json",abortSignal:AbortSignal.timeout(2000)});
   }catch{console.warn("Dashboard copy skipped")}
 }
 return rows;
}
const pdfMax=25000000,partSize=3000000;
function pdfSlot(user,index){
 return "private-pdf/"+user.id+"/"+index+".bin";
}
async function pdfPart(user,p){
 check(["Member","Team leader","VP"].includes(user.role));
 check(Number.isInteger(p.index)&&p.index>=0&&p.index<9&&typeof p.upload==="string"&&/^[a-f0-9-]{36}$/.test(p.upload),"Invalid upload.",400);
 check(typeof p.data==="string"&&p.data.length<=4000000,"Invalid PDF part.",400);
 const bytes=Buffer.from(p.data,"base64");
 check(bytes.length>0&&bytes.length<=Math.min(partSize,pdfMax-p.index*partSize)&&bytes.toString("base64")===p.data&&(p.index!==0||bytes.subarray(0,5).toString()==="%PDF-"),"Invalid PDF part.",400);
 await put(pdfSlot(user,p.index),Buffer.concat([Buffer.from(p.upload),bytes]),{access:"private",addRandomSuffix:false,allowOverwrite:true,contentType:"application/octet-stream"});
}
async function collectPdf(user,pdf){
 check(typeof pdf.upload==="string"&&/^[a-f0-9-]{36}$/.test(pdf.upload)&&Number.isInteger(pdf.size)&&pdf.size>2097152&&pdf.size<=pdfMax,"Choose a PDF up to 25 MB.",400);
 const chunks=await Promise.all(Array.from({length:Math.ceil(pdf.size/partSize)},async(_,index)=>{
   const path=pdfSlot(user,index);
   const result=await get(path,{access:"private",useCache:false});
   check(result,"Upload incomplete. Select the PDF again.",400);
   const data=Buffer.from(await new Response(result.stream).arrayBuffer());
   check(data.subarray(0,36).toString()===pdf.upload&&data.length===36+Math.min(partSize,pdf.size-index*partSize),"Upload changed. Try again.",409);
   const tag=result.blob?.etag?.replace(/^W\//,"");
   if(tag)await del(path,{ifMatch:tag}).catch(()=>console.warn("Temporary part cleanup delayed"));
   return data.subarray(36);
 }));
 const bytes=Buffer.concat(chunks);
 check(bytes.subarray(0,5).toString()==="%PDF-"&&bytes.subarray(-1024).includes("%%EOF")&&require("node:crypto").createHash("sha256").update(bytes).digest("hex")===pdf.digest,"PDF did not upload correctly.",400);
 return bytes.toString("base64");
}


function mimeMail(req){
 const boundary="bcx_"+req.id, pdf=req.attachment;
 const wrap=data=>data.replace(/.{76}(?=.)/g,"$&\r\n");
 const base=s=>Buffer.from(s).toString("base64");
 const subject=Array.from(req.subject).reduce((a,c)=>{
   if(Buffer.byteLength(a.at(-1)+c)>42)a.push("");
   a[a.length-1]+=c;return a;
 },[""]).map(s=>"=?UTF-8?B?"+base(s)+"?=").join("\r\n ");
 const lines=["From: "+req.sender,"Reply-To: "+req.sender,"To: "+req.to,"Subject: "+subject,"MIME-Version: 1.0"];
 if(pdf)lines.push('Content-Type: multipart/mixed; boundary="'+boundary+'"',"","--"+boundary);
 lines.push("Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",wrap(base(req.output)));
 if(pdf){
   const name=pdf.name.replace(/[^a-zA-Z0-9._ -]/g,"_");
   lines.push("--"+boundary,"Content-Type: application/pdf",'Content-Disposition: attachment; filename="'+name+'"',"Content-Transfer-Encoding: base64","",wrap(pdf.data),"--"+boundary+"--");
 }
 return lines.join("\r\n")+"\r\n";
}
async function personalMail(user,token,request,record){
 const sender=String(user.email||"").toLowerCase();
 const reconnect="Reopen Email and connect Gmail with "+sender+".";
 check(/^[-a-z0-9._+]+@aiesec\.net$/.test(sender)&&typeof token==="string"&&/^[\w.~+/-]+=*$/.test(token),reconnect,400);
 check(/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(request.to)&&request.subject.trim()&&request.subject.length<=500&&!/[\r\n]/.test(request.subject),"Check recipient and subject.",400);
 const headers={Authorization:"Bearer "+token};
 const identity=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers,redirect:"error",signal:AbortSignal.timeout(10000)});
 const info=identity.ok?await identity.json():{};
 check(info.email_verified===true&&info.hd==="aiesec.net"&&info.email?.toLowerCase()===sender,reconnect,400);
 const body=mimeMail({...request,sender});
 const log={...request,sender,attachment:request.attachment?{name:request.attachment.name}:undefined};
 const reservation=await record({...log,phase:"reserve"});
 if(reservation?.saved)return reservation;
 check(reservation?.ready===true,"Could not confirm recipient. No email sent.",409);
 let response;
 try{
   response=await fetch("https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media",{
     method:"POST",headers:{...headers,"Content-Type":"message/rfc822"},body,redirect:"error",signal:AbortSignal.timeout(45000)});
 }catch{}
 if(response?.status>=400&&response.status<500&&response.status!==408){
   await record({...log,phase:"failed"});
   check(false,"Gmail rejected the message. "+reconnect,400);
 }
 check(response?.ok,"Delivery uncertain. Check Gmail Sent before retrying.",409);
 try{return await record({...log,phase:"complete"});}
 catch{check(false,"Gmail sent your email. The activity log needs review. Do not resend.",409);}
}
async function operate(store,user,p,endpoint,config){
 if(user.role==="Viewer"){
   check(p.action==="read");
   const reader=store.users.find(u=>u.role==="LCP")||store.users.find(u=>u.role==="Admin");
   check(reader,"Reporting is unavailable.",503);
   return viewerData(store,user,await dashboardRows(endpoint,reader,p));
 }
 const juniorUser=junior(user);
 const owner=juniorUser?store.users.find(v=>v.id===user.vp&&v.role==="VP"&&!v.disabled):user;
 check(owner,"Your VP’s access is paused. Contact Zied.",403);
 const snapshot=async()=>workbook(endpoint,owner,{action:"read"});
 const loadPartner=async id=>{
   check(typeof id==="string"&&id.length>0,"Select a partner.",400);
   const record=(await snapshot()).partners.find(r=>r.ID===id);
   if(user.role==="VP"&&user.department)check(record?.Department===user.department);
   check(record,"Partner not found. Refresh and try again.",404);
   return record;
 };
 if(p.action==="read"){
   const empty=juniorUser&&!store.db.assignments.some(a=>a.vp===user.vp&&store.db.members.some(m=>m.id===a.person&&visible(user,m)))&&!Object.values(store.db.actors).some(a=>a.id===user.id||user.role==="Team leader"&&a.vp===user.vp);
   return scopeData(store,user,empty?{partners:[],activities:[]}:await dashboardRows(endpoint,owner,p));
 }
 function audit4(partner,text){
   (store.db.history4??=[]).push({partner,text,by:user.name,at:new Date().toISOString()});
 }
 if(p.action==="stop4"){
   const r=await loadPartner(p.partnerId);
   check(owner.role==="VP"&&r.Owner===owner.name&&(!juniorUser||assignment(store,r)?.id===user.id));
   const result=await workbook(endpoint,owner,{action:"save",kind:"partners",original:r,next:{...r,Status:"DO NOT CONTACT"}});
   audit4(r.ID,"Do not contact");await persist(store);return result;
 }
 if(p.action==="delegate"){
   check(user.teamAccess!==false);
   check(["Admin","VP","Team leader"].includes(user.role));
   const r=await loadPartner(p.partnerId);
   const vp=store.users.find(x=>x.role==="VP"&&!x.disabled&&x.name===r.Owner);
   check(vp,"Assign an active VP first.",409);
   const current=assignment(store,r);
   check(user.role==="Admin"||vp.id===owner.id&&(!juniorUser||current&&visible(user,current)));
   check((current?.id||"")===p.previous,"Assignment changed. Refresh before assigning.",409);
   const next=store.db.members.find(m=>m.id===p.person);
   if(p.person)check(next&&!next.disabled&&next.vp===vp.id&&visible(user,next));
   else check(!juniorUser,"Return the partner to your own name or ask your VP.");
   store.db.assignments=store.db.assignments.filter(a=>a.partner!==r.ID);
   if(next)store.db.assignments.push({partner:r.ID,person:next.id,vp:vp.id,by:user.name,at:new Date().toISOString()});
   audit4(r.ID,"Assignment · "+(current?.name||r.Owner)+" → "+(next?.name||r.Owner));
   await persist(store);
   return {saved:true,delegate:next?.id||"",delegateName:next?.name||""};
 }
 if(p.action==="save"){
   check(!juniorUser&&["partners","targets"].includes(p.kind));
   if(p.kind==="targets")check(["Admin","LCP"].includes(user.role));
   const cleanRecord=x=>{
     if(!x)return x;
     const {delegate,delegateName,...rest}=x;
     return rest;
   };
   const next=cleanRecord(p.next),original=cleanRecord(p.original);
   if(p.kind==="partners"&&store.db.leadership&&next.Owner&&(!original||original.Owner!==next.Owner||original.Department!==next.Department)){
     check(store.users.some(v=>v.name===next.Owner&&v.role==="VP"&&!v.disabled&&v.department===next.Department),"Choose the VP for this department.",403);
   }
   if(p.kind==="partners"&&user.role==="VP"&&original){
     const current=await loadPartner(next.ID);
     check(!current.Owner||current.Owner===user.name,"Only the responsible VP or administration can edit this partner.");
   }
   if(user.role==="VP"&&user.department)check(next.Department===user.department&&next.Owner===user.name,"Choose your own department and name.");
   const approvedOwner=store.users.find(u=>u.role==="VP"&&!u.disabled&&u.name===next.Owner)?.name;
   if(store.db.leadership&&p.kind==="partners"&&next.Owner&&next.Owner!==original?.Owner)check(approvedOwner,"Select an active VP.",400);
   const saved=await workbook(endpoint,user,{action:"save",kind:p.kind,original,next,approvedOwner});
   if(p.kind==="partners"&&saved.saved){
     audit4(next.ID,(original?"Changed "+Object.keys(next).filter(k=>next[k]!==original[k]).join(", "):"Created target")+(original?.Owner!==next.Owner?" · "+(original?.Owner||"Unassigned")+" → "+(next.Owner||"Unassigned"):"")+(next["Funnel Stage"]!==original?.["Funnel Stage"]?" → "+next["Funnel Stage"]:""));
     if(original?.Owner!==next.Owner)
     store.db.assignments=store.db.assignments.filter(a=>a.partner!==next.ID);
     await persist(store);
   }
   return saved;
 }
 check(p.action==="contact"&&owner.role==="VP");
 if(juniorUser)check(store.db.assignments.some(x=>x.person===user.id&&x.partner===p.partnerId&&x.vp===owner.id),"This partner is not assigned to you.");
 check(typeof p.id==="string"&&/^[\w-]{12,100}$/.test(p.id),"Invalid activity reference.",400);
 check(typeof p.partnerId==="string"&&p.partnerId.length>0);
 // Apps Script verifies the current owner and recipient inside its write lock.
 if(owner.department){
   const active=(await snapshot()).partners.find(x=>x.ID===p.partnerId);
   check(active&&active.Owner===owner.name&&active.Department===owner.department,"Only your department’s assigned partners can be contacted.");
 }
 const r={ID:p.partnerId,Owner:owner.name};
 check(r.Owner===owner.name&&(!juniorUser||assignment(store,r)?.id===user.id),"Only the responsible VP or assigned person can record outreach.");
 check(["Email","Cold call","Virtual Meeting","Physical Meeting","Follow-up","Meeting"].includes(p.type));
 check(typeof p.output==="string"&&p.output.trim()&&p.output.length<30000,"Enter the message or call notes.",400);
 let attachment;
 if(p.attachment!==undefined){
   let pdf=p.attachment;
   if(pdf?.library){
     const doc=store.db.library?.find(x=>x.id===pdf.library&&x.vp===owner.id);
     check(doc,"Proposal unavailable.",400);
     const blob=await get("proposals/"+doc.id+".pdf",{access:"private",useCache:false});
     check(blob,"File unavailable.",400);
     pdf={name:doc.name,data:Buffer.from(await new Response(blob.stream).arrayBuffer()).toString("base64")};
   }
   if(pdf?.upload&&p.type==="Email")pdf.data=await collectPdf(user,pdf);
   check(p.type==="Email"&&pdf&&typeof pdf.name==="string"&&/^.{1,116}[.]pdf$/i.test(pdf.name)&&!/[\\/\x00-\x1f\x7f]/.test(pdf.name)&&typeof pdf.data==="string"&&pdf.data.length<=33333336,"Choose one PDF up to 25 MB.",400);
   const bytes=Buffer.from(pdf.data,"base64");
   check(bytes.length<=25000000&&bytes.toString("base64")===pdf.data&&bytes.subarray(0,5).toString()==="%PDF-"&&bytes.subarray(-1024).includes("%%EOF"),"Invalid or incomplete PDF.",400);
   attachment={name:pdf.name,data:pdf.data};
 }
 const id="bcx-"+signature(config,JSON.stringify([user.id,p.id,r.ID,p.type]));
  let meeting;
  if(p.type!=="Email"&&p.outcome==="Meeting booked"){
    try{meeting=CalendarKit.schedule(p.when,p.duration,p.place);}
    catch(err){check(false,err.message,400);}
    p.output="Scheduled "+p.when.replace("T"," ")+" (Tunis) · "+p.duration+" min"+(meeting.place?" · "+meeting.place:"")+"\n"+p.output;
  }
  check(!store.db.actors[id]||JSON.stringify(store.db.actors[id].meeting)===JSON.stringify(meeting),"Meeting changed. Reopen the partner before retrying.",409);
  if(!store.db.actors[id]){
   store.db.actors[id]={proposal4:p.proposal==="yes",meeting,...(meeting?{invite:"pending",invitee:user.email}:{}),id:user.id,name:user.name,role:user.role,owner:r.Owner,vp:owner.id,partner:r.ID};
   await persist(store);
 }
 const request={action:"contact",time:String(p.time||""),attachment,...(owner.department?{department:owner.department}:{}),partnerId:r.ID,owner:r.Owner,id,type:p.type};
 for(const key of ["outcome","subject","output","to","proof","nextDate"])request[key]=String(p[key]||"");
 if(juniorUser){
   if(p.type==="Email")request.output+="\n\nContact AIESEC · "+user.name+" | "+user.email;
   else request.output=user.name+" · "+request.output;
 }
 const result=p.type==="Email"?await personalMail(user,p.gmailToken,request,msg=>workbook(endpoint,owner,msg)):await workbook(endpoint,owner,request);
 const progress={};
 const target=milestone(p);
 if(target&&result.saved){
   // Only advance a confirmed touch. A failed stage write must never retry an email.
   try{
     const current=await loadPartner(r.ID);
     const order=["LEAD","CONTACTED","CONNECTED","INTERESTED","FIRST_MEETING","MET","PROPOSAL","NEGOTIATION"];
     const from=current["Funnel Stage"]||"LEAD";
     progress.stage=from;
     if(current.Owner===owner.name&&order.includes(from)&&order.indexOf(target)>order.indexOf(from)){
       const next={...current,"Funnel Stage":target};
       const saved=await workbook(endpoint,owner,{action:"save",kind:"partners",original:current,next});
       check(saved.saved,"Stage not confirmed.",409);
       progress.stage=target;
     }
   }catch{progress.stageWarning=true;}
 }
 return {...result,...progress,...(meeting?{meeting:{...meeting,invite:store.db.actors[id].invite},description:p.output}:{}),eventId:id,actorId:user.id,actor:user.name};
}

function clean(value,max){
 check(typeof value==="string"&&value.trim()&&value.length<=max,"Complete all fields and check their length.",400);
 return value.trim();
}
async function updateTeam(store,user,p){
 const {db,users}=store;
 const person=users.find(x=>x.id===p.person);
 const admin=user.role==="Admin";
 if(p.action==="resetVP"){
   check(admin&&person?.role==="VP");
   check(typeof p.password==="string"&&p.password.trim().length>=12&&p.password.length<=128,"Use 12 to 128 characters.",400);
   const salt=randomBytes(24).toString("hex");
   db.vpAuth[person.id]={salt,passwordHash:(await derive(p.password,salt,64)).toString("hex")};
   db.versions[person.id]=randomUUID();
 }else if(p.action==="editMember"){
   check(admin&&junior(person));
   const email=clean(p.email,180).toLowerCase();
   check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!users.some(x=>x!==person&&x.email===email),"Enter a unique email address.",400);
   check(users.some(x=>x.id===p.vp&&!x.disabled&&x.role==="VP"));
   if(email!==person.email&&(!person.passwordHash||db.googleClientId)&&!p.password){
     check(db.googleClientId&&email.endsWith("@aiesec.net"),"Google-only accounts need an AIESEC email.",400);
     delete person.passwordHash;delete person.salt;person.version=randomUUID();
   }else if(email!==person.email||p.password){
     check(typeof p.password==="string"&&p.password.trim().length>=12&&p.password.length<=128,"Set a new password of 12 to 128 characters when changing the email.",400);
     person.salt=randomBytes(24).toString("hex");
     person.passwordHash=(await derive(p.password,person.salt,64)).toString("hex");
     person.version=randomUUID();
   }
   Object.assign(person,{email,name:clean(p.name,75),...position(store,p,person)});
 }else if(p.action==="setLeader"){
   check(person?.role==="Member"&&!person.disabled&&(admin||user.role==="VP"&&user.teamAccess===true&&person.vp===user.id));
   check(typeof p.leader==="string","Select a team leader.",400);
   const updated=position(store,{role:"Member",leader:p.leader,vp:person.vp},person);
   person.leader=updated.leader;
 }else if(p.action==="createMember"){
   check(admin||user.role==="VP"&&user.teamAccess===true&&user.id===p.vp&&db.googleClientId&&!p.password);
   const name=clean(p.name,75),email=clean(p.email,180).toLowerCase();
   check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!users.some(x=>x.email===email),"Enter a new email address. Restore existing staff from Users.",400);
   check(users.some(x=>x.role==="VP"&&!x.disabled&&x.id===p.vp),"Select an active VP.",400);
   const member={id:randomUUID(),name,email,...position(store,p)};
   if(p.password){
     check(typeof p.password==="string"&&p.password.trim().length>=12&&p.password.length<=128,"Use a password of 12 to 128 characters.",400);
     member.salt=randomBytes(24).toString("hex");
     member.passwordHash=(await derive(p.password,member.salt,64)).toString("hex");
   }else{
     check(db.googleClientId&&email.endsWith("@aiesec.net"),"For Google-only access, enable Google sign-in and use an @aiesec.net email.",400);
   }
   db.members.push(member);
 }else if(["removeUser","restoreUser","transfer"].includes(p.action)){
   check(admin&&person&&person.role!=="Admin"&&person.role!=="Viewer");
   if(p.action==="transfer"){
     check(junior(person)&&users.some(x=>x.id===p.vp&&!x.disabled&&x.role==="VP"));
     Object.assign(person,position(store,p,person));
   }else if(junior(person)){
     check(p.action==="removeUser");
     check(!db.members.some(x=>x.leader===person.id),"Move this leader’s members before deleting their account.",409);
     db.assignments=db.assignments.filter(x=>x.person!==person.id);
     db.members=db.members.filter(x=>x.id!==person.id);
     db.tasks=db.tasks.filter(x=>x.person!==person.id);
   }else{
     check(!db.members.some(x=>x.vp===person.id),"Transfer this VP’s members first.",409);
     db.versions[person.id]=randomUUID();
     db.blocked=db.blocked.filter(id=>id!==person.id);
     if(p.action==="removeUser")db.blocked.push(person.id);
   }
 }else if(p.action==="assignTask"){
   check((admin||user.role==="VP"||user.role==="Team leader"&&user.id!==person?.id)&&junior(person)&&visible(user,person));
   check(/^\d{4}-\d{2}-\d{2}$/.test(p.due)&&Number.isFinite(Date.parse(p.due)),"Choose a due date.",400);
   db.tasks.unshift({id:randomUUID(),person:person.id,title:clean(p.title,180),due:p.due,by:user.name,status:"To do",updates:[]});
 }else{
   const task=db.tasks.find(t=>t.id===p.task);
   check(task&&junior(person)&&task.person===person.id&&visible(user,person));
   check(["To do","In progress","Done"].includes(p.status),"Choose a status.",400);
   check(task.updates.length===p.revision,"This task changed. Refresh and try again.",409);
   if(p.action==="manageTask"){
     check(admin);
     check(/^\d{4}-\d{2}-\d{2}$/.test(p.due)&&Number.isFinite(Date.parse(p.due)),"Choose a due date.",400);
     task.title=clean(p.title,180);
     task.due=p.due;
   }else check(!admin,"Use task management to record an admin correction.");
   task.status=p.status;
   task.updates.unshift({at:new Date().toISOString(),by:user.name,status:p.status,note:clean(p.note,900)});
 }
 await persist(store);
}


function sessionVersion(user){return (user.role==="Admin"?"":"team2-")+(user.version||"1")}
function currentUser(req, config, users) {
  const session = (req.headers.cookie || "").split(/;\s*/).find(pair=>pair.startsWith(cookieName+"="));
  if(!session)return null;
  const [index,until,mac] = session.slice(cookieName.length+1).split(".");
  if(!/^[a-z0-9-]+$/.test(index)||!/^\d+$/.test(until)||Number(until)<=Date.now()||!/^[a-f0-9]{64}$/.test(mac||""))return null;
  const user=users.find(x=>x.id===index&&!x.disabled);
  if(!user)return null;
  const expected=signature(config,index+"."+until+"."+sessionVersion(user));
  return timingSafeEqual(Buffer.from(mac),Buffer.from(expected)) ? user : null;
}
const CalendarKit=require("../public/calendar.js");
function calendarKey(config,user,store){
 return signature(config,JSON.stringify(["calendar-v1",user.id,user.email,user.version||"1",store.db.revisions?.[user.id]||""]));
}
async function feed(req,res,store,config,endpoint){
 const key=req.query?.calendar;
 const u=store.users.find(person=>!person.disabled&&calendarKey(config,person,store)===key);
 check(u,"Calendar unavailable.",404);
 const data=await operate(store,u,{action:"read"},endpoint,config);
 const events=data.activities.filter(e=>e.actorId===u.id&&e.meeting&&e.meeting.end>Date.now()-30*86400000)
  .map(e=>({...e.meeting,id:e["Event ID"],created:Date.parse(e["Recorded at"]),title:"BcX · "+e.Partner}));
 res.setHeader("Content-Type","text/calendar; charset=utf-8");
 res.setHeader("X-Robots-Tag","noindex");
 return res.status(200).send(CalendarKit.file(events));
}


// Only the organizer's standalone Apps Script holds the preimage of this public fingerprint.
const invitationFingerprint="d6be95a13ebed4e7a6a42e488e8d9ada10467134c5efd04175705e3aff8035b5";
const nonceName="__Host-bcx-google";
const nonceCookie=value=>nonceName+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(value?600:0);
let googleKeys;
async function googleUser(req,credential,audience,users){
 const nonce=req.headers.cookie?.split(/; */).find(v=>v.startsWith(nonceName+"="))?.slice(nonceName.length+1);
 check(audience&&nonce&&/^[a-f0-9]{64}$/.test(nonce)&&typeof credential==="string"&&credential.length<12000,"Refresh the page and try Google sign-in again.",401);
 let claims;
 try{
   const {createRemoteJWKSet,jwtVerify}=await import("jose");
   googleKeys??=createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
   claims=(await jwtVerify(credential,googleKeys,{
     algorithms:["RS256"],issuer:["https://accounts.google.com","accounts.google.com"],audience,
     requiredClaims:["email","sub","exp","iat","nonce"],maxTokenAge:"10m",clockTolerance:5
   })).payload;
 }catch{check(false,"Google sign-in could not be verified. Try again with your AIESEC account.",401);}
 const email=String(claims.email).toLowerCase();
 check(claims.nonce===nonce&&claims.email_verified===true&&(!claims.azp||claims.azp===audience)&&
   claims.hd==="aiesec.net"&&email.endsWith("@aiesec.net"),
   "Use your verified AIESEC Google account.",401);
 const account=users.find(x=>x.email===email&&!x.disabled);
 check(account,"This account does not have active BcX access. Contact Zied.",403);
 const picture=typeof claims.picture==="string"&&claims.picture.length<=1024&&/^https:\/\/lh[0-9]+[.]googleusercontent[.]com\//.test(claims.picture)?claims.picture:"";
 return {...account,picture};
}


async function invitationJobs(store,p,endpoint){
 const sent=p.sent;
 check(Array.isArray(sent)&&sent.length<=20&&sent.every(id=>typeof id==="string"&&/^bcx-[a-f0-9]{64}$/.test(id)),"Invalid receipt",400);
 if(sent.length){
   for(const id of sent){
     const actor=store.db.actors[id];
     if(actor?.invite==="pending")actor.invite="sent";
   }
   await persist(store);
   return {jobs:[]};
 }
 const pending=Object.entries(store.db.actors).filter(([,a])=>a.invite==="pending"&&a.meeting?.start>Date.now());
 if(!pending.length)return {jobs:[]};
 const admin=store.users.find(u=>u.role==="Admin"&&!u.disabled);
 check(admin,"Organizer unavailable");
 const snapshot=await workbook(endpoint,admin,{action:"read"});
 const jobs=[];
 for(const [id,a] of pending){
   const who=store.users.find(u=>u.id===a.id&&!u.disabled&&u.email===a.invitee);
   if(!who||!/^[-a-z0-9._+]+@[a-z0-9.-]+$/i.test(who.email)||who.email===admin.email)continue;
   const event=snapshot.activities.find(e=>e["Event ID"]===id&&e["Partner ID"]===a.partner&&e["Responsible VP"]===a.owner&&e.Delivery==="Recorded"&&e.Outcome==="Meeting booked");
   if(!event)continue;
   jobs.push({id,email:who.email,partner:String(event.Partner).replace(/[\r\n]/g," ").slice(0,150),start:a.meeting.start,end:a.meeting.end,place:a.meeting.place});
   if(jobs.length===20)break;
 }
 return {jobs};
}


module.exports = async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  const fail=(status,error)=>res.status(status).json({error});
  if(req.method==="GET"&&typeof req.query?.calendar==="string"&&/^[a-f0-9]{64}$/.test(req.query.calendar)){
    try{
      const config=JSON.parse(process.env.BCX_TEAM_AUTH);
      return await feed(req,res,await directory(config),config,process.env.BCX_SCRIPT_URL);
    }catch(error){return fail(error.clientStatus||503,"Calendar unavailable.");}
  }
  if(req.method!=="POST")return fail(405,"POST required.");
  if(!req.headers["content-type"]?.startsWith("application/json"))return fail(415,"JSON required.");
  if(req.headers.origin && req.headers.origin!=="https://"+req.headers.host)return fail(403,"Invalid origin.");
  const endpoint=process.env.BCX_SCRIPT_URL;
  if(!endpoint||!process.env.BCX_TEAM_AUTH)return fail(503,"Team access is temporarily unavailable.");
  try{
    const config=JSON.parse(process.env.BCX_TEAM_AUTH);
    const payload=typeof req.body==="string"?JSON.parse(req.body):req.body;

    if(payload.action==="inviteQueue"){
      const hash=require("node:crypto").createHash("sha256").update(String(payload.token||"")).digest("hex");
      check(timingSafeEqual(Buffer.from(hash),Buffer.from(invitationFingerprint)),"Invalid worker");
      const staffStore=await directory(config);
      const data=await invitationJobs(staffStore,payload,endpoint);
      if(!payload.sent.length&&staffStore.db.devices?.length){
        try{
          const admin=staffStore.users.find(u=>u.role==="Admin"&&!u.disabled);
          const snapshot=await workbook(endpoint,admin,{action:"read"});
          console.info("Reminder dispatch",await reminders.dispatch(staffStore,snapshot,assignment,persist));
        }catch{console.warn("Reminder dispatch deferred")}
      }
      console.info("BcX organizer connected",data.jobs.length);
      return res.json({data});
    }
    const googleLogin=payload.action==="googleLogin";
    const login=googleLogin||payload.action==="login";
    if(payload.action==="logout"){
      cookie(res,"",0);
      return res.json({data:{signedOut:true}});
    }
    const store=await directory(config);
    let user=currentUser(req,config,store.users);
    if(payload.action==="googleConfig"){
      const clientId=store.db.googleClientId||"";
      if(!clientId||user)return res.json({data:{clientId}});
      const nonce=randomBytes(32).toString("hex");
      res.setHeader("Set-Cookie",nonceCookie(nonce));
      return res.json({data:{clientId,nonce}});
    }
    if(payload.action==="googleSetup"){
      check(user?.role==="Admin");
      const id=payload.clientId;
      check(typeof id==="string"&&(!id||/^\d{3,30}-[a-z0-9_-]{8,120}\.apps\.googleusercontent\.com$/i.test(id)),"Enter the public web client ID ending in .apps.googleusercontent.com.",400);
      check(id,"Google sign-in is required for the team.",400);
      store.db.googleClientId=id;
      await persist(store);
      return res.json({data:{saved:true}});
    }
    if(googleLogin){
      user=await googleUser(req,payload.credential,store.db.googleClientId,store.users);
      const id=reminders.ownerKey(user);
      if((store.db.photos?.[id]||"")!==user.picture){
        (store.db.photos??={})[id]=user.picture;
        try{await persist(store)}catch{console.warn("Profile update deferred")}
      }
    }else if(login){
      const email=String(payload.email||"").trim().toLowerCase();
      const password=String(payload.password||"");
      if(password.length>256)return fail(400,"Password too long.");
      user=store.users.find(entry=>entry.email===email&&!entry.disabled);
      if(user?.role==="Viewer"||store.db.googleClientId&&user?.role!=="Admin")return fail(401,"Use Sign in with Google and your AIESEC account.");
      const auth=user?.role==="Admin"?JSON.parse(process.env.BCX_ADMIN_AUTH):junior(user)?user:(store.db.vpAuth[user?.id]||config);
      if(!auth?.passwordHash||!auth.salt)return fail(401,"Check your email and password.");
      const hash=await derive(password,auth.salt,64);
      if(!timingSafeEqual(hash,Buffer.from(auth.passwordHash,"hex"))||!user)return fail(401,"Check your email and password.");
    }
    if(!user)return fail(401,"Sign in to access the team workspace.");
    if(["rules6","archive6","restoreCopy6"].includes(payload.action)){
      check(user.role==="Admin");
      const db=store.db;
      const term=db.term6||"27.28";
      const archives=db.archives6||[];
      if(payload.action==="restoreCopy6"){
        const item=archives.find(x=>x.id===payload.id);
        check(item,"Unknown archive.",404);
        const copy=await get("handover/"+item.id+".json",{access:"private",useCache:false});
        check(copy,"Archive unavailable.",404);
        return res.json({data:await new Response(copy.stream).json()});
      }
      if(payload.action==="rules6"){
        const rules={};
        for(const k of ["untouched","proposal","renewal"]){
          const v=Number(payload[k]);
          check(Number.isInteger(v)&&v>=1&&v<=365,"Use whole days from 1 to 365.",400);
          rules[k]=v;
        }
        db.rules6=rules;
        await persist(store);
        return res.json({data:rules});
      }
      check(payload.current===term,"Term changed. Refresh before archiving.",409);
      const next=payload.next;
      check(typeof next==="string"&&/^\d{2}\.\d{2}$/.test(next)&&Number(next.slice(0,2))===Number(term.slice(-2))&&Number(next.slice(-2))===Number(next.slice(0,2))+1,"Enter the next consecutive term, e.g. 28.29.",400);
      const fresh=scopeData(store,user,await workbook(endpoint,user,{action:"read"}));
      const {partners,activities,targets,history4,team}=fresh;
      const at=new Date().toISOString(),id=randomBytes(16).toString("hex");
      const data=JSON.stringify({term,at,partners,activities,targets,history4,tasks:team.tasks});
      check(Buffer.byteLength(data)<3900000,"Snapshot exceeds download size. Use the local export instead.",413);
      const path="handover/"+id+".json";
      await put(path,data,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/json"});
      {
        db.archives6=[...archives,{id,term,at,total:partners.length,signed:partners.filter(r=>r["Funnel Stage"]==="CONTRACT_SIGNED").length}];
        db.term6=next;
        await persist(store);
      }
      return res.json({data:{term6:next,archives6:db.archives6}});
    }


    if(payload.action==="phone"){
      check(user.role!=="Viewer");
      return res.json({data:await reminders.control(store,user,payload,check,persist)});
    }
    if(payload.action==="library4"){
      check(user.role==="VP");
      const docs=store.db.library??=[];
      if(payload.remove){
        const d=docs.find(x=>x.id===payload.remove&&x.vp===user.id);
        check(d);
        docs.splice(docs.indexOf(d),1);
        await persist(store);
        await del("proposals/"+d.id+".pdf");
      }else{
        const pdf=payload.pdf;
        check(pdf&&typeof pdf.name==="string"&&/^[a-zA-Z0-9_ .()-]{1,110}[.]pdf$/i.test(pdf.name),"Use a short PDF filename without special characters.",400);
        const data=pdf.upload?await collectPdf(user,pdf):pdf.data;
        check(typeof data==="string");
        const bytes=Buffer.from(data,"base64");
        check(bytes.length<=pdfMax&&bytes.subarray(0,5).toString()==="%PDF-"&&bytes.subarray(-1024).includes("%%EOF"),"Invalid PDF.",400);
        const id=require("node:crypto").randomUUID();
        await put("proposals/"+id+".pdf",bytes,{access:"private",addRandomSuffix:false,contentType:"application/pdf"});
        docs.push({name:pdf.name,vp:user.id,id});
        await persist(store);
      }
      return res.json({data:docs.filter(x=>x.vp===user.id)});
    }
    if(payload.action==="pdfPart"){
      await pdfPart(user,payload);
      return res.json({data:{uploaded:true}});
    }
    if(user.role==="Viewer")check(login||payload.action==="read");
    if(["calendar","renewCalendar"].includes(payload.action)){
      if(payload.action==="renewCalendar"){
        store.db.revisions??={};
        store.db.revisions[user.id]=randomUUID();
        await persist(store);
      }
      return res.json({data:{key:calendarKey(config,user,store)}});
    }
    const action=login?"read":payload.action;
    if(user.teamAccess===false)check(!["assignTask","updateTask","manageTask","delegate"].includes(action));
    if(action==="deleteAccount"){
      check(user.role==="Admin");
      const db=store.db;
      const person=store.users.find(p=>p.id===payload.person);
      check(person&&person.role!=="Admin"&&person.id!==user.id);
      const list=junior(person)?"members":person.role==="Viewer"?"viewers":"leadership";
      check(db[list]?.some(x=>x.id===person.id),"This account is managed outside the roster.",409);
      check(typeof payload.confirmEmail==="string"&&payload.confirmEmail.trim().toLowerCase()===person.email.toLowerCase()&&payload.role===person.role,"Account details changed or email does not match. Check the user and try again.",409);
      check(!db.members.some(m=>m.leader===person.id||m.vp===person.id),"Reassign this person’s team before deleting the account.",409);
      const uid=reminders.ownerKey(person);
      db[list]=db[list].filter(x=>x.id!==person.id);
      db.tasks=db.tasks.filter(t=>t.person!==person.id);
      db.assignments=db.assignments.filter(a=>a.person!==person.id&&a.vp!==person.id);
      db.devices=(db.devices||[]).filter(d=>d.uid!==uid);
      db.blocked=db.blocked.filter(id=>id!==person.id);
      for(const k of ["versions","revisions","vpAuth"])if(db[k])delete db[k][person.id];
      if(db.photos)delete db.photos[uid];
      for(const actor of Object.values(db.actors)){
        if(actor.id!==person.id)continue;
        if(actor.invite==="pending")actor.invite="cancelled";
        delete actor.invitee;
      }
      store.users=store.users.filter(x=>x.id!==person.id);
      await persist(store);
      return res.json({data:{saved:true,team:teamView(store,user)}});
    }
    if(action==="clearRevokedRoster"){
      check(user.role==="Admin"&&!store.db.leadership);
      const others=store.users.filter(x=>x.role!=="Admin");
      check(others.length===5&&others.every(x=>x.disabled)&&JSON.stringify(others.map(x=>x.id).sort())===JSON.stringify(payload.ids),"Roster changed.",409);
      const db=store.db;
      for(const actor of Object.values(db.actors)){
        if(others.some(x=>x.id===actor.id)){
          if(actor.invite==="pending")actor.invite="cancelled";
          delete actor.invitee;
        }
      }
      Object.assign(db,{leadership:[],members:[],viewers:[],blocked:[],tasks:[],assignments:[],vpAuth:{},versions:{[user.id]:user.version},revisions:{[user.id]:db.revisions?.[user.id]||""}});
      await persist(store);
      return res.json({data:{removed:others.length}});
    }
    if(action==="newOfficer"){
      check(user.role==="Admin"&&Array.isArray(store.db.leadership)&&store.db.googleClientId);
      const prev=store.db.leadership.find(x=>x.id===payload.person);
      check(!payload.person||prev?.role==="VP");
      const department=prev?.department||payload.department;
      const lcp=department==="LCP";
      check(["iGT","BD&EwA","iGV","LCP"].includes(department),"Choose a department.",400);
      const role=lcp?"LCP":"VP";
      const name=prev?.name||clean(payload.name,75);
      const email=prev?.email||clean(payload.email,180).toLowerCase();
      check(/^[\p{L}][\p{L}\p{M} .’'-]{1,74}$/u.test(name)&&/^[a-z0-9._+-]+@aiesec[.]net$/.test(email),"Use a full name and primary AIESEC email.",400);
      check(!store.users.some(x=>x.id!==prev?.id&&(x.email===email||x.name.toLowerCase()===name.toLowerCase()||x.department===department||lcp&&x.role==="LCP")),"That name, email or department is already assigned.",400);
      const rights={teamAccess:payload.teamAccess===true,performance:payload.performance===true,activity:payload.activity===true};
      if(prev){
        Object.assign(prev,rights,{version:randomUUID()});
        Object.assign(store.users.find(u=>u.id===prev.id),prev);
        await persist(store);
        return res.json({data:{saved:true,team:teamView(store,user)}});
      }
      const officer={id:randomUUID(),slot:department,name,role,email,department,version:randomUUID(),...(!lcp?rights:{})};
      store.db.leadership.push(officer);
      store.users.push(officer);
      await persist(store);
      let welcome="unconfirmed";
      try{if((await workbook(endpoint,user,welcomeRequest(store,officer))).sent)welcome="sent"}catch{}
      return res.json({data:{saved:true,team:teamView(store,user),welcome}});
    }

    const priorEmail=store.users.find(u=>u.id===payload.person)?.email;
    async function teamResult(){
      const data={saved:true,team:teamView(store,user)};
      if(!store.db.googleClientId||user.role!=="Admin"&&!(action==="createMember"&&user.role==="VP"&&user.teamAccess===true))return data;
      const recipient=action==="createMember"?store.db.members.at(-1):
        action==="viewer"&&!payload.person?store.db.viewers.at(-1):
        ["editMember","viewer"].includes(action)||action==="access"&&payload.disabled===false?
          store.users.find(u=>u.id===payload.person):null;
      if(!recipient||recipient.disabled||action!=="access"&&action!=="createMember"&&recipient.email===priorEmail)return data;
      data.welcome="unconfirmed";
      try{
        const result=await workbook(endpoint,store.users.find(u=>u.role==="Admin"),welcomeRequest(store,recipient));
        if(result?.sent)data.welcome="sent";
      }catch{console.warn("Welcome email not confirmed");}
      return data;
    }
    if(["access","viewer"].includes(action)){
      accessChange(store,user,payload);
      await persist(store);
      store.users=store.users.filter(u=>u.role!=="Viewer").concat(store.db.viewers);
      return res.json({data:await teamResult()});
    }
    if(store.db.googleClientId){
      check(action!=="resetVP");
      if(["createMember","editMember"].includes(action)){
        check(!payload.password&&/^[a-z0-9._+-]+@aiesec\.net$/i.test(String(payload.email).trim()),"Enter an @aiesec.net address for Google sign-in.",400);
      }
    }
    if(["setLeader","resetVP","editMember","manageTask","createMember","removeUser","restoreUser","transfer","assignTask","updateTask"].includes(action)){
      await updateTeam(store,user,payload);
      store.users=store.users.filter(p=>!junior(p)).concat(store.db.members);
      for(const u of store.users)if(!u.slot&&!junior(u)&&u.role!=="Viewer")u.disabled=store.db.blocked.includes(u.id);
      return res.json({data:await teamResult()});
    }
    if(!["read","save","contact","delegate","stop4"].includes(action))return fail(400,"Unknown action.");
    let data;
    if(action==="read"){
      const fast=payload.bootstrap===true;
      const copy=fast?await dashboardCopy():undefined;
      if(googleLogin&&payload.sessionOnly===true&&!copy)data={authenticated:true};
      else{
        data=await operate(store,user,{action:"read",copy,prime:!!store.db.googleClientId&&!copy&&(fast||payload.prime===true)},endpoint,config);
        if(copy)data.refreshPending=true;
        if(googleLogin&&payload.sessionOnly===true)data={authenticated:true,dashboard:data};
      }
    }else data=await operate(store,user,payload,endpoint,config);
    if(action==="read"){
      const dashboard=googleLogin&&payload.sessionOnly===true?data.dashboard:data;
      if(dashboard)dashboard.photo=store.db.photos?.[reminders.ownerKey(user)]||"";
    }
    const body={data};
    if(login){
      const value=user.id+"."+(Date.now()+ttl*1000);
      if(googleLogin)res.setHeader("Set-Cookie",[nonceCookie(""),cookieName+"="+value+"."+signature(config,value+"."+sessionVersion(user))+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+ttl]);
      else cookie(res,value+"."+signature(config,value+"."+sessionVersion(user)),ttl);
    }
    return res.json(body);
  }catch(error){
    if(error.clientStatus)return fail(error.clientStatus,error.message);
    console.error("CRM request",error.name,error.statusCode||"");
    return fail(502,"Workspace unavailable. Refresh before repeating an outreach action.");
  }
};
