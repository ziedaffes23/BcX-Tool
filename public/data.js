const HEADERS=["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"];
const PEOPLE=["Adem Bahri","Abderrahmen Bouderbala","Fatma Guermazi"];
const baseTargets=[["iGT",PEOPLE[0]],["BD&EwA",PEOPLE[1]],["iGV",PEOPLE[2]]].map(([Department,owner])=>({Department,"Department owner":owner,"Signed target":""}));
const storageKey="bcx-offline-fresh-v3";
let live=false,member="";
function localState(){
 const blank={partners:[],targets:structuredClone(baseTargets),activities:[]};
 if(!window.BCX_LOCAL)return blank;
 return JSON.parse(localStorage.getItem(storageKey)||"null")||blank;
}
let state=localState();
async function remote(action,data={},signal){
  const request={action,...data};
  if(window.BCX_BOUND)return new Promise((ok,no)=>google.script.run.withSuccessHandler(ok).withFailureHandler(no).crmRequest(request));
  const response=await fetch("/api/crm",{signal,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
  if(!response.headers.get("Content-Type")?.includes("json"))throw Error("The workspace is unavailable. Try again shortly.");
  const result=await response.json();
  if(!response.ok||result.error){
    const error=Error(result.error||"Workspace unavailable.");
    error.status=response.status;
    if(response.status===401 && live){
      live=false;member="";state=localState();
      $("dialog").close();render();
      $("loginError").textContent="Your session expired. Sign in again.";
    }
    throw error;
  }
  return result.data;
}
async function refresh(){if(live){const next=await remote("read");state=next;member=next.member;}else state=localState();}
async function signIn(email,password){
  const next=await remote("login",{email,password});
  member=next.member;state=next;live=true;
}
async function commitToSheet(action,payload){
  const result=await remote(action,payload);
  if(result?.saved!==true)throw Error("Update not confirmed. Refresh before retrying.");
  // Reflect only confirmed writes. Reconcile in the background, outside the form.
  if(action==="save"){
    const {kind,next,original}=payload;
    const key=kind==="partners"?"ID":"Department";
    const row={...next};
    if(original?.Owner!==next.Owner){delete row.delegate;delete row.delegateName;}
    const records=state[kind].slice(),index=records.findIndex(x=>x[key]===next[key]);
    if(index<0)records.push(row);else records[index]=row;
    state={...state,[kind]:records};
  }else{
    const r=state.partners.find(x=>x.ID===payload.partnerId);
    if(r&&!state.activities.some(e=>e["Event ID"]===result.eventId)){
      const email=payload.type==="Email";
      const item={"Event ID":result.eventId,"Partner ID":r.ID,Partner:r.Name,"Recorded at":new Date().toISOString(),"Responsible VP":r.Owner,Actor:member,actorId:result.actorId,meeting:result.meeting,Type:payload.type,Delivery:email?"Sent":"Recorded",Output:result.meeting?result.description:email?payload.subject+"\n\n"+payload.output:payload.output,Outcome:email?"Email sent":payload.outcome,"Next follow-up":payload.nextDate||"","Proof / documents":payload.proof||""};
      const updated={...r,...(payload.nextDate?{Notes:pack4({...profile(r),time:payload.time||""})}:{}),"Next follow-up":payload.nextDate||r["Next follow-up"],"Funnel Stage":result.stage||(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD"?"CONTACTED":r["Funnel Stage"])};
      state={...state,partners:state.partners.map(x=>x===r?updated:x),activities:[...state.activities,item]};
    }
  }
  setTimeout(checkForTeamChanges,1500);return result;
}
async function saveRecord(kind,original,next){
  if(live){await commitToSheet("save",{kind,original,next});return;}
  if(!window.BCX_LOCAL)throw Error('Sign in to save changes.');
  const fresh=localState(),id=kind==="partners"?"ID":"Department",index=fresh[kind].findIndex(x=>x[id]===next[id]),current=fresh[kind][index];
  if(Boolean(original)!==Boolean(current))throw Error("Record changed. Refresh and reopen it.");
  const merged={...current};
  for(const [h,v] of Object.entries(next)){
    if(original&&(original[h]||"")===(v||""))continue;
    if(original&&(original[h]||"")!==(current[h]||""))throw Error("Another edit changed this field. Refresh and reopen it.");
    merged[h]=v;
  }
  if(current)fresh[kind][index]=merged;else fresh[kind].push(merged);
  localStorage.setItem(storageKey,JSON.stringify(fresh));state=fresh;
}
async function contact(action){
  if(live){return commitToSheet("contact",action);}
  if(!window.BCX_LOCAL)throw Error("Sign in to record outreach.");
  if(action.type==="Email")throw Error("Sign into the team workspace to send an email.");
  const next=localState(),r=next.partners.find(x=>x.ID===action.partnerId);
  if(!r?.Owner||r.Owner!==action.owner)throw Error("Assign the target to a VP before recording outreach.");
  if(next.activities.some(e=>e["Event ID"]===action.id)){state=next;return;}
  next.activities.push({"Event ID":action.id,"Partner ID":r.ID,Partner:r.Name,"Recorded at":new Date().toISOString(),"Responsible VP":r.Owner,Type:action.type,Outcome:action.outcome,Output:action.output,"Next follow-up":action.nextDate,"Proof / documents":action.proof,Actor:r.Owner,Delivery:"Recorded"});
  if(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")r["Funnel Stage"]="CONTACTED";
  if(action.nextDate)r["Next follow-up"]=action.nextDate;
  localStorage.setItem(storageKey,JSON.stringify(next));state=next;
}
