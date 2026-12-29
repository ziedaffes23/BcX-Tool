const assert=require('node:assert/strict'),crypto=require("node:crypto");
const path=require("node:path");
const dir=path.resolve(__dirname,"..");
const lib=require.resolve("@vercel/blob",{paths:[dir]});
let value=null,version=0;
class BlobPreconditionFailedError extends Error {}
let conflictOnce=false;
const docs=new Map();
require.cache[lib]={exports:{
 del:async k=>docs.delete(k),
 BlobPreconditionFailedError,head:async()=>({etag:version}),
 get:async k=>k.startsWith("proposals/")?{stream:docs.get(k)}:value?{stream:value,blob:{etag:version}}:null,
 put:async(_,v,opt)=>{if(_.startsWith("proposals/")){assert.equal(opt.access,"private");docs.set(_,v);return;}if(conflictOnce){conflictOnce=false;throw new BlobPreconditionFailedError()}assert.equal(opt.access,"private");assert.equal(opt.ifMatch,version||undefined);value=v;version++}
}};
const handler=require(dir+"/api/crm.js");
const auth=p=>({salt:"salt",passwordHash:crypto.scryptSync(p,"salt",64).toString("hex")});
process.env.BCX_TEAM_AUTH=JSON.stringify({...auth("group"),secret:"dummy",users:["adem.bahri","fatmaguermazi","affes.zied","abderrahmen.louhichi"].map(email=>({email:email+"@aiesec.net",key:"mock"}))});
process.env.BCX_ADMIN_AUTH=JSON.stringify(auth("private"));
process.env.BCX_SCRIPT_URL="mock";
global.fetch=async()=>({json:async()=>({data:{member:"dummy",partners:[{ID:"test"}],targets:[],activities:[]}})});
async function run(cookie,action,p={},code=200){
 let status=200,data,session;
 await handler({method:"POST",headers:{cookie,"content-type":"application/json"},body:{action,...p}},{
 setHeader:(k,v)=>{if(k==="Set-Cookie")session=v.split(";")[0]},status(s){status=s;return this},json(d){data=d}
 });
 assert.equal(status,code,action+" "+data.error+" "+status);
 return session||data.data;
}
const login=(name,password="group",code)=>run("","login",{email:name+"@aiesec.net",password},code);
const book={partners:[
 {ID:"A",Name:"Alpha",Owner:"Adem Bahri",Email:"alpha@example.invalid","Funnel Stage":"LEAD"},
 {ID:"B",Name:"Beta",Owner:"Fatma Guermazi","Funnel Stage":"LEAD"}],targets:[],activities:[]};
let lastAttachment;
global.fetch=async(endpoint,options)=>{
 if(endpoint.includes("userinfo"))return {ok:true,json:async()=>({email_verified:true,hd:"aiesec.net",email:"junior@aiesec.net"})};
 if(endpoint.includes("gmail.googleapis.com")){assert(options.body.includes("From: junior@aiesec.net"));return {ok:true}}
 const p=JSON.parse(options.body);
 if(p.phase==="reserve")return {json:async()=>({data:{ready:true}})};
 const r=book.partners.find(x=>x.ID===p.partnerId);
 if(p.action==="contact"){
   lastAttachment=p.attachment;assert.equal(r.Owner,p.owner);
   if(!book.activities.some(x=>x["Event ID"]===p.id))book.activities.push({"Event ID":p.id,"Partner ID":r.ID,Partner:r.Name,"Responsible VP":r.Owner,Actor:r.Owner,Outcome:p.outcome,Type:p.type,Output:p.output,Delivery:p.type==="Email"?"Sent":"Recorded"});
   if(r["Funnel Stage"]==="LEAD")r["Funnel Stage"]="CONTACTED";
 }
 if(p.action==="save"){
   const row=book.partners.find(r=>r.ID===p.original.ID);
   assert.deepEqual(row,p.original);
   Object.assign(row,p.next);
 }
 return {json:async()=>({data:p.action==="read"?structuredClone(book):{saved:true}})};
};
(async()=>{
 const z=await login("affes.zied","private"),v=await login("adem.bahri"),other=await login("fatmaguermazi");
 const add=async(name,role,leader,vp="u0")=>{
   const password="private-pass-123";
   await run(z,"createMember",{name,email:name+"@aiesec.net",role,leader,vp,password});
   const session=await login(name,password);
   const {team}=await run(session,"read");
   return {id:team.self,session};
 };
 const tl=await add("lead","Team leader"),m=await add("junior","Member",tl.id),peer=await add("other","Member"),external=await add("external","Member","","u1");
 const president=await login("abderrahmen.louhichi");
 const leadership=await run(president,"read");
 assert(leadership.team.people.some(x=>x.id===m.id)&&leadership.team.people.some(x=>x.id===external.id));
 assert(!leadership.sheet&&!leadership.team.people.some(p=>p.email||p.role==="Admin"));
 await run(president,"resetVP",{person:"u0",password:"new-pass-123"},403);
 await run(president,"assignTask",{person:m.id,title:"Test",due:"2030-01-01"},403);
 console.log("PASS LCP team oversight, protected admin actions");
 await run(z,"removeUser",{person:tl.id},409);
 assert((await run(z,"read")).sheet);
 for(const c of [m.session,tl.session,v])assert(!("sheet" in await run(c,"read")));
 const grant=(actor,person,previous="",code=200)=>run(actor,"delegate",{person,previous,partnerId:"A"},code);
 await grant(other,external.id,"",403);
 await grant(v,external.id,"",403);
 await grant(tl.session,m.id,"",403);
 await grant(v,tl.id);
 assert.equal((await run(tl.session,"read")).partners.length,1);
 await grant(tl.session,peer.id,tl.id,403);
 await grant(tl.session,m.id,tl.id);
 assert.equal((await run(peer.session,"read")).partners.length,0);
 assert.equal((await run(tl.session,"read")).team.people.length,2);
 const p={id:"activity-test-001",partnerId:"A",type:"Cold call",output:"Waiting",outcome:"Call back",owner:"Fake",Actor:"Fake"};
 await run(peer.session,"contact",p,403);
 await run(tl.session,"contact",p,403);
 await run(m.session,"contact",p);
 await run(m.session,"contact",p);
 assert.equal(book.activities.length,1);
 const pdf={name:"Proposal.pdf",data:Buffer.from("%PDF-1.7\nExample\n%%EOF").toString("base64")};
 await run(m.session,"library4",{pdf},403);
 const published=await run(v,"library4",{pdf});
 assert.equal((await run(m.session,"read")).library.length,1);
 assert.equal((await run(other,"read")).library.length,0);
 await run(other,"library4",{remove:published[0].id},403);
 assert.equal(book.partners[0]["Funnel Stage"],"CONNECTED");
 for(const attachment of [{...pdf,name:"bad.exe"},{...pdf,data:"invalid"},{...pdf,data:"A".repeat(2796205)}]){
   await run(m.session,"contact",{...p,id:"bad-file-test-002",type:"Email",subject:"Test",to:"alpha@example.invalid",attachment},400);
 }
 await run(m.session,"contact",{...p,id:"activity-test-002",gmailToken:"fake",attachment:{library:published[0].id},type:"Email",subject:"Test",to:"alpha@example.invalid"});
 assert.deepEqual(lastAttachment,{name:pdf.name});
 await run(v,"library4",{remove:published[0].id});assert.equal(docs.size,0);
 console.log("PASS attachment forwarding and rejection checks");
 assert.match(book.activities[1].Output,/junior@aiesec.net/);
 for(const actor of [m.session,tl.session,v,z]){
   const {activities}=await run(actor,"read");
   assert.equal(activities.length,2);
   assert(activities.every(a=>a.Actor==="junior"&&a.actorId===m.id&&a["Responsible VP"]==="Adem Bahri"));
 }
 const calendar=require("../public/calendar.js");
 const fetchCalendar=async(key,expected=200)=>{
   let result,status;
   await handler({method:"GET",query:{calendar:key},headers:{}},{setHeader(){},status(n){status=n;return this},send(s){result=s},json(){}});
   assert.equal(status,expected);
   return result;
 };
 const planned={...p,id:"activity-test-003",outcome:"Meeting booked",when:"2036-03-09T14:30",duration:"45",place:"Room 1, Thyna"};
 await run(m.session,"contact",{...planned,when:"2020-01-01T10:30"},400);
 const saved=await run(m.session,"contact",planned);
 assert(saved.meeting);
 await run("","inviteQueue",{token:"bad",sent:[]},403);
 const wrapper=require("node:vm").runInNewContext("("+require("fs").readFileSync(dir+"/api/crm.js","utf8").split("async function invitationJobs")[1].split("module.exports")[0].replace(/^\(/,"async function(")+")",{check:assert,workbook:async()=>book,persist:async()=>{}});
 const mock={db:JSON.parse(value),users:[{role:"Admin",email:"admin@example.invalid"},{id:m.id,email:"junior@aiesec.net"}]};
 const worker=async(sent=[])=> (await wrapper(mock,{sent},"mock")).jobs;
 const jobs=await worker();
 assert.equal(jobs.length,1);
 assert.equal(jobs[0].email,"junior@aiesec.net");
 assert.equal(jobs[0].partner,"Alpha");
 assert.equal(jobs[0].place,"Room 1, Thyna");
 assert.equal(jobs[0].id,saved.eventId);
 await worker([saved.eventId]);
 assert.equal((await worker()).length,0);
 console.log("PASS scheduler only, confirmed booking, private queue, receipt deduplication");
 const key=(await run(m.session,"calendar")).key;
 const file=await fetchCalendar(key);
 assert.match(file,/DTSTART:20360309T133000Z/);
 assert.match(file,/DTEND:20360309T141500Z/);
 assert.match(file,/TRIGGER:-PT1H/);
 assert.match(file,/Alpha/);
 assert(!file.includes("Waiting"));
 assert(!((await fetchCalendar((await run(v,"calendar")).key)).includes("Alpha")));
 assert((await run(m.session,"read")).activities.some(e=>e.meeting));
 await run(m.session,"renewCalendar");
 await fetchCalendar(key,404);
 const safe=calendar.file([{title:"a".repeat(75)+"é\nATTENDEE:bad",start:0,end:60000,id:"test"}]);
 assert(!safe.includes("\nATTENDEE"));
 assert(safe.split("\r\n").every(x=>Buffer.byteLength(x)<=75));
 console.log("PASS calendar time, alarm, escaping, user scope, link revocation");

 assert.equal(book.partners[0]["Funnel Stage"],"FIRST_MEETING");
 const step=async(type,outcome,expected,extra={})=>{
   await run(m.session,"contact",{...p,id:crypto.randomUUID(),type,outcome,...extra});
   assert.equal(book.partners[0]["Funnel Stage"],expected);
 };
 await step("Follow-up","Proposal requested","FIRST_MEETING");
 await step("Email","","PROPOSAL",{gmailToken:"fake",subject:"Test",to:"alpha@example.invalid",proposal:"yes"});
 await step("Physical Meeting","Completed","PROPOSAL");
 await step("Cold call","Negotiation started","NEGOTIATION");
 for(const closed of ["CONTRACT_SIGNED","LOST"]){
   book.partners[0]["Funnel Stage"]=closed;
   await step("Follow-up","Proposal sent",closed);
 }
 console.log("PASS meeting, proposal, negotiation, no regression, closed stages");
 await grant(v,peer.id,m.id);
 await run(m.session,"contact",p,403);
 assert.equal((await run(m.session,"read")).partners.length,0);
 await run(v,"resetVP",{person:"u0",password:"new-pass-123"},403);
 await run(z,"resetVP",{person:"u0",password:"new-pass-123"});
 await run(v,"read",{},401);
 await login("adem.bahri","group",401);
 await login("adem.bahri","new-pass-123");
 await login("fatmaguermazi");
 console.log("PASS: VP, leader, member delegation, separation, call/email attribution, reassignments, password changes and session revocation");
})();
