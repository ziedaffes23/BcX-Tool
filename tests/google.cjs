const assert=require('node:assert/strict'),crypto=require("node:crypto");
const path=require("node:path");
const dir=path.resolve(__dirname,"..");
const lib=require.resolve("@vercel/blob",{paths:[dir]});
let dashboard=null;
let value=null,version=0;
class BlobPreconditionFailedError extends Error {}
let conflictOnce=false;
require.cache[lib]={exports:{
 BlobPreconditionFailedError,head:async()=>({etag:version}),
 get:async file=>file==="team/dashboard-v1.json"?dashboard?{stream:dashboard}:null:value?{stream:value,blob:{etag:version}}:null,
 put:async(_,v,opt)=>{if(_==="team/dashboard-v1.json"){assert.equal(opt.access,"private");dashboard=v;return;}if(conflictOnce){conflictOnce=false;throw new BlobPreconditionFailedError()}assert.equal(opt.access,"private");assert.equal(opt.ifMatch,version||undefined);value=v;version++}
}};
const handler=require(dir+"/api/crm.js");
const auth=p=>({salt:"salt",passwordHash:crypto.scryptSync(p,"salt",64).toString("hex")});
process.env.BCX_TEAM_AUTH=JSON.stringify({...auth("group"),secret:"dummy",users:["adem.bahri","fatmaguermazi","affes.zied","abderrahmen.louhichi"].map(email=>({email:email+"@aiesec.net",key:"mock"}))});
process.env.BCX_ADMIN_AUTH=JSON.stringify(auth("private"));
process.env.BCX_SCRIPT_URL="mock";
global.fetch=async()=>({json:async()=>({data:{member:"dummy",partners:[{ID:"test",Name:"private one",Department:"iGT","Funnel Stage":"CONTRACT_SIGNED"},{ID:"test2",Name:"private two",Department:"iGV"}],targets:[],activities:[{"Partner ID":"test",Type:"Email",Output:"private"},{"Partner ID":"test2",Type:"Meeting"}]}})});
async function run(cookie,action,p={},code=200){
 let status=200,data,session;
 await handler({method:"POST",headers:{cookie,"content-type":"application/json"},body:{action,...p}},{
 setHeader:(k,v)=>{if(k==="Set-Cookie")session=(Array.isArray(v)?v[1]:v).split(";")[0]},status(s){status=s;return this},json(d){data=d}
 });
 assert.equal(status,code,action+" "+data.error+" "+status);
 return session||data.data;
}
const login=(name,password="group",code)=>run("","login",{email:name+"@aiesec.net",password},code);
(async()=>{
 const {generateKeyPair,exportJWK,SignJWT}=await import('jose');
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256'};
 const emails=[];
 const snapshot=global.fetch;
 const book=async(url,options)=>{
   const req=JSON.parse(options.body);
   if(req.action!=="welcome")return snapshot(url,options);
   emails.push(req.email);
   return {json:async()=>({data:{sent:true}})};
 };
 global.fetch=async(url,...args)=>String(url)==="https://www.googleapis.com/oauth2/v3/certs"?Response.json({keys:[jwk]}):book(url,...args);
 const admin=await login("affes.zied","private"),vp=await login("adem.bahri");
 const clientId="123456789-testfixture.apps.googleusercontent.com";
 await run(vp,"googleSetup",{clientId},403);
 await run(admin,"googleSetup",{clientId:"bad"},400);
 const member={name:"Test User",email:"test.user@aiesec.net",vp:"u0",role:"Member"};
 await run(admin,"createMember",member,400);
 await run(admin,"googleSetup",{clientId});
 await run(vp,"createMember",member,403);
 await run(admin,"createMember",{...member,email:"test@gmail.com"},400);
 await run(admin,"createMember",member);
 await login("test.user","group",401);
 await login("test.user","",401);
 const challenge=await run("","googleConfig");
 const nonce=challenge.split("=")[1];
 const token=(overrides={})=>new SignJWT({sub:"test",email:"adem.bahri@aiesec.net",email_verified:true,hd:"aiesec.net",nonce,aud:clientId,iss:"https://accounts.google.com",exp:Math.floor(Date.now()/1000)+90,...overrides}).setProtectedHeader({alg:"RS256",kid:"fixture"}).setIssuedAt().sign(privateKey);
 const person=JSON.parse(value).members[0].id;
 const proof={credential:await token({email:member.email})};
 const account=await run(challenge,"googleLogin",proof);
 assert.equal((await run(account,"read")).role,"Member");
 await run(admin,"editMember",{...member,person,email:"test@gmail.com"},400);
 await login("adem.bahri","group",401);
 const viewer={name:"Guest VP",email:"observer@aiesec.net",departments:["iGT"]};
 await run(vp,"viewer",viewer,403);
 await run(admin,"viewer",{...viewer,departments:[]},400);
 await run(admin,"viewer",{...viewer,email:"other@gmail.com"},400);
 const directory=await run(admin,"viewer",viewer);
 assert.equal(directory.welcome,"sent");
 assert.deepEqual(emails,[member.email,viewer.email]);
 const guest=directory.team.people.find(p=>p.email===viewer.email);
 const signin={credential:await token({email:viewer.email})};
 const cookie=await run(challenge,"googleLogin",signin);
 await run(admin,"read",{prime:true});
 const normalFetch=global.fetch;
 global.fetch=async()=>{throw Error("Workbook should not be called")};
 const report=await run(cookie,"read",{bootstrap:true});
 assert.equal(report.refreshPending,true);
 global.fetch=normalFetch;
 assert.equal(report.summary.length,1);
 assert.equal(report.summary[0].signed,1);
 assert.equal(report.partners.length+report.activities.length,0);
 assert(!JSON.stringify(report).includes("private"));
 for(const action of ["access","save","contact","delegate","calendar","createMember","viewer"])await run(cookie,action,{person:"u0",disabled:true},403);
 await run(admin,"viewer",{...viewer,person:guest.id,activity:true});
 await run(cookie,"read",{},401);
 const activityCookie=await run(challenge,"googleLogin",signin);
 const activity=await run(activityCookie,"read");
 assert.equal(activity.activities.length,1);
 assert(!JSON.stringify(activity).includes("private"));
 await run(admin,"viewer",{...viewer,person:guest.id,details:true});
 const detailCookie=await run(challenge,"googleLogin",signin);
 const detail=await run(detailCookie,"read");
 assert.equal(detail.partners.length,1);
 assert.equal(detail.partners[0].Name,"private one");
 assert.equal(detail.activities.length,0);
 await run(admin,"access",{person:guest.id,disabled:true});
 await run(detailCookie,"read",{},401);
 await run(challenge,"googleLogin",signin,403);
 assert.equal(emails.length,2);
 await run(admin,"access",{person:guest.id,disabled:false});
 assert.equal(emails.length,3);
 await run(challenge,"googleLogin",signin);
 await run(admin,"access",{person,disabled:true});
 await run(account,"read",{},401);
 await run(challenge,"googleLogin",proof,403);
 await run(admin,"access",{person,disabled:false});
 await run(challenge,"googleLogin",proof);
 console.log("PASS dashboard permissions, Google-only team login, revocation and restoration");

 await run(admin,"removeUser",{person});
 await run(challenge,"googleLogin",proof,403);
 await run(account,"read",{},401);
 const credential=await token();
 const originalFetch=global.fetch;
 global.fetch=async()=>{throw Error("Workbook unavailable")};
 const fast=await run(challenge,"googleLogin",{credential,sessionOnly:true});
 global.fetch=originalFetch;
 assert.equal((await run(fast,"read")).role,"VP");
 console.log("PASS Google session opens independently of workbook availability");
 const session=await run(challenge,"googleLogin",{credential,role:"Admin"});
 assert.equal((await run(session,"read")).role,"VP");
 for(const overrides of [{aud:"other"},{email_verified:false},{iss:"other"},{nonce:"other"},{hd:"wrong"},{exp:1}])
   await run(challenge,"googleLogin",{credential:await token(overrides)},401);
 await run("","googleLogin",{credential},401);
 await run(challenge,"googleLogin",{credential:await token({email:"unknown@aiesec.net"})},403);
 await run(admin,"removeUser",{person:"u0"});
 await run(challenge,"googleLogin",{credential},403);
 await run(session,"read",{},401);
 console.log("PASS Google sign-in, role, email, expiry, issuer, nonce, audience, account restrictions");
})();
