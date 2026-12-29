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
 const api=fs.readFileSync("api/crm.js","utf8");
 Object.assign(ctx,{Buffer,AbortSignal,check:assert,fetch:async(url,o)=>{
   if(url.includes("userinfo"))return {ok:true,json:async()=>({hd:"aiesec.net",email_verified:true,email:"vp@aiesec.net"})};
   sent.push(o.body);return {ok:true};
 }});
 vm.runInContext(api.slice(api.indexOf("function mimeMail"),api.indexOf("async function operate")),ctx);
 const send=(email,req=request)=>ctx.personalMail({email},"fake",req,p=>ctx.contact_(p,"Test")||{saved:true});
 await assert.rejects(send("other@aiesec.net"));
 assert.throws(()=>ctx.contact_(request,"Test"));
 await send("vp@aiesec.net");await send("vp@aiesec.net");
 assert.equal(sent.length,1);
 assert(sent[0].includes("From: vp@aiesec.net\r\nReply-To: vp@aiesec.net"));
 assert(sent[0].includes(attachment.data)&&sent[0].includes('filename="Example.pdf"'));
 assert(log[0].Delivery==="Sent"&&!log[0].Output.includes(attachment.data));
 await send("vp@aiesec.net",{...request,id:"test-plain-123",attachment:undefined});
 assert(!sent[1].includes("application/pdf"));
 console.log("PASS sender identity, direct replies, PDF and duplicate prevention");
})();
