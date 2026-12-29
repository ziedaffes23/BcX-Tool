const SPREADSHEET_ID = "1z1mDq9hf3hDdhuCxKNcwryuEYOFcAc2SnnJNbIslRlw";
const MEMBERS = ["Adem Bahri","Abderrahmen Bouderbala","Fatma Guermazi"];
const TABLES = {
  partners:["BCX CRM Partners",["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"]],
  targets:["BCX CRM Targets",["Department","Department owner","Signed target"]],
  activities:["BCX Outreach Log",["Event ID","Partner ID","Partner","Recorded at","Responsible VP","Type","Outcome","Output","Next follow-up","Proof / documents","Actor","Delivery"]]
};
function onOpen(){SpreadsheetApp.getUi().createMenu("BcX Connect").addItem("Open BcX Connect","openWorkspace_").addItem("Issue member access keys","issueKeys_").addToUi();}
function openWorkspace_(){SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(CRM_HTML).setWidth(1350).setHeight(820),"BcX Connect");}
function issueKeys_(){
  const ui=SpreadsheetApp.getUi();
  if(ui.alert("Issue new member keys?","Previously issued keys will expire. Give each VP only their own key.",ui.ButtonSet.YES_NO)!==ui.Button.YES)return;
  const keys=MEMBERS.map(member=>({member,key:Utilities.getUuid()+Utilities.getUuid()}));
  PropertiesService.getScriptProperties().setProperty("BCX_MEMBERS",JSON.stringify(Object.fromEntries(keys.map(x=>[digest_(x.key),x.member]))));
  ui.alert(keys.map(x=>x.member+"\n"+x.key).join("\n\n"));
}
function digest_(value){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value||"")));}
function doGet(){return HtmlService.createHtmlOutput(CRM_HTML).setTitle("BcX Connect").addMetaTag("viewport","width=device-width, initial-scale=1");}
function doPost(e){
  try{return json_({data:crmRequest(JSON.parse(e.postData.contents))});}
  catch(error){return json_({error:error.message});}
}
function json_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function readTable_(kind){
  const [name,headers]=TABLES[kind],sheet=SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(name);
  if(!sheet)throw Error("Missing "+name);
  const data=sheet.getRange(1,1,sheet.getLastRow(),headers.length).getDisplayValues();
  if(headers.some((h,i)=>data[0][i]!==h))throw Error("Unexpected headers in "+name);
  return {sheet,headers,rows:data.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]])))};
}
function writeRow_(table,index,values){
  const row=index+2;
  if(row>table.sheet.getMaxRows())table.sheet.insertRowsAfter(table.sheet.getMaxRows(),row-table.sheet.getMaxRows());
  const cells=table.headers.map(h=>String(values[h]??""));
  table.sheet.getRange(row,1,1,table.headers.length).setNumberFormat("@").setValues([cells.map(safeText_)]);
  if(table.headers.includes("Phone"))writePhone_(table.sheet.getRange(row,table.headers.indexOf("Phone")+1),values.Phone);
}
function crmRequest(req){
  const keys=JSON.parse(PropertiesService.getScriptProperties().getProperty("BCX_MEMBERS")||"{}");
  const member=keys[digest_(req.key)];if(!member)throw Error("Enter a valid member key.");
  if(req.action==="welcome"){
    if(member!=="Zied Affes"||typeof req.email!=="string"||!/^[a-z0-9._+-]+@aiesec\.net$/.test(req.email))throw Error("Invalid welcome recipient.");
    MailApp.sendEmail(welcomeMail_(req));
    return {sent:true};
  }

  if(req.action==="read")return {member,partners:readTable_("partners").rows,targets:readTable_("targets").rows,activities:readTable_("activities").rows};
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    if(req.action==="save"){
      save_(req,member==="Zied Affes"&&req.approvedOwner===req.next.Owner);
      if(req.kind==="partners")syncPartner_(req.next.ID);
    }
    else if(req.action==="contact"){
      const officerName=member==="Zied Affes"&&req.officer?req.officer:member;
      const stage=contact_(req,officerName);if(stage)return stage;
      syncPartner_(req.partnerId);
    }
    else throw Error("Unknown action.");
    SpreadsheetApp.flush();return {saved:true};
  }finally{lock.releaseLock();}
}
function save_(req,approved){
  if(!["partners","targets"].includes(req.kind))throw Error("Invalid table.");
  const t=readTable_(req.kind),next=req.next,before=req.original,key=t.headers[0];
  if(!next[key] || before&&next[key]!==before[key])throw Error("Missing or changed identifier.");
  const index=t.rows.findIndex(r=>r[key]===next[key]),old=t.rows[index];
  if(!before&&old&&t.headers.every(h=>(old[h]||"")===(next[h]||"")))return;
  if(Boolean(before)!==Boolean(old))throw Error("Record changed. Refresh and reopen it.");
  if(req.kind==="partners"){
    if(!String(next.Name||"").trim())throw Error("Enter a target name.");
    if(next.Owner&&!approved&&!MEMBERS.includes(next.Owner)&&next.Owner!==old?.Owner)throw Error("Select a VP from the list.");
  }else if(!before || (next["Signed target"]!==""&&!/^\d+$/.test(next["Signed target"])))throw Error("Enter a whole-number target.");
  const merged=Object.assign({},old||{});
  for(const h of t.headers){
    if(before&&(before[h]||"")===(next[h]||""))continue;
    if(before&&(before[h]||"")!==(old[h]||"")&&(next[h]||"")!==(old[h]||""))throw Error("Another member edited this field. Refresh and reopen it.");
    merged[h]=String(next[h]||"");
  }
  if(req.kind==="partners"&&duplicate4(t.rows,merged,old))throw Error("Name, email or phone already exists. Ask IM to review ownership.");
  writeRow_(t,index<0?t.rows.length:index,merged);
}
function pdfBlob_(pdf){
  if(!pdf||typeof pdf.name!=="string"||!/^.{1,116}[.]pdf$/i.test(pdf.name)||/[\\/\x00-\x1f\x7f]/.test(pdf.name)||typeof pdf.data!=="string"||pdf.data.length>33333336||!pdf.data.startsWith("JVBERi0"))throw Error("Invalid PDF attachment.");
  const bytes=Utilities.base64Decode(pdf.data);
  if(bytes.length>25000000||!String.fromCharCode.apply(null,bytes.slice(-1024)).includes("%%EOF"))throw Error("Invalid or incomplete PDF.");
  return Utilities.newBlob(bytes,"application/pdf",pdf.name);
}
function profile(r){
 const pieces=String(r.Notes||"").split("\n[BCX4] ");
 let meta={};
 if(pieces.length>1){try{meta=JSON.parse(pieces.pop())||{}}catch{throw Error("Invalid contact data. Ask IM to check the notes.")}}
 return {...meta,contacts:Array.isArray(meta.contacts)?meta.contacts:[],notes:pieces.join("\n[BCX4] ")};
}
function pack4(meta){
 const {notes,...data}=meta;
 return (notes||"")+"\n[BCX4] "+JSON.stringify(data);
}
function blocked(r){return r.Status==="DO NOT CONTACT"}
function keys4(r){
 const keys=["n:"+String(r.Name||"").normalize("NFD").toLowerCase().replace(/[\u0300-\u036f\s.,'-]/g,"")];
 for(const c of [r,...profile(r).contacts]){
 const e=String(c.Email||"").trim().toLowerCase(),p=String(c.Phone||"").replace(/\D/g,"").replace(/^(?:00)?216(?=\d{8}$)/,"");
 if(e&&e!=="x@x.x")keys.push("e:"+e);
 if(p.length>=8)keys.push("p:"+p);
 }
 return keys.filter(x=>x.length>2);
}
function duplicate4(rows,r,old){
 const prev=new Set(old?keys4(old):[]),delta=keys4(r).filter(k=>!prev.has(k));
 return delta.length&&rows.find(x=>x.ID!==r.ID&&keys4(x).some(k=>delta.includes(k)));
}

function contact_(req,member){
  const p=readTable_("partners"),r=p.rows.find(row=>row.ID===req.partnerId);
  if(!r||!r.Owner||r.Owner!==member)throw Error("Only the assigned VP can record outreach. Check the assignment.");
  const t=readTable_("activities"),existing=t.rows.find(x=>x["Event ID"]===req.id);
  if(blocked(r)&&!["complete","failed"].includes(req.phase))throw Error("Do not contact this partner.");
  if(req.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(req.time))throw Error("Invalid callback time.");
  const sending=req.type==="Email";
  if(sending){
    if(!["reserve","complete","failed"].includes(req.phase)||!/^[-a-z0-9._+]+@aiesec[.]net$/i.test(req.sender))throw Error("Reconnect Gmail to send.");
    if(req.phase!=="reserve"&&(!existing||existing.Type!=="Email"||existing.Delivery!=="Pending"||existing["Partner ID"]!==r.ID||existing["Responsible VP"]!==member||existing["Proof / documents"]!==req.to||!existing.Output.startsWith("From: "+req.sender+"\n")))throw Error("Missing email reservation.");
    if(req.phase==="failed"){
      writeRow_(t,t.rows.indexOf(existing),{...existing,Delivery:"Failed",Outcome:"Email rejected"});SpreadsheetApp.flush();return {failed:true};
    }
  }
  if(existing&&(!sending||req.phase==="reserve")){
    if(sending&&existing.Delivery!=="Sent")throw Error("Check Gmail Sent before retrying. Reopen the partner for a new message.");
    if(existing["Partner ID"]!==r.ID || existing["Responsible VP"]!==member)throw Error("Action ID mismatch.");
    if(existing.Delivery==="Pending"||existing.Delivery==="Check sent mail")throw Error("Check the sender’s sent mail before taking another action.");
    return;
  }
  if(!/^[\w-]{12,100}$/.test(req.id)||!["Cold call","Email","Meeting","Physical Meeting","Virtual Meeting","Follow-up"].includes(req.type))throw Error("Invalid outreach action.");
  if(req.nextDate&&!/^\d{4}-\d{2}-\d{2}$/.test(req.nextDate))throw Error("Invalid follow-up date.");
  if(!String(req.output||"").trim())throw Error("Record the output or enter the email message.");
  const email=req.type==="Email",to=String(req.to||"").trim();
  if(email){
    if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)||/^x@x\.x$/i.test(to)||![r,...profile(r).contacts].some(c=>String(c.Email||"").trim()===to)||to!==req.to||!String(req.subject||"").trim()||/[\r\n]/.test(req.subject))throw Error("Check the saved recipient and subject.");
    if(t.rows.some(x=>x!==existing&&x["Partner ID"]===r.ID&&x.Type==="Email"&&["Pending","Check sent mail"].includes(x.Delivery)))throw Error("Resolve the previous pending delivery in the log before sending.");
  }
  const attachment=email&&req.attachment;
  const event={"Event ID":req.id,"Partner ID":r.ID,Partner:r.Name,"Recorded at":new Date().toISOString(),"Responsible VP":member,Type:req.type,Outcome:email?(existing?"Email sent":"Sending"):req.outcome,Output:email?"From: "+req.sender+"\n"+req.subject+(attachment?"\nPDF: "+req.attachment.name:"")+"\n\n"+req.output:req.output,"Next follow-up":req.nextDate||"","Proof / documents":email?to:req.proof||"",Actor:member,Delivery:email?"Pending":"Recorded"};
  if(email&&existing)event.Delivery="Sent";
  writeRow_(t,existing?t.rows.indexOf(existing):t.rows.length,event);SpreadsheetApp.flush();
  if(email&&!existing)return {ready:true};
  if(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")r["Funnel Stage"]="CONTACTED";
  if(req.nextDate){
    r["Next follow-up"]=req.nextDate;
    r.Notes=pack4({...profile(r),time:req.time||""});
  }
  writeRow_(p,p.rows.indexOf(r),r);
}

// Store the stable CRM identifier as a cell note so the template keeps its original columns.
function mirrorRow_(sheet,nameColumn,width,id){
  const count=sheet.getMaxRows()-3;
  const range=sheet.getRange(4,1,count,width);
  const notes=sheet.getRange(4,nameColumn,count,1).getNotes();
  const marker="BCX partner "+id;
  const found=notes.findIndex(row=>row[0]===marker);
  if(found>=0)return found+4;
  const rows=range.getDisplayValues(),formulas=range.getFormulas();
  let last=-1;
  rows.forEach((row,i)=>{if(row[nameColumn-1]||notes[i][0])last=i;});
  let index=rows.findIndex((row,i)=>i>last && !formulas[i].slice(nameColumn===3?1:0).some(Boolean) && row.every((cell,j)=>{
    if(nameColumn===3)return j===0||!cell||(j===8&&cell==="FALSE");
    return !cell||([2,4,8,14].includes(j)&&cell==="FALSE")||([3,12].includes(j)&&cell==="Link");
  }));
  if(index<0){
    sheet.insertRowsAfter(sheet.getMaxRows(),1);
    index=count;
    const target=sheet.getRange(index+4,1,1,width);
    const template=sheet.getRange(4,1,1,width);
    template.copyTo(target,SpreadsheetApp.CopyPasteType.PASTE_FORMAT,false);
    target.setDataValidations(template.getDataValidations());
  }
  sheet.getRange(index+4,nameColumn).setNote(marker);
  return index+4;
}
function writePhone_(cell,value){
  const phone=String(value||"").trim();
  if(/^[+]?[0-9 ()/.-]+$/.test(phone)){
    // Keep international prefixes and leading zeros independent of spreadsheet locale.
    cell.setNumberFormat("General").setFormula('="'+phone+'"');
  }else{
    cell.setNumberFormat("@").setValue(safeText_(phone));
  }
}
function safeText_(text){
  const s=String(text||"");
  return /^[=+\-@]/.test(s)?"'"+s:s;
}
// Extend only this mirrored row, after CRM authorization and owner checks.
function allowMirrorValue_(cell,value){
  if(!value)return;
  const rule=cell.getDataValidation();
  if(!rule||rule.getCriteriaType()!==SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST)return;
  const choices=rule.getCriteriaValues()[0];
  if(!choices.includes(value)){
    cell.setDataValidation(rule.copy().requireValueInList(choices.concat([value]),true).build());
  }
}
function syncPartner_(id){
  const p=readTable_("partners").rows.find(r=>r.ID===id);
  if(!p)throw Error("Partner unavailable for synchronization.");
  const book=SpreadsheetApp.openById(SPREADSHEET_ID);
  const log=readTable_("activities").rows.filter(e=>e["Partner ID"]===id&&["Sent","Recorded"].includes(e.Delivery));
  const targets=book.getSheetByName("Partner Target");
  const at=mirrorRow_(targets,3,10,id);
  const owner=p.Owner==="Abderrahmen Bouderbela"?"Abderrahmen Bouderbala":p.Owner;
  const fields=["Languages","Marketing","IT","Healthcare","Finance ","Business","Environmental","Others","Architecture ","Travel","Insurance ","coworking space","training space"];
  const field=fields.find(f=>f.trim()===p.Field.trim())||(p.Field?"Others":"");
  const first=log[0];
  const number=targets.getRange(at,1);
  if(number.isBlank())number.setValue(at-3);

  allowMirrorValue_(targets.getRange(at,2),owner);
  targets.getRange(at,2,1,9).setValues([[owner,safeText_(p.Name),safeText_(p.Email),"",safeText_(p.City),field,safeText_(p["Pain Points"]),!!first,first?new Date(first["Recorded at"]):""]]);
  writePhone_(targets.getRange(at,5),p.Phone);
  if(!first)return;
  const funnel=book.getSheetByName("Partner Sales Funnel");
  const row=mirrorRow_(funnel,2,20,id);
  const calls=log.filter(e=>e.Type==="Cold call");
  const mail=log.filter(e=>e.Type==="Email").pop();
  const touches=log.filter(e=>!["Cold call","Email"].includes(e.Type));
  const recent=log[log.length-1];
  const stages={CONNECTED:"Connected",INTERESTED:"Interested",FIRST_MEETING:"Meeting booked",MET:"Meeting completed",CONTACTED:"Contact attempted",PROPOSAL:"Proposal Sent ",NEGOTIATION:"Proposal Sent ",CONTRACT_SIGNED:"Contract Signed",LOST:"Rejected"};
  const status=stages[p["Funnel Stage"]]||"Lead";
  const output=e=>[e.Outcome,e.Output].filter(Boolean).join(" · ");
  const callLines=calls.map(e=>Utilities.formatDate(new Date(e["Recorded at"]),"Africa/Tunis","dd/MM/yyyy HH:mm")+" · "+output(e));
  const values=[owner,safeText_(p.Name),!!mail,mail?safeText_(mail["Proof / documents"]+" · "+mail["Recorded at"]+" · "+mail["Event ID"]):"",calls.length>0,calls.length?new Date(calls[calls.length-1]["Recorded at"]):"",safeText_(callLines.join("\n").slice(-49000)),status];
  for(let i=0;i<2;i++){
    const e=touches[i];
    const type=e&&["Physical Meeting","Virtual Meeting"].includes(e.Type)?e.Type:"";
    const text=e?(type?"":e.Type+" · ")+output(e):"";
    values.push(!!e,type,e?new Date(e["Recorded at"]):"",safeText_(text));
    if(i===0)values.push(e?safeText_(e["Proof / documents"]):"",e&&status!=="Lead"?status:"");
  }
  values.push(status.trim(),new Date(recent["Recorded at"]));
  // R is labelled Output, but the template applies a status-only validation there.
  const outputCell=funnel.getRange(row,18);
  if(outputCell.getDataValidation()?.getCriteriaType()===SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST){
    outputCell.clearDataValidations();
  }
  for(const col of [1,8,13,19])allowMirrorValue_(funnel.getRange(row,col),values[col-1]);
  funnel.getRange(row,1,1,20).setValues([values]);
  for(const col of [6,11,17])funnel.getRange(row,col).setNumberFormat("dd/MM/yyyy");
  funnel.getRange(row,18).setNote(touches[1]?.["Proof / documents"]||"");
  funnel.getRange(row,19).setNote("Latest outcome: "+recent.Outcome+"\nNext follow-up: "+(p["Next follow-up"]||"—"));
}

function welcomeMail_(req){
 const url="https://bcx-connect-thyna.vercel.app/";
 const safe=s=>String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 const first=String(req.name||"").trim().split(/\s+/)[0].slice(0,45);
 const roles={
   Member:["Member","Open My targets to see your assigned partners. After each call, log the outcome and set your next follow-up."],
   "Team leader":["Team leader","Open Members to review your team’s workload, then check which partners need a follow-up."],
   VP:["LCVP","Open your department overview to review the pipeline and see which partners need an owner."],
   LCP:["LCP","Open Overview to compare department progress and see where your VPs need support."],
   Viewer:["Read-only access","Open your dashboard to review progress across the departments shared with you."],
   Admin:["LCVP IM","Open the LC control center to review access and team performance."]
 };
 const role=Object.prototype.hasOwnProperty.call(roles,req.role)?roles[req.role]:["Team access","Open your dashboard to see the tools available to you."];
 const unit=["iGV","iGT","BD&EwA"].includes(req.department)?req.department:"";
 const logo=({"iGV":"igv.png","iGT":"igt.png","BD&EwA":"bd.jpg"})[unit];
 const label=role[0]+" · "+(unit||"LC Thyna");
 const title="Welcome"+(first?", "+first:"")+"!";
 const body=title+"\n\nYour BcX Connect workspace is ready.\n"+label+"\n\n"+url+"\nSelect Sign in with Google and choose "+req.email+". No separate password is needed.\n\n"+role[1]+"\n\nNeed help or received this by mistake? Contact affes.zied@aiesec.net.\nZied Affes · LCVP IM\nAIESEC in Thyna";
 const htmlBody=`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><style>@media(max-width:520px){.pad{padding:24px 20px!important}.outer{padding:12px 6px!important}.title{font-size:32px!important;line-height:38px!important}.go{display:block!important}}</style></head>
<body style="margin:0;background:#eef1f6;font-family:Arial,sans-serif;color:#202637">
<div style="display:none;max-height:0;overflow:hidden">Your ${safe(label)} workspace is ready. Sign in with your AIESEC account.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef1f6"><tr><td class="outer" align="center" style="padding:30px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:22px;overflow:hidden">
<tr><td bgcolor="#192033" class="pad" style="padding:32px 36px;color:#fff;background:linear-gradient(120deg,#192033 40%,#542338);border-radius:22px 22px 0 0">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="46"><img alt="" width="36" height="36" src="${url}icon192.png" style="display:block;border-radius:10px"></td><td style="color:#fff;font-size:19px;font-weight:bold">BcX Connect</td><td align="right" style="font-size:12px;color:#e2e5ef">AIESEC in Thyna</td></tr></table>
<h1 class="title" style="font-size:40px;line-height:46px;letter-spacing:-1.4px;margin:32px 0 8px;color:white;overflow-wrap:anywhere">${safe(title)}</h1>
<p style="font-size:17px;line-height:25px;color:#efeaf1;margin:0">Your partnership workspace is ready.</p></td></tr>
<tr><td class="pad" style="padding:30px 36px;background:#ffffff;color:#202637">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f5fa;border-radius:14px"><tr>${logo?'<td width="42" style="padding:16px 0 16px 16px"><img width="40" height="40" src="'+url+logo+'" alt="" style="display:block;border-radius:10px"></td>':""}<td style="padding:16px;font-size:17px;color:#192033"><b>${safe(label)}</b><div style="font-size:14px;line-height:22px;color:#526078;word-break:break-all">${safe(req.email)}</div></td></tr></table>
<p style="font-size:16px;line-height:25px;margin:24px 0 18px">Select <b>Sign in with Google</b> and choose the AIESEC account above. You won’t need a separate password.</p>
<a class="go" href="${url}" style="display:block;border-radius:13px;background:#d61930;color:#fff;text-align:center;font-size:17px;font-weight:bold;line-height:24px;text-decoration:none;padding:15px 12px">Open BcX Connect &nbsp;→</a>
<h2 style="font-size:18px;margin:28px 0 6px">Your first step</h2><p style="font-size:16px;line-height:25px;margin:0;color:#465269">${safe(role[1])}</p>
</td></tr>
<tr><td class="pad" bgcolor="#f9fafc" style="padding:22px 36px;border-top:1px solid #e8ecf2;border-radius:0 0 22px 22px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="66"><img src="${url}im.png" width="54" height="54" alt="IM" style="display:block;border-radius:12px"></td><td style="color:#202637;font-size:14px;line-height:21px"><b>Zied Affes · LCVP IM</b><br>Information Management | AIESEC in Thyna</td></tr></table>
<p style="font-size:13px;line-height:20px;color:#526078;margin:16px 0 0">Need help or received this by mistake?<br><a style="color:#a51c31" href="mailto:affes.zied@aiesec.net">affes.zied@aiesec.net</a></p></td></tr></table></td></tr></table></body></html>`;
 return {to:req.email,name:"BcX Connect · AIESEC in Thyna",replyTo:"affes.zied@aiesec.net",subject:(req.preview===true?"[Test] ":"")+"Welcome to BcX Connect | AIESEC in Thyna",body,htmlBody};
}
