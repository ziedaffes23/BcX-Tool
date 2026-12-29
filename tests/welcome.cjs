const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const s=fs.readFileSync('scripts/google-workbook.gs','utf8');
const ctx={};vm.runInNewContext(s.slice(s.indexOf("function welcomeMail_")),ctx);
for(const role of ["Member","VP","Team leader","Viewer","LCP","Admin"]){
 const m=ctx.welcomeMail_({email:"test@aiesec.net",role,name:"<Zied> Affes",department:"BD&EwA"});
 assert(m.htmlBody.includes("&lt;Zied&gt;")&&m.htmlBody.includes("BD&amp;EwA")&&!m.htmlBody.includes("<Zied>"));
 assert(m.htmlBody.includes("https://bcx-connect-thyna.vercel.app/")&&m.body.includes("Sign in with Google")&&!m.subject.includes("[Test]"));
}
console.log("PASS role templates, escaping, sign-in, plain-text fallback");
