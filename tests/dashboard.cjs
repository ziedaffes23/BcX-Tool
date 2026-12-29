// Run with jsdom 26 installed. Uses only simulated CRM records.
const {JSDOM}=require("jsdom"),fs=require("fs"),vm=require("vm"),assert=require("assert/strict");
const read=f=>fs.readFileSync("public/"+f,"utf8");
const dom=new JSDOM(read("index.html"),{runScripts:"outside-only",url:"https://test.invalid"});
const w=dom.window,ctx=dom.getInternalVMContext();
Object.assign(w,{BCX_LOCAL:true,scrollTo(){},matchMedia:q=>({matches:false}),TextEncoder,TextDecoder,structuredClone,AbortSignal});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
const run=s=>vm.runInContext(s,ctx);
for(const file of ["data.js","calendar.js","app.js","sheets4.js"])run(read(file));
(async()=>{
run(`live=true;member="Test VP";const sample={ID:"partner-test-001",Owner:member,Name:"Demo",Email:"test@example.org",Phone:"12345678",Department:"iGT","Funnel Stage":"LEAD","Next follow-up":today(),delegate:"self"};
state={member,role:"VP",senderEmail:"test@aiesec.net",team:{people:[{id:"self",name:"Demo member",role:"Member",vp:"self"}],self:"self",tasks:[]},partners:[sample],activities:[],targets:baseTargets,units:[{name:member,department:"iGT"}]};`);
for(const role of ["Admin","LCP","VP","Team leader","Member"]){
 run(`state.role="${role}";for(const phone of [true,false]){window.matchMedia=()=>({matches:phone}); for(const tab of [7,0,1,2,3,5,7])switchView(tab)}`);
 assert(w.document.querySelector(".home4"),role);
 assert(!w.document.querySelector(".home4").textContent.includes("undefined"));
 console.log(role,"overview, mobile and desktop render paths OK")
}
run(`state.role="VP";report4();detail(sample);edit(sample);`);
assert(w.document.querySelector("#more4"));
run(`$("more4").insertAdjacentHTML("beforeend",person4({Name:"John",Email:"john@example.org"}));const sampleEdit=merge4(sample,Object.fromEntries(new FormData($("form"))));`);
assert.equal(run("profile(sampleEdit).contacts[0].Name"),"John");
assert.equal(run("duplicate4([sampleEdit],{Name:'Other',Email:'john@example.org'}).Name"),"Demo");
run(`detail(sampleEdit);outreach(sample,"Cold call");`);
assert(w.document.querySelector('[name="time"]'));
run(`gmail={token:"test",email:state.senderEmail,until:Date.now()+50000};outreach(sample,"Email");$("form").elements.template4.selectedIndex=2;$("form").elements.template4.onchange();`);
assert(w.document.querySelector('[name="output"]').value.includes("international recruitment"));
run(`$("form").elements.template4.selectedIndex=5;$("form").elements.template4.onchange();`);
assert.equal(w.document.querySelector('[name="output"]').dir,"rtl");
run(`assign4();proposal4();`);
const preview=await run(`import4({name:"sample.csv",size:25,text:async()=>"Name,Phone\\nDemo,12345678\\nFresh,77889900"})`);
preview();assert(w.document.getElementById("form").textContent.includes("1 excluded"));
console.log("Contact editor, duplicate, templates, queue, assignment, library and import preview OK");
for(const phone of [true,false]){
 run(`window.matchMedia=()=>({matches:${phone}});state.role="Member";state.activities=[];state.partners=[sample,{...sample,ID:"blocked",Status:"DO NOT CONTACT"},{...sample,ID:"future","Next follow-up":offset6(1)}];start6()`);
 assert.equal(run('callable6().length'),1);
 assert.equal(w.document.querySelector('.dial6').getAttribute('href'),'tel:12345678');
 assert.equal(run('state.activities.length'),0);
 run(`document.querySelector('[data-action="pickOutcome"][data-id="No answer"]').click()`);
 assert.equal(run('$("form").elements.nextDate.value'),run("offset6(1)"));
 run('$("form").elements.output.value=""');
 await assert.rejects(run('submitAction({output:"Try later",outcome:"Call back"})'),/callback/);
 run('$("skip6").click()');
 assert(w.document.querySelector("#form").textContent.includes("Session complete"));
 run('state.role="Admin";tools6("health");');
 assert(w.document.querySelector('[name="term6"]'));
 run('state.activities=[{Actor:"Test VP",Delivery:"Recorded",Type:"Cold call","Partner ID":sample.ID,"Recorded at":new Date().toISOString()}];tools6("scores")');
 assert(w.document.querySelector("#scores6").textContent.includes("1 call"));
 run('state.partners=[sample];sample["Funnel Stage"]="CONTRACT_SIGNED";contract6(sample)');
 await assert.rejects(run('submitAction({start:"2027-08-01",end:"2027-07-01"})'),/Expiry/);
 run('sample.Notes=pack4({delivery6:{lead:"Demo",end:today()}});edit(sample)');
 assert.equal(run('profile(merge4(sample,Object.fromEntries(new FormData($("form"))))).delivery6.lead'),"Demo");
 run('tools6("delivery")');
 assert(w.document.querySelector("#form").textContent.includes("Expires"));
 run('sample["Funnel Stage"]="LEAD";sample.Notes="";$("dialog").close()');
}
console.log("PASS calling, callback validation, scorecards, handover and delivery");
run('state.photo="https://lh3.googleusercontent.com/a/test";switchView(7)');
assert(w.document.querySelector(".dayRole .self11+img"));
assert(w.document.querySelector("#connection .accountPhoto"));
run('state.photo="";render()');
assert(!w.document.querySelector(".self11, .accountPhoto"));
console.log("PASS personal avatar, department badge and fallback");
dom.window.close();
})().catch(e=>{console.error(e);process.exit(1)});

