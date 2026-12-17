const SPREADSHEET_ID = "1z1mDq9hf3hDdhuCxKNcwryuEYOFcAc2SnnJNbIslRlw";
const TABLES = {partners:{name:"BCX CRM Partners",headers:["ID","Name","Department","Owner","Funnel Stage","Priority","Status","Next follow-up","Email","Phone","City","Type","Field","Notes","Pain Points","Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason","Org ID","LC Name"]},targets:{name:"BCX CRM Targets",headers:["Department","Department owner","Signed target"]}};
function onOpen(){SpreadsheetApp.getUi().createMenu("BCX Connect").addItem("Open CRM","openWorkspace").addToUi();}
function doGet(){return HtmlService.createHtmlOutput(CRM_HTML).setTitle("BCX Connect").addMetaTag("viewport","width=device-width, initial-scale=1");}
function openWorkspace(){SpreadsheetApp.getUi().showModalDialog(doGet().setWidth(1200).setHeight(760),"BCX Connect");}
function readTable_(kind){
  const table=TABLES[kind], sheet=SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(table.name);
  const values=sheet.getRange(1,1,sheet.getLastRow(),table.headers.length).getDisplayValues();
  if(table.headers.some((h,i)=>values[0][i]!==h))throw Error("Restore the column headers in "+table.name);
  const rows=values.slice(1).map(row=>Object.fromEntries(table.headers.map((h,i)=>[h,row[i]])));
  return {sheet,rows,headers:table.headers};
}
function crmRead(){return {partners:readTable_("partners").rows,targets:readTable_("targets").rows};}
function crmSave(kind,original,next){
  if(!Object.prototype.hasOwnProperty.call(TABLES,kind))throw Error("Unknown table.");
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const {sheet,rows,headers}=readTable_(kind),key=headers[0],id=next[key];
    if(!id || (original && id!==original[key]))throw Error("Invalid record identifier.");
    if(kind==="partners"&&!String(next.Name||"").trim())throw Error("Partner name is required.");
    if(kind==="targets" && (!original || (next["Signed target"] && !/^\d+$/.test(next["Signed target"]))))throw Error("Invalid allocation.");
    const index=rows.findIndex(row=>row[key]===id), current=rows[index];
    if(!original&&current&&headers.every(h=>(current[h]||"")===(next[h]||"")))return;
    if((original&&!current)||(!original&&current))throw Error("Record changed. Refresh the workspace.");
    const changed=headers.filter(h=>!original||(next[h]||"")!==(original[h]||""));
    if(original && changed.some(h=>(current[h]||"")!==(original[h]||"")))throw Error("Another member edited this field. Reopen the record.");
    const row=current?index+2:sheet.getLastRow()+1;
    if(row>sheet.getMaxRows())sheet.insertRowAfter(sheet.getMaxRows());
    const merged=Object.assign({},current||{},Object.fromEntries(changed.map(h=>[h,String(next[h]||"")])));
    sheet.getRange(row,1,1,headers.length).setRichTextValues([headers.map(h=>SpreadsheetApp.newRichTextValue().setText(merged[h]||"").build())]);
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}
