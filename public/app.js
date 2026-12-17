const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STAGES={LEAD:"Lead",CONTACTED:"Contacted",FIRST_MEETING:"First meeting",PROPOSAL:"Proposal",NEGOTIATION:"Negotiation",CONTRACT_SIGNED:"Contract signed",LOST:"Lost"};
const stageLabel=k=>STAGES[k]||k||"Unspecified";
const signed=r=>r["Funnel Stage"]==="CONTRACT_SIGNED";
const named=r=>Boolean(r.ID);
const targetSet=t=>t["Signed target"]!=="" && t["Signed target"]!=null && Number.isFinite(+t["Signed target"]) && +t["Signed target"]>=0;
const rate=(n,d)=>d?(100*n/d).toLocaleString(undefined,{maximumFractionDigits:1})+"%":"—";
const stageBadge=r=>'<span class="pill '+(signed(r)?"green":r["Funnel Stage"]==="FIRST_MEETING"?"amber":"")+'">'+esc(stageLabel(r["Funnel Stage"]))+'</span>';
const departmentOwner=d=>state.targets.find(t=>t.Department===d)?.["Department owner"]||"";
const due=r=>r["Next follow-up"] && !signed(r) && r["Funnel Stage"]!=="LOST" && r.Status!=="ARCHIVED";
const today=()=>new Date().toLocaleDateString("sv-SE");
const workbook="https://docs.google.com/spreadsheets/d/"+BCX_CONFIG.sheetId+"/edit#gid=19502341";
let view="Overview",page=0,search="",department="",stage="",ready=false,activeForm=null;
function metric(label,value,note){return '<article class="metric"><span class="cap">'+label+'</span><strong>'+esc(value)+'</strong><span class="sub">'+esc(note)+'</span></article>';}
function progress(value){return '<div class="bar"><i style="width:'+Math.max(0,Math.min(100,value||0))+'%"></i></div>';}
function summary(t){
 const assigned=state.partners.filter(r=>r.Department===t.Department),won=assigned.filter(signed).length,goal=Number(t["Signed target"]);
 return {won,goal,count:assigned.length,ratio:targetSet(t)?rate(won,goal):"Unset",gap:targetSet(t)?Math.max(0,goal-won):null};
}
function overview(){
 const rows=state.partners.filter(named),won=rows.filter(signed).length,up=rows.filter(due),targets=state.targets.filter(t=>t.Department),allSet=targets.length&&targets.every(targetSet),goal=targets.reduce((n,t)=>n+(+t["Signed target"]||0),0);
 const groups=Object.keys(STAGES).filter(k=>k!=="LOST"||rows.some(r=>r["Funnel Stage"]===k));
 if(rows.some(r=>!r["Funnel Stage"]))groups.push("");
 return '<div class="stats">'+metric("TOTAL PARTNERS",rows.length,"In the partner directory")+metric("SIGNED PARTNERS",won,rate(won,rows.length)+" conversion rate")+metric("TERM TARGET",allSet?goal:"Unset",allSet?rate(won,goal)+" achieved":targets.filter(targetSet).length+" of "+targets.length+" allocations set")+metric("FOLLOW-UPS",up.length,up.filter(r=>r["Next follow-up"]<=today()).length+" due by today")+'</div><div class="grid"><section class="panel"><div class="cardhead"><div><h2>Sales pipeline</h2><p class="sub">Partners by current stage</p></div><button class="flat" data-go="Partners">View partners ↗</button></div>'+groups.map(k=>{const n=rows.filter(r=>(r["Funnel Stage"]||"")===k).length;return '<div class="barrow"><span>'+esc(stageLabel(k))+'</span>'+progress(n*100/Math.max(1,rows.length))+'<b>'+n+'</b></div>';}).join("")+'</section><section class="panel"><div class="cardhead"><div><h2>Department ownership</h2><p class="sub">Signed partnerships and term allocations</p></div><button class="flat" data-go="Targets">Manage ↗</button></div>'+targets.map(t=>{const s=summary(t);return '<div class="dept"><div class="line"><strong>'+esc(t.Department)+'</strong><span class="pill">'+s.won+' signed</span></div><div class="line sub"><span>'+esc(t["Department owner"]||"Unassigned")+'</span><span>'+ (targetSet(t)?"Target "+s.goal:"Target unset")+'</span></div></div>';}).join("")+'</section></div><section class="panel"><div class="cardhead"><div><h2>Partner directory</h2><p class="sub">First five partners in the register</p></div><button class="flat" data-go="Partners">View all ↗</button></div>'+table(rows.slice(0,5))+'</section>';
}
function table(rows){return rows.length?'<div class="tablewrap"><table><thead><tr>'+["Partner","Department","Stage","Responsible member","Next follow-up"].map(h=>'<th>'+h.toUpperCase()+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr><td><button class="name" data-partner="'+esc(r.ID)+'">'+esc(r.Name||"Unnamed partner")+'</button><small>'+esc([r.City,r.Field].filter(Boolean).join(" · "))+'</small></td><td>'+esc(r.Department||"Unassigned")+'</td><td>'+stageBadge(r)+'</td><td>'+esc(r.Owner||departmentOwner(r.Department)||"Unassigned")+'</td><td>'+esc(r["Next follow-up"]||"—")+'</td></tr>').join("")+'</tbody></table></div>':'<p class="empty">No partners match this view.</p>';}
function options(list,value){return list.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?"selected":"")+'>'+esc(l)+'</option>').join("");}
function directory(){
 let rows=state.partners.filter(named);
 if(view==="Follow-ups")rows=rows.filter(due).sort((a,b)=>a["Next follow-up"].localeCompare(b["Next follow-up"]));
 rows=rows.filter(r=>(!department||(r.Department||"Unassigned")===department)&&(!stage||(r["Funnel Stage"]||"Unspecified")===stage)&&[r.Name,r.Owner,departmentOwner(r.Department),r.City,r.Email].join(" ").toLowerCase().includes(search.toLowerCase()));
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/20)-1));
 return '<section class="panel"><div class="cardhead"><div><h2>'+esc(view)+'</h2><p class="sub">'+(view==="Follow-ups"?"Scheduled outreach, earliest dates first":"Search and update partner records")+'</p></div></div><div class="filters"><input aria-label="Search partners" id="search" placeholder="Search partners, owners or cities" value="'+esc(search)+'"><select aria-label="Filter department" id="department">'+options([["","All departments"],...Array.from(new Set([...state.targets.map(t=>t.Department),"Unassigned"])).filter(Boolean).map(x=>[x,x])],department)+'</select><select aria-label="Filter stage" id="stage">'+options([["","All stages"],...Object.entries(STAGES),["Unspecified","Unspecified"]],stage)+'</select></div>'+table(rows.slice(page*20,page*20+20))+'<div class="foot"><span class="sub">'+(rows.length?(page*20+1)+"–"+Math.min(rows.length,page*20+20)+" of ":"")+rows.length+' partners</span><div><button data-page="-1" '+(!page?"disabled":"")+'>Previous</button> <button data-page="1" '+((page+1)*20>=rows.length?"disabled":"")+'>Next</button></div></div></section>';
}
function targetsView(){
 return '<h2>Department targets</h2><p class="sub">Each allocation counts signed partnerships for term 27.28. The overall target is their sum.</p><div class="deptgrid">'+state.targets.filter(t=>t.Department).map(t=>{const s=summary(t);return '<article class="panel"><p class="cap">DEPARTMENT</p><h2>'+esc(t.Department)+'</h2><p>'+esc(t["Department owner"]||"Unassigned")+'</p><div class="targetnum"><b class="big">'+s.won+'</b> / '+(targetSet(t)?s.goal:"unset")+' signed</div>'+progress(s.goal?s.won*100/s.goal:0)+'<p class="sub">'+(targetSet(t)?s.ratio+' achieved · '+s.gap+' remaining':"Awaiting allocation")+'</p><p class="sub">'+s.count+' partners · '+rate(s.won,s.count)+' conversion</p><button data-target="'+esc(t.Department)+'">Edit allocation</button></article>';}).join("")+'</div>';
}
function render(){
 $("mode").textContent=fileMode?"Local workspace":ready?"Google Sheets connected":"Member workspace";
 $("add").hidden=!ready;$("connect").hidden=Boolean(window.BCX_LOCAL);
 $("connect").textContent=ready&&!fileMode?"Refresh sheet":"Connect Google";
 document.querySelectorAll("nav button").forEach(b=>{b.classList.toggle("selected",b.dataset.view===view);b.disabled=!ready;});
 $("content").innerHTML=!ready?'<section class="panel signin"><p class="cap">MEMBER ACCESS</p><h2>Open the team workspace</h2><p>Connect with a Google account that has access to the LC Thyna workbook to view partners, follow-ups and department performance.</p><button class="primary" data-login>Connect Google</button> <a href="'+workbook+'" target="_blank" rel="noopener">Open workbook ↗</a><hr><h3>Work on this device</h3><p>Open a partner CSV to use the CRM privately in this browser. Local edits stay on this device.</p><input id="csvUpload" aria-label="Open partner CSV" type="file" accept=".csv,text/csv"></section>':view==="Overview"?overview():view==="Targets"?targetsView():directory();
}
function changeView(v){view=v;page=0;search=department=stage="";render();}
function field(h,value,list,type="text"){
 const val=value??"",name=esc(h);let control;
 if(list)control='<select name="'+name+'">'+options([["","Unassigned"],...list,...(val&&!list.some(x=>x[0]===val)?[[val,val]]:[])],val)+'</select>';
 else if(h==="Notes")control='<textarea rows="3" name="'+name+'">'+esc(val)+'</textarea>';
 else control='<input name="'+name+'" value="'+esc(val)+'" type="'+type+'" '+(h==="Name"?"required":"")+(type==="number"?' min="0" step="1"':"")+'>';
 return '<label>'+name+control+'</label>';
}
function editForm(kind,record){
 const original=record?{...record}:null;
 const r=record||{ID:crypto.randomUUID(),Status:"ACTIVE",Priority:"MEDIUM","Funnel Stage":"LEAD"};
 activeForm={kind,original,r};
 const lists={Department:state.targets.filter(t=>t.Department).map(t=>[t.Department,t.Department]),"Funnel Stage":Object.entries(STAGES),Priority:["LOW","MEDIUM","HIGH"].map(x=>[x,x]),Status:["ACTIVE","PAUSED","ARCHIVED"].map(x=>[x,x])};
 const main=["Name","Department","Owner","Funnel Stage","Status","Priority","Next follow-up","Email","Phone","City","Field","Notes"];
 const body=kind==="targets"?field("Department owner",r["Department owner"])+field("Signed target",r["Signed target"],null,"number"):main.map(h=>field(h,r[h],lists[h],h==="Next follow-up"?"date":"text")).join("");
 const extra=kind==="partners"?'<details><summary>Additional partner details</summary><div class="fields">'+HEADERS.filter(h=>h!=="ID"&&!main.includes(h)).map(h=>field(h,r[h])).join("")+'</div></details>':"";
 $("edit").innerHTML='<p class="cap">'+(kind==="targets"?"TARGET ALLOCATION":"PARTNER RECORD")+'</p><h2>'+esc(kind==="targets"?r.Department:r.Name||"Add partner")+'</h2><div class="fields">'+body+'</div>'+extra+'<p role="alert" id="formError"></p><div class="foot"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Save changes</button></div>';
 $("dialog").showModal();
}
$("edit").onsubmit=async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{const {kind,original,r}=activeForm;const next={...r,...Object.fromEntries(new FormData(e.target))};if(kind==="partners"&&!next.Name.trim())throw Error("Enter a partner name.");await saveRecord(kind,original,next);$("dialog").close();$("notice").textContent=fileMode?"Saved on this device.":"Saved to Google Sheets.";render();}
 catch(err){$("formError").textContent=err.message;}finally{btn.disabled=false;}
};
async function connect(){try{if(token||window.BCX_BOUND)await loadState();else {await connectGoogle();fileMode=false;await loadState();}ready=true;$("notice").textContent="";}catch(e){$("notice").textContent=e.message;ready=ready&&(fileMode||Boolean(token)||Boolean(window.BCX_BOUND));}render();}
$("connect").onclick=connect;$("add").onclick=()=>editForm("partners");
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
 if("login" in d)connect();else if(d.go||d.view)changeView(d.go||d.view);else if(d.partner)editForm("partners",state.partners.find(r=>r.ID===d.partner));else if(d.target)editForm("targets",state.targets.find(r=>r.Department===d.target));else if(d.page){page+=Number(d.page);render();}else if("close" in d)$("dialog").close();
});
document.addEventListener("input",e=>{if(e.target.id==="search"){search=e.target.value;page=0;const pos=e.target.selectionStart;render();$("search").focus();$("search").setSelectionRange(pos,pos);}});
document.addEventListener("change",e=>{if(e.target.id==="department"||e.target.id==="stage"){if(e.target.id==="department")department=e.target.value;else stage=e.target.value;page=0;render();}});
(async()=>{try{if(!window.BCX_BOUND && !fileMode && localStorage.getItem(localKey))fileMode=true;if(fileMode||window.BCX_BOUND){await loadState();ready=true;}}catch(e){$("notice").textContent=e.message;}render();})();
