const fs=require("fs"),assert=require("assert/strict"),vm=require("vm");
const js=fs.readFileSync("public/app.js","utf8"),api=fs.readFileSync("api/crm.js","utf8"),gs=fs.readFileSync("scripts/google-workbook.gs","utf8");
const blobs=new Map(),user={role:"Member",id:"sample"};
const ctx={crypto:require("crypto").webcrypto,require,Buffer,TextDecoder,btoa,Response,$:()=>null,check:assert,
 put:async(path,bytes,opts)=>{assert.equal(opts.access,"private");blobs.set(path,bytes)},
 get:async path=>({stream:blobs.get(path),blob:{etag:"tag"}}),del:async path=>blobs.delete(path),
 remote:async(action,p)=>{assert.equal(action,"pdfPart");assert(JSON.stringify(p).length<4200000);await ctx.pdfPart(user,p)},
 Utilities:{base64Decode:s=>Buffer.from(s,"base64"),newBlob:(bytes,type,name)=>({bytes,name,type})}};
vm.createContext(ctx);
vm.runInContext(js.slice(js.indexOf("function pdfProblem"),js.indexOf("function outreach("))+api.slice(api.indexOf("const pdfMax"),api.indexOf("async function operate("))+gs.slice(gs.indexOf("function pdfBlob_"),gs.indexOf("function contact_")),ctx);
(async()=>{
 const bytes=Buffer.alloc(25000000,32);bytes.write("%PDF-1.7");bytes.write("%%EOF",bytes.length-5);
 const file={size:bytes.length,name:"Proposal.pdf",arrayBuffer:async()=>bytes};
 const upload=await ctx.uploadPdf(file);
 assert.equal(blobs.size,9);
 await assert.rejects(ctx.collectPdf({id:"other"},upload));
 const data=await ctx.collectPdf(user,upload);
 assert.equal(blobs.size,0);
 const pdf=ctx.pdfBlob_({name:file.name,data});
 assert.equal(pdf.type,"application/pdf");assert(pdf.bytes.equals(bytes));
 await assert.rejects(ctx.uploadPdf({...file,size:25000001}));
 console.log("PASS 25 MB PDF reconstruction, user separation, cleanup and oversize rejection");
})();
