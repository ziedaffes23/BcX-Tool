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
const {get,put}=require("@vercel/blob");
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
 const users=config.users.map((u,i)=>{
   const [name,role]=staff[u.email.split("@")[0]];
   const id="u"+i;
   return {...u,id,name,role,disabled:db.blocked.includes(id),version:db.versions[id]||"1"};
 }).concat(db.members);
 return {users,db,etag:result?.blob.etag};
}
async function persist({db,etag}){
 try{
   await put(file,JSON.stringify(db),{access:"private",addRandomSuffix:false,contentType:"application/json",...(etag?{ifMatch:etag,allowOverwrite:true}:{allowOverwrite:false})});
 }catch(error){
   if(/Precondition|AlreadyExists/.test(error.name))check(false,"Another update arrived. Refresh and try again.",409);
   throw error;
 }
}
function visible(user,person){
 return user.role==="Admin"||person.role==="Member"&&(
   user.role==="VP"&&person.vp===user.id||user.role==="Member"&&person.id===user.id);
}
function teamView({users,db},user){
 const people=users.filter(p=>visible(user,p)).map(({id,name,email,role,vp,disabled})=>({id,name,email,role,vp,disabled}));
 const tasks=db.tasks.filter(t=>people.some(p=>p.id===t.person));
 const manager=users.find(p=>p.id===user.vp);
 return {people,tasks,manager:manager?.name};
}
function clean(value,max){
 check(typeof value==="string"&&value.trim()&&value.length<=max,"Complete all fields and check their length.",400);
 return value.trim();
}
async function updateTeam(store,user,p){
 const {db,users}=store;
 const person=users.find(x=>x.id===p.person);
 const admin=user.role==="Admin";
 if(p.action==="editMember"){
   check(admin&&person?.role==="Member");
   const email=clean(p.email,180).toLowerCase();
   check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!users.some(x=>x!==person&&x.email===email),"Enter a unique email address.",400);
   check(users.some(x=>x.id===p.vp&&!x.disabled&&x.role==="VP"));
   if(email!==person.email||p.password){
     check(typeof p.password==="string"&&p.password.trim().length>=12&&p.password.length<=128,"Set a new password of 12 to 128 characters when changing the email.",400);
     person.salt=randomBytes(24).toString("hex");
     person.passwordHash=(await derive(p.password,person.salt,64)).toString("hex");
     person.version=randomUUID();
   }
   Object.assign(person,{email,name:clean(p.name,75),vp:p.vp});
 }else if(p.action==="createMember"){
   check(admin);
   const name=clean(p.name,75),email=clean(p.email,180).toLowerCase();
   check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!users.some(x=>x.email===email),"Enter a new email address. Restore existing staff from Users.",400);
   check(users.some(x=>x.role==="VP"&&!x.disabled&&x.id===p.vp),"Select an active VP.",400);
   check(typeof p.password==="string"&&p.password.trim().length>=12&&p.password.length<=128,"Use a password of 12 to 128 characters.",400);
   const salt=randomBytes(24).toString("hex");
   const passwordHash=(await derive(p.password,salt,64)).toString("hex");
   db.members.push({id:randomUUID(),name,email,role:"Member",vp:p.vp,salt,passwordHash});
 }else if(["removeUser","restoreUser","transfer"].includes(p.action)){
   check(admin&&person&&person.role!=="Admin");
   if(p.action==="transfer"){
     check(person.role==="Member"&&users.some(x=>x.id===p.vp&&!x.disabled&&x.role==="VP"));
     person.vp=p.vp;
   }else if(person.role==="Member"){
     check(p.action==="removeUser");
     db.members=db.members.filter(x=>x.id!==person.id);
     db.tasks=db.tasks.filter(x=>x.person!==person.id);
   }else{
     check(!db.members.some(x=>x.vp===person.id),"Transfer this VP’s members first.",409);
     db.versions[person.id]=randomUUID();
     db.blocked=db.blocked.filter(id=>id!==person.id);
     if(p.action==="removeUser")db.blocked.push(person.id);
   }
 }else if(p.action==="assignTask"){
   check((admin||user.role==="VP")&&person?.role==="Member"&&visible(user,person));
   check(/^\d{4}-\d{2}-\d{2}$/.test(p.due)&&Number.isFinite(Date.parse(p.due)),"Choose a due date.",400);
   db.tasks.unshift({id:randomUUID(),person:person.id,title:clean(p.title,180),due:p.due,by:user.name,status:"To do",updates:[]});
 }else{
   const task=db.tasks.find(t=>t.id===p.task);
   check(task&&person?.role==="Member"&&task.person===person.id&&visible(user,person));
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


function currentUser(req, config, users) {
  const session = (req.headers.cookie || "").split(/;\s*/).find(pair=>pair.startsWith(cookieName+"="));
  if(!session)return null;
  const [index,until,mac] = session.slice(cookieName.length+1).split(".");
  if(!/^[a-z0-9-]+$/.test(index)||!/^\d+$/.test(until)||Number(until)<=Date.now()||!/^[a-f0-9]{64}$/.test(mac||""))return null;
  const user=users.find(x=>x.id===index&&!x.disabled);
  if(!user)return null;
  const expected=signature(config,index+"."+until+"."+(user.version||"1"));
  return timingSafeEqual(Buffer.from(mac),Buffer.from(expected)) ? user : null;
}
module.exports = async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  const fail=(status,error)=>res.status(status).json({error});
  if(req.method!=="POST")return fail(405,"POST required.");
  if(!req.headers["content-type"]?.startsWith("application/json"))return fail(415,"JSON required.");
  if(req.headers.origin && req.headers.origin!=="https://"+req.headers.host)return fail(403,"Invalid origin.");
  const endpoint=process.env.BCX_SCRIPT_URL;
  if(!endpoint||!process.env.BCX_TEAM_AUTH)return fail(503,"Team access is temporarily unavailable.");
  try{
    const config=JSON.parse(process.env.BCX_TEAM_AUTH);
    const payload=typeof req.body==="string"?JSON.parse(req.body):req.body;

    const login=payload.action==="login";
    if(payload.action==="logout"){
      cookie(res,"",0);
      return res.json({data:{signedOut:true}});
    }
    const store=await directory(config);
    let user=currentUser(req,config,store.users);
    if(login){
      const email=String(payload.email||"").trim().toLowerCase();
      const password=String(payload.password||"");
      if(password.length>256)return fail(400,"Password too long.");
      user=store.users.find(entry=>entry.email===email&&!entry.disabled);
      const auth=user?.role==="Admin"?JSON.parse(process.env.BCX_ADMIN_AUTH):user?.role==="Member"?user:config;
      const hash=await derive(password,auth.salt,64);
      if(!timingSafeEqual(hash,Buffer.from(auth.passwordHash,"hex"))||!user)return fail(401,"Check your email and password.");
    }
    if(!user)return fail(401,"Sign in to access the team workspace.");
    const action=login?"read":payload.action;
    if(["editMember","manageTask","createMember","removeUser","restoreUser","transfer","assignTask","updateTask"].includes(action)){
      await updateTeam(store,user,payload);
      return res.json({data:{saved:true}});
    }
    if(!["read","save","contact"].includes(action))return fail(400,"Unknown action.");
    let body;
    if(user.role==="Member"){
      check(action==="read");
      body={data:{partners:[],activities:[],targets:[]}};
    }else{
      if(action==="contact")check(user.role==="VP","The assigned VP records outreach.");
      if(action==="save"){
        check(["partners","targets"].includes(payload.kind));
        if(payload.kind==="targets")check(["Admin","LCP"].includes(user.role));
      }
      const request=action==="read"?{action,key:user.key}:{...payload,key:user.key};
      const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(request),signal:AbortSignal.timeout(50000)});
      body=await result.json();
      if(body.error)return fail(400,body.error);
    }
    if(action==="read")Object.assign(body.data,{member:user.name,role:user.role,team:teamView(store,user)});
    if(login){
      const value=user.id+"."+(Date.now()+ttl*1000);
      cookie(res,value+"."+signature(config,value+"."+(user.version||"1")),ttl);
    }
    return res.json(body);
  }catch(error){
    if(error.clientStatus)return fail(error.clientStatus,error.message);
    return fail(502,"Workbook unavailable. Refresh before repeating an outreach action.");
  }
};
