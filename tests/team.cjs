const assert=require('node:assert/strict'),crypto=require("node:crypto");
const path=require("node:path");
const dir=path.resolve(__dirname,"..");
const lib=require.resolve("@vercel/blob",{paths:[dir]});
let value=null,version=0;
class BlobPreconditionFailedError extends Error {}
let conflictOnce=false;
require.cache[lib]={exports:{
 BlobPreconditionFailedError,head:async()=>({etag:version}),
 get:async()=>value?{stream:value,blob:{etag:version}}:null,
 put:async(_,v,opt)=>{if(conflictOnce){conflictOnce=false;throw new BlobPreconditionFailedError()}assert.equal(opt.access,"private");assert.equal(opt.ifMatch,version||undefined);value=v;version++}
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
(async()=>{
 await login("affes.zied","group",401);
 const z=await login("affes.zied","private"),v=await login("adem.bahri"),other=await login("fatmaguermazi"),l=await login("abderrahmen.louhichi");
 assert.equal((await run(l,"read")).role,"LCP");
 const create={name:"Sample",email:"member@aiesec.net",vp:"u0",password:"sample-password"};
 await run(v,"createMember",create,403);
 await run(z,"createMember",create);
 const m=await login("member",create.password);
 const record=await run(m,"read");
 assert.equal(record.partners.length,0);
 assert(!JSON.stringify(record).includes("passwordHash"));
 const person=record.team.people[0].id;
 await run(m,"save",{},403);
 await run(m,"contact",{},403);
 const task={person,title:"Call target",due:"2026-12-23"};
 await run(other,"assignTask",task,403);
 await run(v,"assignTask",task);
 const id=(await run(m,"read")).team.tasks[0].id;
 const update={task:id,person,revision:0,status:"Done",note:"Recorded"};
 await run(m,"updateTask",update);
 await run(m,"updateTask",update,409);
 await run(other,"updateTask",{...update,revision:1},403);
 for(const c of [other])assert.equal((await run(c,"read")).team.tasks.length,0);
 for(const c of [z,v,m,l])assert.equal((await run(c,"read")).team.tasks[0].status,"Done");
 await run(v,"removeUser",{person},403);
 await run(z,"removeUser",{person:"u2"},403);
 await run(z,"removeUser",{person:"u0"},409);
 await run(z,"transfer",{person,vp:"u1"});
 assert.equal((await run(v,"read")).team.tasks.length,0);
 assert.equal((await run(other,"read")).team.tasks.length,1);
 const changes={person,task:id,revision:1,status:"In progress",note:"Review",title:"Revised",due:"2027-01-01"};
 await run(other,"manageTask",changes,403);
 await run(z,"manageTask",changes);
 assert.equal((await run(m,"read")).team.tasks[0].title,"Revised");
 const profile={...create,name:"Changed",person,vp:"u1",password:"new-passphrase"};
 await run(other,"editMember",profile,403);
 await run(z,"editMember",profile);
 await run(m,"read",{},401);
 await login("member",profile.password);
 conflictOnce=true;
 await run(z,"removeUser",{person});
 await run(m,"read",{},401);
 await run(z,"removeUser",{person:"u0"});
 await run(v,"read",{},401);
 await run(z,"restoreUser",{person:"u0"});
 await run(v,"read",{},401);
 await login("adem.bahri");
 console.log("Passed account lifecycle, role scope, tasks, transfer, revocation, stale update checks");
})();
