const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const js=fs.readFileSync("public/app.js","utf8"),gs=fs.readFileSync("scripts/google-workbook.gs","utf8");
const bytes=Buffer.from("%PDF-1.4\n%\x80\xff\x00\n%%EOF","latin1");
let sent=[],log=[];
const ctx={Utilities:{base64Decode:data=>[...Buffer.from(data,"base64")],newBlob:(bytes,type,name)=>({bytes,type,name})},MailApp:{getRemainingDailyQuota:()=>5,sendEmail:m=>sent.push(m)},SpreadsheetApp:{flush(){}},readTable_:kind=>({kind,rows:kind==="partners"?[{ID:"abc",Owner:"Test",Email:"a@example.invalid"}]:log}),writeRow_:(t,i,row)=>{if(t.kind==="activities")log[i]=row},btoa,TextDecoder};
vm.createContext(ctx);
vm.runInContext(js.slice(js.indexOf("function pdfProblem"),js.indexOf("function outreach("))+gs.slice(gs.indexOf("function pdfBlob_"),gs.indexOf("// Store the stable")),ctx);
(async()=>{
 const attachment=await ctx.readPdf({name:"Example.pdf",size:bytes.length,arrayBuffer:async()=>bytes});
 const request={id:"test-pdf-12345",type:"Email",partnerId:"abc",subject:"Test",output:"Hi",to:"a@example.invalid",attachment};
 ctx.contact_(request,"Test");ctx.contact_(request,"Test");
 assert.equal(sent.length,1);
 const file=sent[0].attachments[0];
 assert.equal(file.name,attachment.name);assert.equal(file.type,"application/pdf");assert.deepEqual(Buffer.from(file.bytes),bytes);
 assert(log[0].Output.includes(file.name)&&!log[0].Output.includes(attachment.data));
 ctx.contact_({...request,id:"test-plain-123",attachment:undefined},"Test");
 assert(!sent[1].attachments);
 console.log("PASS PDF byte integrity, activity log, duplicate prevention and plain email");
})();
