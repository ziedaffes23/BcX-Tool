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
function currentUser(req, config) {
  const session = (req.headers.cookie || "").split(/;\s*/).find(pair=>pair.startsWith(cookieName+"="));
  if(!session)return null;
  const [index,until,mac] = session.slice(cookieName.length+1).split(".");
  if(!/^\d+$/.test(index)||!/^\d+$/.test(until)||Number(until)<=Date.now()||!/^[a-f0-9]{64}$/.test(mac||""))return null;
  const expected = signature(config,index+"."+until);
  return timingSafeEqual(Buffer.from(mac),Buffer.from(expected)) ? config.users[index] : null;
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
    let user=currentUser(req,config);
    const login=payload.action==="login";
    if(payload.action==="logout"){
      cookie(res,"",0);
      return res.json({data:{signedOut:true}});
    }
    if(login){
      const email=String(payload.email||"").trim().toLowerCase();
      const password=String(payload.password||"");
      if(password.length>256)return fail(400,"Password too long.");
      const hash=await derive(password,config.salt,64);
      user=config.users.find(entry=>entry.email===email);
      if(!timingSafeEqual(hash,Buffer.from(config.passwordHash,"hex"))||!user)return fail(401,"Check your email and password.");
    }
    if(!user)return fail(401,"Sign in to access the team workspace.");
    const action=login?"read":payload.action;
    if(!["read","save","contact"].includes(action))return fail(400,"Unknown action.");
    if(action==="contact"&&user.role!=="VP")return fail(403,"The assigned VP records outreach.");
    if(action==="save"&&payload.kind==="targets"&&user.role!=="Supervisor")return fail(403,"Supervisors manage allocations.");
    const request=action==="read"?{action,key:user.key}:{...payload,key:user.key};
    const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(request),signal:AbortSignal.timeout(50000)});
    const body=await result.json();
    if(body.error)return fail(400,body.error);
    if(action==="read")body.data.role=user.role;
    if(login){
      const value=config.users.indexOf(user)+"."+(Date.now()+ttl*1000);
      cookie(res,value+"."+signature(config,value),ttl);
    }
    return res.json(body);
  }catch{
    return fail(502,"Workbook unavailable. Refresh before repeating an outreach action.");
  }
};
