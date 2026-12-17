const HEADERS = ["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"];
const TARGET_HEADERS = ["Department","Department owner","Signed target"];
const tabs = {partners:"BCX CRM Partners",targets:"BCX CRM Targets"};
const columns = {partners:HEADERS,targets:TARGET_HEADERS};
let fileMode = Boolean(window.BCX_LOCAL);
let state = {partners:[],targets:[]}, token = "";
const localKey = "bcx-thyna-27-28-local-v1";
function fromRows(rows, headers){
  if (!rows.length || headers.some((h,i)=>rows[0][i]!==h)) throw Error("CRM column headers changed. Restore the CRM headers before saving.");
  return rows.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,String(row[i]??"")]))); 
}
async function sheets(path,options={}){
  const res=await fetch("https://sheets.googleapis.com/v4/spreadsheets/"+BCX_CONFIG.sheetId+"/values"+path,{...options,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}});
  if(!res.ok){if(res.status===401)token="";throw Error(res.status===403?"Google denied access. Use a Google account with edit access to the workbook.":res.status===401?"Google access expired. Connect again.":"Google Sheets request failed ("+res.status+"). Refresh before retrying.");}
  return res.json();
}
function boundCall(method,...args){return new Promise((resolve,reject)=>google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[method](...args));}
async function loadState(){
  if(window.BCX_BOUND){state=await boundCall("crmRead");return;}
  if(fileMode){state=JSON.parse(localStorage.getItem(localKey)||"null")||structuredClone(window.BCX_LOCAL);return;}
  const ranges=Object.keys(tabs).map(k=>"ranges="+encodeURIComponent("'"+tabs[k]+"'!A1:"+ (k==="partners"?"W":"C"))).join("&");
  const result=await sheets(":batchGet?"+ranges);
  const [partners,targets]=result.valueRanges.map((r,i)=>fromRows(r.values||[],i?TARGET_HEADERS:HEADERS));
  state={partners,targets};
}
async function saveRecord(kind,original,next){
  if(window.BCX_BOUND){await boundCall("crmSave",kind,original,next);await loadState();return;}
  const keys=columns[kind],key=keys[0],id=next[key];
  await loadState();
  const index=state[kind].findIndex(r=>r[key]===id);
  const current=state[kind][index];
  if(!original && current && keys.every(h=>(current[h]||"")===(next[h]||"")))return;
  if((!original && current)||(original && !current))throw Error("The record changed. Close this form and refresh.");
  const changed=keys.filter(h=>!original || (next[h]||"")!==(original[h]||""));
  if(original && changed.some(h=>(current[h]||"")!==(original[h]||"")))throw Error("Another member edited this field. Close the form and reopen the record.");
  if(fileMode){
    if(current)Object.assign(current,Object.fromEntries(changed.map(h=>[h,next[h]])));else state[kind].push(next);
    localStorage.setItem(localKey,JSON.stringify(state));return;
  }
  const sheet="'"+tabs[kind]+"'";
  if(!current){
    await sheets("/"+encodeURIComponent(sheet+"!A:"+String.fromCharCode(64+keys.length))+":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",{method:"POST",body:JSON.stringify({values:[keys.map(h=>next[h]||"")]})});
  }else if(changed.length){
    const data=changed.map(h=>({range:sheet+"!"+String.fromCharCode(65+keys.indexOf(h))+(index+2),values:[[next[h]||""]]}));
    await sheets(":batchUpdate",{method:"POST",body:JSON.stringify({valueInputOption:"RAW",data})});
  }
  await loadState();
}
async function connectGoogle(){
  if(!BCX_CONFIG.clientId)throw Error("A Google OAuth web client ID is required for this website. See the project setup guide. The shared workbook is available below.");
  if(!window.google?.accounts?.oauth2){
    await new Promise((resolve,reject)=>{const tag=document.createElement("script");tag.src="https://accounts.google.com/gsi/client";tag.onload=resolve;tag.onerror=()=>reject(Error("Could not load Google sign-in."));document.head.append(tag);});
  }
  await new Promise((resolve,reject)=>google.accounts.oauth2.initTokenClient({client_id:BCX_CONFIG.clientId,scope:"https://www.googleapis.com/auth/spreadsheets",callback:r=>{if(!r.access_token)return reject(Error("Google authorization was not completed."));token=r.access_token;resolve();},error_callback:()=>reject(Error("Google sign-in was closed."))}).requestAccessToken());
  await loadState();
}
