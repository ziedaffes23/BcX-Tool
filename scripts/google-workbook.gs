const SPREADSHEET_ID = "1z1mDq9hf3hDdhuCxKNcwryuEYOFcAc2SnnJNbIslRlw";
const MEMBERS = ["Adem Bahri","Abderrahmen Bouderbela","Fatma Guermazi"];
const TABLES = {
  partners:["BCX CRM Partners",["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"]],
  targets:["BCX CRM Targets",["Department","Department owner","Signed target"]],
  activities:["BCX Outreach Log",["Event ID","Partner ID","Partner","Recorded at","Responsible VP","Type","Outcome","Output","Next follow-up","Proof / documents","Actor","Delivery"]]
};
function onOpen(){SpreadsheetApp.getUi().createMenu("BCX Connect").addItem("Open outreach desk","openWorkspace_").addItem("Issue member access keys","issueKeys_").addToUi();}
function openWorkspace_(){SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(CRM_HTML).setWidth(1350).setHeight(820),"BCX Connect");}
function issueKeys_(){
  const ui=SpreadsheetApp.getUi();
  if(ui.alert("Issue new member keys?","Previously issued keys will expire. Give each VP only their own key.",ui.ButtonSet.YES_NO)!==ui.Button.YES)return;
  const keys=MEMBERS.map(member=>({member,key:Utilities.getUuid()+Utilities.getUuid()}));
  PropertiesService.getScriptProperties().setProperty("BCX_MEMBERS",JSON.stringify(Object.fromEntries(keys.map(x=>[digest_(x.key),x.member]))));
  ui.alert(keys.map(x=>x.member+"\n"+x.key).join("\n\n"));
}
function digest_(value){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value||"")));}
function doGet(){return HtmlService.createHtmlOutput(CRM_HTML).setTitle("BCX Connect").addMetaTag("viewport","width=device-width, initial-scale=1");}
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
  table.sheet.getRange(row,1,1,table.headers.length).setRichTextValues([table.headers.map(h=>SpreadsheetApp.newRichTextValue().setText(String(values[h]??"")).build())]);
}
function crmRequest(req){
  const keys=JSON.parse(PropertiesService.getScriptProperties().getProperty("BCX_MEMBERS")||"{}");
  const member=keys[digest_(req.key)];if(!member)throw Error("Enter a valid member key.");
  if(req.action==="read")return {member,partners:readTable_("partners").rows,targets:readTable_("targets").rows,activities:readTable_("activities").rows};
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    if(req.action==="save")save_(req);
    else if(req.action==="contact")contact_(req,member);
    else throw Error("Unknown action.");
    SpreadsheetApp.flush();return {saved:true};
  }finally{lock.releaseLock();}
}
function save_(req){
  if(!["partners","targets"].includes(req.kind))throw Error("Invalid table.");
  const t=readTable_(req.kind),next=req.next,before=req.original,key=t.headers[0];
  if(!next[key] || before&&next[key]!==before[key])throw Error("Missing or changed identifier.");
  const index=t.rows.findIndex(r=>r[key]===next[key]),old=t.rows[index];
  if(!before&&old&&t.headers.every(h=>(old[h]||"")===(next[h]||"")))return;
  if(Boolean(before)!==Boolean(old))throw Error("Record changed. Refresh and reopen it.");
  if(req.kind==="partners"){
    if(!String(next.Name||"").trim())throw Error("Enter a target name.");
    if(next.Owner&&!MEMBERS.includes(next.Owner)&&next.Owner!==old?.Owner)throw Error("Select a VP from the list.");
  }else if(!before || (next["Signed target"]!==""&&!/^\d+$/.test(next["Signed target"])))throw Error("Enter a whole-number target.");
  const merged=Object.assign({},old||{});
  for(const h of t.headers){
    if(before&&(before[h]||"")===(next[h]||""))continue;
    if(before&&(before[h]||"")!==(old[h]||""))throw Error("Another member edited this field. Refresh and reopen it.");
    merged[h]=String(next[h]||"");
  }
  writeRow_(t,index<0?t.rows.length:index,merged);
}
function contact_(req,member){
  const p=readTable_("partners"),r=p.rows.find(row=>row.ID===req.partnerId);
  if(!r||!r.Owner||r.Owner!==member)throw Error("Only the assigned VP can record outreach. Check the assignment.");
  const t=readTable_("activities"),existing=t.rows.find(x=>x["Event ID"]===req.id);
  if(existing){
    if(existing["Partner ID"]!==r.ID || existing["Responsible VP"]!==member)throw Error("Action ID mismatch.");
    if(existing.Delivery==="Pending"||existing.Delivery==="Check sent mail")throw Error("Check the sender’s sent mail before taking another action.");
    return;
  }
  if(!/^[\w-]{12,100}$/.test(req.id)||!["Cold call","Email","Meeting","Follow-up"].includes(req.type))throw Error("Invalid outreach action.");
  if(req.nextDate&&!/^\d{4}-\d{2}-\d{2}$/.test(req.nextDate))throw Error("Invalid follow-up date.");
  if(!String(req.output||"").trim())throw Error("Record the output or enter the email message.");
  const email=req.type==="Email",to=String(r.Email||"").trim();
  if(email){
    if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)||/^x@x\.x$/i.test(to)||to!==req.to||!String(req.subject||"").trim()||/[\r\n]/.test(req.subject))throw Error("Check the saved recipient and subject.");
    if(t.rows.some(x=>x["Partner ID"]===r.ID&&x.Type==="Email"&&["Pending","Check sent mail"].includes(x.Delivery)))throw Error("Resolve the previous pending delivery in the log before sending.");
    if(MailApp.getRemainingDailyQuota()<1)throw Error("The sender’s daily email quota has been reached.");
  }
  const event={"Event ID":req.id,"Partner ID":r.ID,Partner:r.Name,"Recorded at":new Date().toISOString(),"Responsible VP":member,Type:req.type,Outcome:email?"Email sent":req.outcome,Output:email?req.subject+"\n\n"+req.output:req.output,"Next follow-up":req.nextDate||"","Proof / documents":email?to:req.proof||"",Actor:member,Delivery:email?"Pending":"Recorded"};
  const index=t.rows.length;writeRow_(t,index,event);SpreadsheetApp.flush();
  if(email){
    try{MailApp.sendEmail({to,subject:req.subject,body:req.output,name:"AIESEC in Thyna · "+member});}
    catch(error){event.Delivery="Check sent mail";writeRow_(t,index,event);SpreadsheetApp.flush();throw Error("Delivery uncertain. Check sent mail before retrying.");}
    event.Delivery="Sent";writeRow_(t,index,event);SpreadsheetApp.flush();
  }
  if(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")r["Funnel Stage"]="CONTACTED";
  if(req.nextDate)r["Next follow-up"]=req.nextDate;
  writeRow_(p,p.rows.indexOf(r),r);
}
