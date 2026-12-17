const HEADERS=["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"];
const PEOPLE=["Adem Bahri","Abderrahmen Bouderbela","Fatma Guermazi"];
const baseTargets=[["iGT",PEOPLE[0]],["BD&EwA",PEOPLE[1]],["iGV",PEOPLE[2]]].map(([Department,owner])=>({Department,"Department owner":owner,"Signed target":""}));
const workbook="https://docs.google.com/spreadsheets/d/"+BCX_CONFIG.sheetId+"/edit#gid=19502341";
const storageKey=window.BCX_LOCAL?"bcx-outreach-private-v2":"bcx-outreach-device-v2";
let memberKey=sessionStorage.getItem("bcx-member-key")||"",live=false,member="";
const demoNames=["Atlas Learning Studio","Medina Design Lab","Olive Tree Collective","Cedar Systems","Blueport Labs","Noura Foundation","Studio Horizon","Palmworks","Kite Academy","Terra Partners","Forma Studio","Lighthouse Digital"];
function initialState(){
  if(window.BCX_LOCAL)return structuredClone(window.BCX_LOCAL);
  const partners=demoNames.map((Name,i)=>({
    ID:"sample-"+i,Name,City:["Sfax","Tunis","Sousse"][i%3],
    Owner:i%4===1?"":PEOPLE[i%3],Department:baseTargets[i%3].Department,
    Field:["Education","Design","Social impact","Technology"][i%4],
    Priority:["HIGH","MEDIUM","LOW"][i%3],Email:"team@"+Name.split(" ")[0].toLowerCase()+".example",
    "Funnel Stage":i<8?"LEAD":i===11?"CONTRACT_SIGNED":"CONTACTED",Status:"ACTIVE"
  }));
  return {demo:true,partners,targets:structuredClone(baseTargets),activities:[]};
}
function localState(){return JSON.parse(localStorage.getItem(storageKey)||"null")||initialState();}
let state=localState();
async function remote(action,data={}){
  const request={action,key:memberKey,...data};
  if(window.BCX_BOUND)return new Promise((ok,no)=>google.script.run.withSuccessHandler(ok).withFailureHandler(no).crmRequest(request));
  const response=await fetch("/api/crm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
  if(!response.headers.get("Content-Type")?.includes("json"))throw Error("The Google Sheets connection has not been activated for this deployment.");
  const result=await response.json();if(!response.ok||result.error)throw Error(result.error||"Workspace unavailable.");return result.data;
}
async function refresh(){if(live){const next=await remote("read");state=next;member=next.member;}else state=localState();}
async function signIn(key){memberKey=key;const next=await remote("read");member=next.member;state=next;live=true;sessionStorage.setItem("bcx-member-key",key);}
async function commitToSheet(action,payload){
  const result=await remote(action,payload);
  if(result?.saved!==true)throw Error("Google Sheets did not confirm the update. Refresh before retrying.");
  try{await refresh();}
  catch{throw Error("Saved to Google Sheets. Close this form and refresh to reload the team list.");}
}
async function saveRecord(kind,original,next){
  if(live){await commitToSheet("save",{kind,original,next});return;}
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
  if(live){await commitToSheet("contact",action);return;}
  if(action.type==="Email")throw Error("Sign into the team workspace to send an email.");
  const next=localState(),r=next.partners.find(x=>x.ID===action.partnerId);
  if(!r?.Owner||r.Owner!==action.owner)throw Error("Assign the target to a VP before recording outreach.");
  if(next.activities.some(e=>e["Event ID"]===action.id)){state=next;return;}
  next.activities.push({"Event ID":action.id,"Partner ID":r.ID,Partner:r.Name,"Recorded at":new Date().toISOString(),"Responsible VP":r.Owner,Type:action.type,Outcome:action.outcome,Output:action.output,"Next follow-up":action.nextDate,"Proof / documents":action.proof,Actor:r.Owner,Delivery:"Recorded"});
  if(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")r["Funnel Stage"]="CONTACTED";
  if(action.nextDate)r["Next follow-up"]=action.nextDate;
  localStorage.setItem(storageKey,JSON.stringify(next));state=next;
}
