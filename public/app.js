const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const views=["Target list","Sales funnel","Follow-ups","Activity log","Performance","Members","Users","Overview"];
const stages={LEAD:"Target",CONTACTED:"Attempted",CONNECTED:"Connected",INTERESTED:"Interested",FIRST_MEETING:"Meeting booked",MET:"Meeting completed",PROPOSAL:"Proposal sent",NEGOTIATION:"Negotiation",CONTRACT_SIGNED:"Signed",LOST:"Lost"};
let teamVP="";
let overdueOnly=false;
let view=0,page=0,query="",owner="",dept="",stage="",submitAction;
const valid=e=>["Recorded","Sent"].includes(e.Delivery);
let indexedActivities,activityIndex,lastRead6=0;
function events(r){
 if(indexedActivities!==state.activities){
   indexedActivities=state.activities;
   activityIndex=new Map();
   for(let i=indexedActivities.length-1;i>=0;i--){
     const e=indexedActivities[i],id=e["Partner ID"];
     if(!activityIndex.has(id))activityIndex.set(id,[]);
     activityIndex.get(id).push(e);
   }
 }
 return activityIndex.get(r.ID)||[];
}
const funnel=r=>Boolean((r["Funnel Stage"]&&r["Funnel Stage"]!=="LEAD")||events(r).some(valid));
const won=r=>r["Funnel Stage"]==="CONTRACT_SIGNED";
const due=r=>!blocked(r)&&r["Next follow-up"]&&!won(r)&&r["Funnel Stage"]!=="LOST";
const dayFormat6=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Tunis"});
const today=()=>dayFormat6.format(Date.now());
const date=d=>!d?"Date unavailable":d.length===10?d:new Date(d).toLocaleString("en-GB",{timeZone:"Africa/Tunis",dateStyle:"medium",timeStyle:"short"});
const rate=(n,d)=>d?(100*n/d).toFixed(1)+"%":"—";
const paths={
 Overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 Members:"M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M16 4a3 3 0 0 1 0 6 M18 14q4 1 4 6",
 Users:"M12 2 3 6v6q1 6 9 10 8-4 9-10V6Z M8 12l3 3 5-6",
 "Target list":"M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
 "Sales funnel":"M3 4h18l-7 9v6l-4 2v-8Z",
 "Follow-ups":"M4 6h16v15H4z M8 3v5 M16 3v5 M4 11h16 M9 16l2 2 4-4",
 "Activity log":"M3 12h4l3-8 4 16 3-8h4",
 "Performance":"M4 20V10 M11 20V4 M18 20v-7",
 Signed:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6",
 workspace:"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
 add:"M12 5v14 M5 12h14",refresh:"M20 10a8 8 0 1 0-1 7 M20 4v6h-6",
 "Cold call":"M4 3h4l2 5-3 2a16 16 0 0 0 7 7l2-3 5 2v4c0 3-8 1-13-4S1 3 4 3Z",
 Email:"M3 5h18v14H3z M3 6l9 7 9-7",detail:"M9 5l7 7-7 7",
 assign:"M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 20a6 6 0 0 1 12 0 M18 8v8 M14 12h8",
 search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6"
};
function icon(name){
 if(name==="schedule"||name==="Follow-up")name="Follow-ups";if(name==="Meeting")name="Activity log";
 if(name==="My targets")name="Target list";if(name==="My tasks")name="Follow-ups";
 if(!Object.hasOwn(paths,name))return "";
 return `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
}
function btn(label,action,id="",cls=""){
 const glyph=action==="view"?label:action==="assign"&&label!=="Assign"?"":action;
 return `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(label)}">${icon(glyph)}<span>${esc(label)}</span></button>`;
}
function initials(name){return esc(name.trim().split(/ +/).slice(0,2).map(word=>word[0]).join("").toUpperCase());}
const options=(list,value)=>list.map(x=>`<option value="${esc(x)}" ${x===value?"selected":""}>${esc(stages[x]||x)}</option>`).join("");
function field(name,v="",type="text",title=name,required=false){
 const attr=`name="${esc(name)}" ${required?"required":""}`;
 const input=Array.isArray(type)?`<select ${attr}>${options(type,v)}</select>`:type==="area"?`<textarea rows="5" ${attr}>${esc(v)}</textarea>`:`<input ${attr} type="${type}" value="${esc(v)}" ${type==="number"?'min="0" step="1"':""}>`;
 return `<label class="${type==="area"?"wide":""}">${esc(title)}${input}</label>`;
}
function modal(title,body,action,label="Save changes"){
 submitAction=action;
 $("dialog").classList.toggle("profile",!action&&body.includes('class="partnerProfile"'));
 $("form").innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2>${btn("×","close","","dismiss")}</div>${body}<p class="error" role="alert" id="error"></p>${action?`<div class="bottom">${btn("Cancel","close")}<button class="primary" type="submit">${esc(label)}</button></div>`:""}`;
 if(!$("dialog").open)$("dialog").showModal();
 $("dialog").scrollTop=0;
}
function switchView(i){scheduleRange="all";historyTerm="";overdueOnly=false;view=i;page=0;query=owner=dept=stage="";render();}
function timeline(items){
 return items.length?'<div class="history">'+items.map(e=>`<article><small>${esc(date(e["Recorded at"]))} · ${esc(e.Actor||e["Responsible VP"])+(e.actorId&&e.Actor!==e["Responsible VP"]?" · VP "+esc(e["Responsible VP"]):"")} · ${esc(e.Delivery)}</small><strong>${esc(e.Partner)} · ${esc(e.Type)}</strong> ${esc(valid(e)?e.Outcome:"")}<p>${esc(e.Output)}</p><small>${esc(e["Proof / documents"])} ${e["Next follow-up"]?" · Next "+esc(e["Next follow-up"]):""}</small></article>`).join("")+"</div>":'<p class="empty">No outreach recorded yet.</p>';
}
function fieldTeam(){
 return ["Member","Team leader"].includes(state.role);
}
function ownWork(r){
 return !live||state.role==="VP"&&r.Owner===member||fieldTeam()&&r.delegate===state.team.self;
}
function mayDelegate(r){
 return live&&state.permissions?.team!==false&&r.Owner&&(state.role==="Admin"||state.role==="VP"&&r.Owner===member||state.role==="Team leader");
}
function assignmentControl(r){
 return mayDelegate(r)?btn(r.delegateName?"Reassign · "+r.delegateName:"Assign to member","delegate",r.ID,"delegate"):r.delegateName?`<small>${esc(r.delegateName)}</small>`:"";
}
async function saveDelegate(r,person){
 const result=await remote("delegate",{partnerId:r.ID,person,previous:r.delegate||""});
 state={...state,partners:state.partners.map(x=>x.ID===r.ID?{...x,delegate:result.delegate,delegateName:result.delegateName}:x)};
 setTimeout(checkForTeamChanges,1500);
}
function assignTargetTo(id){
 const person=state.team.people.find(p=>p.id===id&&p.vp===state.team.self&&!p.disabled&&["Member","Team leader"].includes(p.role));
 if(!live||state.role!=="VP"||!person)throw Error("Choose an active teammate from your department.");
 const available=state.partners.filter(r=>r.ID&&r.Owner===member&&!funnel(r)&&r.delegate!==id)
   .sort((a,b)=>Number(!!a.delegate)-Number(!!b.delegate)||a.Name.localeCompare(b.Name));
 const title="Assign target to "+person.name;
 if(!available.length)return modal(title,'<p>No other targets under your name are available. Add a target or select yourself as the responsible VP in the target list.</p>'+btn("Target list","jump",0));
 const items=available.map(r=>`<option value="${esc(r.ID)}">${esc(r.Name)}${r.City?" · "+esc(r.City):""}${r.delegate?" · Reassign from "+esc(r.delegateName):""}</option>`).join("");
 modal(title,`<p class="guide">You stay responsible. ${esc(person.name)} will see the partner in My targets and can call or email them.</p><label>Target<select required name="target"><option value="">Choose a target</option>${items}</select></label><p id="transferNotice" class="guide"></p>`,async values=>{
   const target=available.find(r=>r.ID===values.target);
   if(!target)throw Error("Choose a target.");
   await saveDelegate(target,id);
 },"Assign target");
 $("form").elements.target.onchange=e=>{
   const target=available.find(r=>r.ID===e.target.value);
   $("transferNotice").textContent=target?.delegate?"This will remove "+target.delegateName+" from this target.":"";
 };
}


function delegatePartner(r){
 const {people,self}=state.team;
 const vp=people.find(p=>p.role==="VP"&&p.name===r.Owner);
 const choices=people.filter(x=>["Member","Team leader"].includes(x.role)&&(state.role!=="Admin"||vp&&x.vp===vp.id));
 const isLead=state.role==="Team leader";
 const options=choices.map(x=>`<option value="${esc(x.id)}" ${r.delegate===x.id?"selected":""}>${esc(x.name)} · ${x.id===self?"Me":x.role}${x.leader?" / "+esc(people.find(p=>p.id===x.leader)?.name||""):""}</option>`).join("");
 const text=`<p class="guide"><b>${esc(r.Owner)}</b> stays responsible for this partner. The selected teammate can call and email them. Reassigning removes the previous teammate’s access to this partner.</p>`;
 if(!choices.length&&!r.delegate)return modal("Assign to member",text+"<p>No teammates available. Zied can add them in Users.</p>");
 modal("Assign · "+r.Name,text+`<label>Outreach owner<select name="person" ${isLead?"required":""}>${isLead?"":'<option value="">VP only</option>'}${options}</select></label>`,async values=>{
   await saveDelegate(r,values.person);
},"Save assignment");
}
function memberReport(id){
 const person=state.team.people.find(x=>x.id===id);
 if(!person)return;
 const records=state.partners.filter(r=>r.delegate===id);
 const entries=state.activities.filter(e=>e.actorId===id).sort((a,b)=>Date.parse(b["Recorded at"])-Date.parse(a["Recorded at"]));
 modal(person.name,`<h3>Current partners · ${records.length}</h3>${records.map(r=>`<div class="job split"><div>${esc(r.Name)}<small>${esc(stages[r["Funnel Stage"]]||"Target")} · ${esc(r["Next follow-up"]||"No follow-up")}</small></div>${btn("Open","detail",r.ID)}</div>`).join("")}<p>Activity history · ${entries.length} entries</p><div class="teamLog">${timeline(entries)}</div>`);
}
function metrics(m){
 const records=state.partners.filter(r=>r.delegate===m.id);
 const actions=state.activities.filter(e=>e.actorId===m.id&&valid(e));
 const stats=[["Partners",records.length],["Calls",actions.filter(e=>e.Type==="Cold call").length],["Emails",actions.filter(e=>e.Type==="Email").length],["Overdue",records.filter(isOverdue).length]];
 return `<div class="memberMetrics">${stats.map(([label,n])=>`<button data-action="report" data-id="${m.id}"><small>${label}</small><b>${n}</b></button>`).join("")}</div>${btn("View partners & history","report",m.id,"textAction")}`;
}
function roleControls(person){
 const team=state.team.people;
 return field("role",person?.role||"Member",["Member","Team leader"],"Team role",true)+`<label class="wide" id="reportsTo">Team leader<select name="leader"><option value="">Reports directly to VP</option>${team.filter(p=>p.role==="Team leader"&&!p.disabled&&p.id!==person?.id).map(p=>`<option data-vp="${p.vp}" value="${p.id}" ${person?.leader===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>`;
}
function syncLeader(){
 const form=$("form"),leader=form.elements.namedItem("leader");
 if(!leader)return;
 const role=form.elements.namedItem("role").value,vp=form.elements.namedItem("vp").value;
 $("reportsTo").hidden=role!=="Member";
 for(const opt of leader.options)if(opt.value)opt.hidden=opt.disabled=opt.dataset.vp!==vp;
 if(role!=="Member"||leader.selectedOptions[0]?.disabled)leader.value="";
}


function actionButtons(r,showDetails=true){
 if(blocked(r))return btn("Do not contact","detail",r.ID);
 if(live&&!ownWork(r)&&(state.role!=="VP"||r.Owner)){
   return showDetails?btn("View details","detail",r.ID):"";
 }
 return `<div class="tile-actions">${btn("Cold call","Cold call",r.ID)}${btn("Email","Email",r.ID)}${showDetails?btn("Open details","detail",r.ID,"chevron"):""}</div>`;
}
function row(r){
 const last=events(r)[0];
 const color=Array.from(r.Name).reduce((sum,c)=>sum+c.charCodeAt(0),0)%6;
 const email=/^x@x[.]x$/i.test(r.Email?.trim())?"":r.Email;
 const ownerButton=fieldTeam()||state.role==="VP"&&r.Owner&&r.Owner!==member?esc(r.Owner):r.Owner?`<div class="assigned"><b>${initials(r.Owner)}</b>${btn(r.Owner,"assign",r.ID,"name")}</div>`:btn("Assign","assign",r.ID,"assign");
 const current=funnel(r)&&(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")?"CONTACTED":r["Funnel Stage"];
 return `<tr><td><div class="partner"><b class="monogram tone${color}">${initials(r.Name)}</b><div>${btn(r.Name,"detail",r.ID,"name")}<small>${esc([r.City,r.Field].filter(Boolean).join(" · "))}</small></div></div></td>
 <td class="contactcell"><span class="contact">${esc(r.Phone||"No phone")}</span><small>${esc(email||"No email")}</small></td>
 <td class="owner">${ownerButton}${assignmentControl(r)}</td>
 ${view===0?`<td class="department"><span class="chip">${esc(r.Department||"—")}</span></td>`:`<td class="latest"><span class="chip">${esc(stages[current]||"Contacted")}</span><small>${esc(last?date(last["Recorded at"])+" · "+last.Type:"")}</small><small>${esc(last?.Output?.slice(0,85))}</small></td><td class="next">${esc(r["Next follow-up"]||"—")}</td>`}
 <td class="outreach">${actionButtons(r)}</td></tr>`;
}
function filters(label,id,list,value){return `<select aria-label="${label}" id="${id}"><option value="">${label}</option>${options(list,value)}</select>`;}
function emptyView(){
 const filtered=query||owner||dept||stage||overdueOnly||scheduleRange!=="all";
 const title=filtered?"No matches":["Your target list is empty","No outreach yet","No upcoming follow-ups"][view];
 const hint=fieldTeam()&&!filtered?"Ask your VP or team leader to assign a partner. Contacted partners appear in the sales funnel.":state.role==="Admin"&&!filtered?["New targets will appear here for review and assignment.","Partner outreach will appear here once a VP makes contact.","No follow-ups are scheduled for the team."][view]:filtered?"Try another name or clear the filters.":["Add a partner and choose the VP responsible for the first contact.","Log a cold call or send an email from the target list to start a conversation.","Select a partner and set a next follow-up date to schedule outreach."][view];
 return `<div class="emptybox">${icon(views[view])}<h3>${title}</h3><p>${hint}</p>${filtered?btn("Clear filters","view",view):fieldTeam()?btn("Refresh","refresh"):view===0?(state.role==="Admin"?btn("Review teams","view",7):btn("Add your first target","add")):btn("Open target list","view",0)}</div>`;
}
let focused="",mode="focus";
function spotlight(rows){
 const r=rows.find(r=>r.ID===focused)||rows[0];
 if(!r)return "";
 const log=events(r);
 const canEdit=!fieldTeam()&&(state.role!=="VP"||!r.Owner||r.Owner===member);
 const list=rows.map(x=>`<button class="${x.ID===r.ID?"picked":""}" data-action="pick" data-id="${esc(x.ID)}"><i class="avatar">${initials(x.Name)}</i><span>${esc(x.Name)}<small>${esc(x.delegateName||x.Owner||"Unassigned")}</small></span>${icon("detail")}</button>`).join("");
 return `<div class="spot"><div class="spotList">${list}</div><div class="spotInfo">
 <div class="split"><div><small>${esc(r.Department||"No department")} · ${esc(r.City||"No city")}</small><h2>${esc(r.Name)}</h2></div>${btn("Details","detail",r.ID)}</div>
 <div class="tiles">${[["Phone",r.Phone],["Email",r.Email],["Next follow-up",r["Next follow-up"]]].map(([k,v])=>`<div><small>${k}</small>${esc(v||"—")}</div>`).join("")}</div>
 <div class="split"><div><small>Responsible VP</small><strong>${esc(r.Owner||"Unassigned")}</strong></div><div>${canEdit?btn(r.Owner?"Change VP":"Assign VP","assign",r.ID):""} ${assignmentControl(r)}</div></div>
 ${log.length?`<p class="lastNote">${esc(log[0].Actor||log[0]["Responsible VP"])} · ${esc(log[0].Type)} · ${esc(date(log[0]["Recorded at"]))}<br>${esc(log[0].Output?.slice(0,150))}</p>`:""}
 <div class="spotBottom">${actionButtons(r,false)}${canEdit?btn("Edit partner","edit",r.ID):""}${!ownWork(r)?btn("View history","detail",r.ID,"primary"):""}</div>
 </div></div>`;
}
function summaryPanel(rows){
 const groups=fieldTeam()?["Targets","In funnel","Signed"]:baseTargets.map(x=>x.Department);
 const amounts=fieldTeam()?[rows.filter(r=>!funnel(r)).length,rows.filter(r=>funnel(r)&&!won(r)&&r["Funnel Stage"]!=="LOST").length,rows.filter(won).length]:groups.map(key=>rows.filter(r=>r.Department===key).length);
 const count=rows.length;
 return `<section class="summaryPanel">${mascot()}${groups.map((g,i)=>{
 const row=state.targets.find(x=>x.Department===g);
 return `<div><small>${esc(g)}</small><strong>${amounts[i]}</strong><div class="meter"><i style="width:${count?100*amounts[i]/count:0}%"></i></div><small>${esc(row?.["Department owner"]||(!fieldTeam()?baseTargets[i]?.["Department owner"]:"partners"))}</small></div>`;
 }).join("")}</section>`;
}

let scheduleRange="all",historyTerm="";
function friendlyDay(value){
 if(!value)return "No follow-up set";
 const diff=Math.round((Date.parse(value)-Date.parse(today()))/86400000);
 if(!Number.isFinite(diff))return esc(value);
 const day=new Date(value).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC",...(value.slice(0,4)!==today().slice(0,4)?{year:"numeric"}:{})});
 return diff===0?"Today":diff===1?"Tomorrow":diff<0?day+" · "+(-diff)+"d late":day;
}
function inRange(r,key){
 const d=r["Next follow-up"];
 return key==="late"?isOverdue(r):key==="today"?d===today():key==="next"?d>today():true;
}
function dateChoices(rows){
 const key=overdueOnly?"late":scheduleRange;
 return '<div class="dateChoices" aria-label="Follow-up dates">'+[["all","All dates"],["late","Overdue"],["today","Today"],["next","Upcoming"]].map(([id,title])=>'<button data-action="range" data-id="'+id+'" aria-pressed="'+(key===id)+'">'+title+' <b>'+rows.filter(r=>inRange(r,id)).length+'</b></button>').join("")+'</div>';
}
function shortcuts(){
 const manager=["Admin","LCP"].includes(state.role);
 const my=state.partners.filter(r=>r.ID&&(state.role!=="VP"||r.Owner===member));
 const late=my.filter(isOverdue).length;
 const now=my.filter(r=>due(r)&&r["Next follow-up"]===today()).length;
 return '<div class="dailyActions">'+btn("Find a partner","finder")+btn("Overdue · "+late,"daily","late",late?"attention":"")+btn("Today · "+now,"daily","today")+(manager?btn("Review team","view",5):btn("My calendar","calendar"))+(state.role==="Admin"?btn("Manage access","view",6,"primary"):state.role==="VP"?btn("Add target","add","","primary"):"")+'</div>';
}
function historyResults(){
 const entries=state.activities.filter(e=>[e.Partner,e.Actor,e["Responsible VP"],e.Type,e.Outcome,e.Output].join(" ").toLowerCase().includes(historyTerm.trim().toLowerCase())).sort((a,b)=>Date.parse(b["Recorded at"])-Date.parse(a["Recorded at"]));
 return '<p class="sub">'+entries.length+' activities</p>'+(entries.length?timeline(entries):'<p>No matching activities.</p>');
}
function activityList(){
 return '<div class="panel"><div class="row spread"><h2>Outreach history</h2>'+btn("Refresh","refresh")+'</div><div class="searchbox logSearch">'+icon("search")+'<input type="search" id="logQuery" value="'+esc(historyTerm)+'" aria-label="Search activity" placeholder="Search partners, teammates, outcomes or notes"></div><section id="logResults">'+historyResults()+'</section></div>';
}


const compact=()=>window.matchMedia?.("(max-width: 680px)").matches;
function phoneCards(rows){
 return '<div class="phoneCards">'+rows.map(r=>{
   const when=r["Next follow-up"];
   const can=!blocked(r)&&ownWork(r)&&r.Owner;
   const number=String(r.Phone||"").split(/[,;\/]|\s+or\s+/i)[0].replace(/[\s().-]/g,"");
   const dial=can&&/^\+?\d{6,15}$/.test(number);
   const stageName=funnel(r)?stages[r["Funnel Stage"]]||"Contacted":"Target";
   return `<article class="phoneCard"><div class="phoneMeta"><span>${esc(r.Department||"Partner")} · ${esc(stageName)}</span><span class="${isOverdue(r)?"lateText":""}">${friendlyDay(when)}</span></div>
   <button class="phoneName" data-action="detail" data-id="${esc(r.ID)}">${esc(r.Name)} <span>›</span></button>
   <p>${esc(r.delegateName||r.Owner||"Unassigned")} · ${esc(r.Phone||"No phone number")}</p>
   <div class="phoneActions">${can?(dial?`<a href="tel:${number}" data-dial="${esc(r.ID)}">${icon("Cold call")}Call</a>`:"")+btn("Log call","Cold call",r.ID)+btn("Follow-up","Follow-up",r.ID)+btn("Email","Email",r.ID):btn("View details","detail",r.ID)+(mayDelegate(r)?assignmentControl(r):"")}</div></article>`;
 }).join("")+'</div>';
}
function callShortcuts(){
 const f=$("form").elements;
 const choices=(list,action)=>'<div class="fastChoices">'+list.map(([key,label])=>btn(label,action,key)).join("")+'</div>';
 f.outcome.closest("label").insertAdjacentHTML("afterend",choices([["No answer","No answer"],["Call back","Call back"],["Interested","Interested"]],"pickOutcome"));
 f.nextDate.closest("label").insertAdjacentHTML("afterend",choices([[0,"Today"],[1,"Tomorrow"],[7,"In a week"]],"pickDate"));
 f.output.placeholder="What happened? What did you agree to do next?";
}
document.addEventListener("click",e=>{
 const link=e.target.closest("a[data-dial]");
 if(!link)return;
 const record=state.partners.find(p=>p.ID===link.dataset.dial);
 if(!record||blocked(record)||!ownWork(record)){e.preventDefault();return}
 outreach(record,"Cold call");
});
window.matchMedia?.("(max-width: 680px)").addEventListener?.("change",()=>{if(live&&!$("dialog").open)render()});
function directory(){
 let rows=state.partners.filter(r=>r.ID&&(view===0?!funnel(r):view===1?funnel(r):due(r)));

 if(view===2)rows.sort((a,b)=>a["Next follow-up"].localeCompare(b["Next follow-up"]));
 if(view===1)rows.sort((a,b)=>(events(b)[0]?.["Recorded at"]||"").localeCompare(events(a)[0]?.["Recorded at"]||""));
 rows=rows.filter(r=>(!owner||(r.Owner||"Unassigned")===owner)&&(!dept||r.Department===dept)&&(!stage||(funnel(r)&&(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")?"CONTACTED":r["Funnel Stage"])===stage)&&[r.Name,r.Email,r.Phone,r.City,r.Field,r.Owner,r.delegateName].join(" ").toLowerCase().includes(query.toLowerCase()));
 const dates=view===2?dateChoices(rows):"";if(view===2)rows=rows.filter(r=>inRange(r,overdueOnly?"late":scheduleRange));page=Math.min(page,Math.max(0,Math.ceil(rows.length/15)-1));
 return `<div class="panel"><div class="row spread"><h2>${overdueOnly?"Overdue follow-ups":["Ready for outreach","Contacted partners","Next actions"][view]} <span class="count">${rows.length}</span></h2><div class="buttons">${compact()?"":view===0?`<div class="segmented">${btn("Focus","mode","focus",mode==="focus"?"chosen":"")}${btn("List","mode","list",mode==="list"?"chosen":"")}</div>`:""}${!compact()&&view===1?`<div class="segmented">${["board","list"].map(x=>btn(x==="board"?"Board":"List","layout",x,x===layout?"chosen":"")).join("")}</div>`:""}${btn("Refresh","refresh")}</div></div>
 <div class="toolbar"><div class="searchbox">${icon("search")}<input id="query" aria-label="Search partners" value="${esc(query)}" placeholder="Search names, phone, email, city…"></div>${fieldTeam()?"":filters("All VPs","owner",["Unassigned",...vpNames()],owner)}${filters("Departments","dept",baseTargets.map(t=>t.Department),dept)}${view===1?filters("Stages","stage",Object.keys(stages).slice(1),stage):""}</div>${dates}${query||owner||dept||stage?'<div class="filterReset"><span>'+rows.length+' matching partners</span>'+btn("Clear filters","clear")+'</div>':""}
 ${compact()?phoneCards(rows.slice(page*15,page*15+15)):view===0&&mode==="focus"&&rows.length?spotlight(rows.slice(page*15,page*15+15)):view===1&&layout==="board"&&rows.length?board(rows):view===2?agenda(rows.slice(page*15,page*15+15)):`<div class="scroll"><table><thead><tr><th>Partner</th><th>Contact</th><th>Assigned VP / teammate</th>${view?"<th>Latest activity</th><th>Next date</th>":"<th>Dept.</th>"}<th>Outreach</th></tr></thead><tbody>${rows.slice(page*15,page*15+15).map(row).join("")}</tbody></table></div>`}
 ${rows.length?"":emptyView()}
 <div class="bottom" style="display:${rows.length>15&&!(view===1&&!compact()&&layout==="board")?"flex":"none"}"><span>Page ${page+1} of ${Math.max(1,Math.ceil(rows.length/15))}</span><div>${page?btn("Previous","prev"):""} ${rows.length>(page+1)*15?btn("Next","next"):""}</div></div></div>`;
}
let period=7;
const tunisDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Tunis"});
function daysInView(){
 const end=Date.parse(today()+"T12:00:00Z");
 return Array.from({length:period},(_,i)=>new Date(end-(period-1-i)*86400000).toISOString().slice(0,10));
}
function isOverdue(r){return due(r)&&(r["Next follow-up"]<today()||r["Next follow-up"]===today()&&profile(r).time&&profile(r).time<tunisTime());}
function activityChart(days,items){
 const values=days.map(day=>items.filter(e=>e.day===day).length);
 const peak=Math.max(4,Math.ceil(Math.max(...values)/4)*4);
 const bars=days.map((day,i)=>{
   const label=new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{month:"short",day:"numeric"});
   const tick=period===7||i===period-1||i%Math.ceil(period/5)===0&&period-i>3;
   return `<button type="button" class="column" data-action="day" data-id="${day}" aria-label="${label}, ${values[i]} activities">
    <i style="--value:${values[i]/peak*100}%;animation-delay:${i*12}ms"></i><span>${tick?label:""}</span>
    <b>${label} · ${values[i]}</b></button>`;
 }).join("");
 const lines=Array.from({length:5},(_,i)=>`<div class="gridline"><span>${peak-i*peak/4}</span></div>`).join("");
 return `<section class="surface trend"><div class="split"><h2>Outreach volume</h2><div class="segmented">${[7,14,30].map(n=>btn(n+"D","period",n,n===period?"chosen":"")).join("")}</div></div>
 <div class="periodtotal"><strong>${items.length}</strong> activities in ${period} days</div>
 <div class="plot"><div class="lines">${lines}</div>${view===7?lineGraph(values,peak):""}<div class="series">${bars}</div>
 ${items.length?"":'<span class="no-volume">No outreach in this period</span>'}</div></section>`;
}
function goalRows(targets,partners){
 return `<section class="surface allocations"><div class="split"><h2>Department goals</h2><small>Signed / target</small></div>${targets.map(t=>{
   const rows=partners.filter(r=>r.Department===t.Department);
   const count=rows.filter(won).length;
   const n=t["Signed target"]===""?null:Number(t["Signed target"]);
   const percent=n?Math.min(100,count/n*100):0;
   const edit=!live||["Admin","LCP"].includes(state.role);
   const gap=n===null?"Awaiting allocation":n===0?"Zero target":rate(count,n)+" achieved · "+Math.max(0,n-count)+" to go";
   return `<div class="goalrow"><div class="split"><strong>${esc(t.Department)}</strong>
    <div><b>${count}</b> / ${n??"—"} ${edit?btn(n===null?"Set goal":"Edit","goal",t.Department,"textAction"):""}</div></div>
    <div class="meter"><i style="width:${percent}%"></i></div><div class="split"><small>${gap}</small><small>${rows.length?rate(count,rows.length)+" conversion":"No partners"}</small></div></div>`;
 }).join("")}</section>`;
}
function teamTable(items){
 const rows=vpNames().map((name,i)=>{
   const assigned=state.partners.filter(r=>r.Owner===name);
   const entries=items.filter(e=>e["Responsible VP"]===name);
   const numbers=[assigned.length,entries.filter(e=>e.Type==="Cold call").length,entries.filter(e=>e.Type==="Email").length,entries.filter(e=>e.Type.endsWith("Meeting")&&!e.meeting).length,assigned.filter(won).length];
   const late=assigned.filter(isOverdue).length;
   return `<tr><td><div class="identity"><b class="avatar shade${i}">${initials(name)}</b><div><strong>${esc(name)}</strong><small>${entries.length?esc(date(entries.at(-1)["Recorded at"])):"No activity in range"}</small></div></div></td>
   ${numbers.map((n,j)=>`<td data-label="${["Assigned","Calls","Emails","Meetings","Signed"][j]}">${n}</td>`).join("")}
   <td data-label="Overdue">${late?btn(late+" overdue","late",name,"late"):"0"}</td>
   <td>${btn("Inspect","inspect",name,"textAction")}</td></tr>`;
 }).join("");
 return `<section class="surface roster"><div class="split"><div><h2>Team performance</h2><small>Calls, emails and meetings over ${period} days · Current partner counts</small></div>${btn("Refresh","refresh")}</div>
 <div class="scroll"><table><thead><tr>${["Responsible VP","Assigned","Calls","Emails","Meetings","Signed","Overdue",""].map(s=>"<th>"+s+"</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function reportEvents(){
 const days=daysInView();
 const items=state.activities.filter(e=>valid(e)&&Number.isFinite(Date.parse(e["Recorded at"]))).map(e=>({...e,day:tunisDay.format(new Date(e["Recorded at"]))})).filter(e=>e.day>=days[0]&&e.day<=days.at(-1));
 return {days,items};
}
function performance(){
 const targets=state.targets.filter(t=>t.Department);
 const partners=state.partners.filter(r=>r.ID);
 const signed=partners.filter(won).length;
 const left=targets.filter(t=>t["Signed target"]==="").length;
 const goal=left||!targets.length?null:targets.reduce((sum,t)=>sum+Number(t["Signed target"]),0);
 const {days,items}=reportEvents();
 const contacted=partners.filter(funnel).length;
 const late=partners.filter(isOverdue).length;
 return `<div class="analytics"><section class="scoreboard">${mascot()}

  <div class="scorebody"><div class="overline">Signed partnerships</div>
  ${gauge(signed,goal)}<div class="scorehint">${goal===null?(left+" department "+(left===1?"goal":"goals")+" to set"):goal?rate(signed,goal)+" achieved · "+Math.max(0,goal-signed)+" remaining":"Term target set to zero"}</div></div>
  <div class="scorefoot">
    <button data-action="view" data-id="0"><span>Untouched targets ↗</span><b>${partners.length-contacted}</b></button>
    <button data-action="view" data-id="1"><span>In funnel ↗</span><b>${contacted}</b></button>
    <div><span>Overall conversion</span><b>${rate(signed,partners.length)}</b></div>
    <button data-action="late" data-id=""><span>Overdue ↗</span><b>${late}</b></button>
  </div></section>
  ${activityChart(days,items)}</div>${goalRows(targets,partners)}
  ${teamTable(items)}`;
}
let layout="board";
function reportingLines(people,members){
 const groups=state.role==="Admin"?people.filter(p=>p.role==="VP"&&(!teamVP||teamVP===p.id)):[{id:state.team.self,name:member,department:state.department}];
 const link=p=>{
   const jobs=state.team.tasks.filter(t=>t.person===p.id&&t.status!=="Done").length;
   const assigned=state.partners.filter(r=>r.delegate===p.id).length;
   return `<button class="personLink" data-action="report" data-id="${esc(p.id)}"><span><strong>${esc(p.name)}</strong><small>${esc(p.role)}${p.disabled?" · Revoked":""}</small></span><span>${assigned} partners · ${jobs} open tasks →</span></button>`;
 };
 return '<section class="orgTree">'+groups.map(v=>{
   const team=members.filter(p=>p.vp===v.id);
   const leads=team.filter(p=>p.role==="Team leader");
   const direct=team.filter(p=>p.role==="Member"&&!p.leader);
   return `<details class="surface" open><summary>${esc(v.department)} · ${esc(v.name)}${v.disabled?" (paused)":""} <small>${leads.length} leaders · ${team.length-leads.length} members</small></summary>
   ${leads.map(l=>'<div class="branch">'+link(l)+'<div class="reports">'+(team.filter(m=>m.leader===l.id).map(link).join("")||'<small>No members assigned yet</small>')+'</div></div>').join("")}
   ${direct.length?'<h3>Reporting directly to VP</h3>'+direct.map(link).join(""):""}
   ${team.length?"":'<p class="sub">Start by adding a team leader, then add their members.</p>'}</details>`;
 }).join("")+'</section>';
}


function teamPage(){
 const {people,tasks,manager}=state.team;
 const admin=["Admin","LCP"].includes(state.role),self=state.role==="Member";
 const vps=people.filter(x=>x.role==="VP"&&!x.disabled);
 const members=people.filter(x=>["Member","Team leader"].includes(x.role)&&(!teamVP||x.vp===teamVP));
 const jobs=tasks.filter(t=>members.some(m=>m.id===t.person));
 const closed=jobs.filter(t=>t.status==="Done").length;
 const late=t=>t.status!=="Done"&&t.due<today();
 const list=members.map(m=>{
  const work=jobs.filter(t=>t.person===m.id);
  const done=work.filter(t=>t.status==="Done").length;
  const vp=manager||vps.find(x=>x.id===m.vp)?.name||member;
  const cards=work.map(t=>`<article class="job">
   <div class="split"><strong>${esc(t.title)}</strong><span class="statusTag ${late(t)?"miss":t.status==="Done"?"done":""}">${esc(t.status)}</span></div>
   <div class="split"><small>${late(t)?"Overdue":"Due"} ${esc(t.due)} · Assigned by ${esc(t.by)}</small>${state.role==="LCP"?"":admin?btn("Manage","manage",t.id):btn("Update","progress",t.id)}</div>
   ${t.updates.length?`<details><summary>${t.updates.length} ${t.updates.length===1?"update":"updates"} · ${esc(date(t.updates[0].at))}</summary>${t.updates.map(u=>`<p><small>${esc(u.by)} · ${esc(date(u.at))} · ${esc(u.status)}</small><br>${esc(u.note)}</p>`).join("")}</details>`:""}
  </article>`).join("");
  return `<section class="surface teamCard"><div class="split"><div class="identity">${state.photo&&m.id===state.team.self?portrait11():`<b class="avatar shade1">${initials(m.name)}</b>`}<div><strong>${esc(m.name)}</strong><small>${esc(m.role)} · ${esc(people.find(u=>u.id===m.leader)?.name||state.team.leader||vp)}</small></div></div>${self||state.role==="LCP"||state.team.self===m.id?"":btn("Assign task","task",m.id,"primary")}</div>
   ${state.role==="VP"&&!m.disabled?btn("Assign target","assignTarget",m.id,"primary"):""}${m.role==="Member"&&!m.disabled&&(state.role==="Admin"||state.role==="VP"&&state.permissions?.team)?btn(m.leader?"Change team leader":"Assign team leader","setLeader",m.id):""}${metrics(m)}<div class="meter"><i style="width:${work.length?done/work.length*100:0}%"></i></div>
   <small>${done} of ${work.length} tasks complete · ${work.filter(late).length} overdue</small>
   ${cards||'<p class="sub">No tasks assigned yet.</p>'}</section>`;
 }).join("");
 return `${self||state.role==="LCP"?"":'<p class="guide">Select a person’s activity totals for the full history. Use Assign to member on a target or deal. VPs can also assign targets directly from a member’s card.</p>'}<section class="metricstrip teamStats">${[["Members",members.length],["Open tasks",jobs.length-closed],["Completed",closed],["Overdue",jobs.filter(late).length]].map(([k,n])=>`<div><span>${k}</span><b>${n}</b></div>`).join("")}</section>
 <div class="split teamTools"><h2>${self?"My assignments":admin?"Member progress":"My team"}</h2>${admin?`<select id="teamVP" aria-label="Filter by VP"><option value="">All VPs</option>${vps.map(v=>`<option value="${v.id}" ${teamVP===v.id?"selected":""}>${esc(v.name)}</option>`).join("")}</select>`:btn("Refresh","refresh")}</div>
 ${state.role==="Admin"||state.role==="VP"&&state.permissions?.team?reportingLines(people,members):""}
 <div class="teams">${list||`<div class="surface"><h2>No members yet</h2><p>${admin?"Add a user and choose their VP to start assigning tasks.":"Use Add leader or member to build your team."}</p></div>`}</div>`;
}
function userPage(){
 const people=state.team.people;
 return `<section class="surface accounts"><div class="split"><h2>Workspace access</h2>${btn("Refresh","refresh")}</div>
 <p class="guide">New and restored accounts receive a welcome email with the Google sign-in link. Revoking access signs them out on their next request and keeps their work.</p>
 ${people.map(p=>`<div class="account"><div class="identity">${state.photo&&p.id===state.team.self?portrait11():`<b class="avatar shade0">${initials(p.name)}</b>`}<div><strong>${esc(p.name)}</strong><small>${esc(p.email)}</small></div></div>
 <div><b>${p.role==="Viewer"?"LCVP · Read only":p.role==="Admin"?"LCVP IM · Admin":esc(p.role)}</b><small>${p.disabled?"Access revoked":p.department||p.departments?.join(" · ")||esc(people.find(x=>x.id===(p.leader||p.vp))?.name||"Active")}</small></div>
 <div class="buttons">${p.role==="Admin"?"Protected":(p.role==="VP"?btn("Permissions","newOfficer",p.id):p.role==="Viewer"?btn("Edit dashboard","viewer",p.id):["Member","Team leader"].includes(p.role)?btn("Edit profile","editMember",p.id):"")+btn(p.disabled?"Restore access":"Revoke access","access",p.id,p.disabled?"primary":"textAction")+btn("Delete","deleteAccount",p.id,"delete12")}</div></div>`).join("")}</section>`;
}
function viewerPage(){
 const options=[[7,"Overview"],...(state.details?[[1,"Partner details"]]:[]),...(state.activity?[[3,"Activity"]]:[])];
 if(!options.some(([i])=>i===view))view=7;
 const label=options.find(([i])=>i===view)[1];
 $("crumb").textContent=label;
 document.querySelector("nav").innerHTML=options.map(([i,title])=>btn(title,"view",i,view===i?"active":"")).join("");
 const head=view===7?welcomeBanner(state.summary.map(x=>x.unit).join(" · ")+" · Read only",""):`<div class="head"><div><p class="kicker">LCVP · Read only</p><h1>${view===7?"Welcome, "+esc(member.split(" ")[0]):label}</h1></div>${btn("Refresh","refresh")}</div>`;
 const empty='<p class="surface">No records yet for your departments.</p>';
 $("content").innerHTML=head+(view===7?`<div class="vpTiles">${state.summary.map(d=>`<section class="surface"><div class="split"><h2>${esc(d.unit)}</h2><img width="42" alt="" src="${d.unit==="iGT"?"igt.png":d.unit==="iGV"?"igv.png":"bd.jpg"}"></div><p>Signed partners</p><strong>${d.signed} / ${d.goal||"—"}</strong><progress value="${Math.min(d.signed,d.goal)}" max="${d.goal||1}"></progress><p>${d.goal?Math.round(100*d.signed/d.goal)+"% of goal":"Goal not set"}</p><div class="split"><b>${d.count} partners</b><b>${d.contacted} contacted</b></div></section>`).join("")}</div>`:
 view===1?state.partners.map(p=>`<details class="surface"><summary>${esc(p.Name)} · ${esc(p.Department)} · ${esc(stages[p["Funnel Stage"]]||"Target")}</summary><p>${[p.Owner,p.City,p.Email,p.Phone].filter(Boolean).map(esc).join(" · ")}</p><p>Next follow-up · ${esc(p["Next follow-up"]||"None")}</p></details>`).join("")||empty:
 state.activities.slice().sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(e=>`<article class="surface"><b>${[e.unit,e.type,e.partner].filter(Boolean).map(esc).join(" · ")}</b><p>${[e.actor,e.outcome].filter(Boolean).map(esc).join(" · ")}</p><small>${esc(date(e.at))}</small></article>`).join("")||empty);
}

function teamDialog(action,id){
 const {people,tasks}=state.team;
 const person=people.find(x=>x.id===id);
 const task=tasks.find(x=>x.id===id);
 const vpPicker=state.role==="VP"?`<input type="hidden" name="vp" value="${esc(state.team.self)}">`:`<label class="wide">Responsible VP<select name="vp" required><option value="">Select VP</option>${people.filter(x=>x.role==="VP"&&!x.disabled).map(x=>`<option value="${x.id}" ${x.id===(person?.vp||teamVP)?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>`;
 const form=content=>`<div class="fields">${content}</div>`;
 const save=async (kind,fields)=>{
   const result=await remote(kind,fields);
   if(kind==="newOfficer"||kind==="deleteAccount"){
     state.units=result.team.people.filter(p=>p.role==="VP").map(p=>({department:p.department,name:p.name}));
     for(const t of state.targets)t["Department owner"]=state.units.find(u=>u.department===t.Department)?.name||"";
   }
   if(!result.saved)throw Error("Save not confirmed.");
   if(["deleteAccount","removeUser","transfer","createMember","editMember"].includes(kind))teamVP="";
   state={...state,team:result.team,partners:state.partners.map(r=>{
     const person=result.team.people.find(x=>x.id===r.delegate);
     if(kind==="setLeader"||kind==="access"||!r.delegate||state.role!=="Admin")return r;
     const vp=result.team.people.find(x=>x.id===person?.vp);
     return person&&vp?.name===r.Owner&&!vp.disabled?{...r,delegateName:person.name}:{...r,delegate:"",delegateName:""};
   })};
   if(result.welcome)return ()=>{$("notice").textContent=result.welcome==="sent"?"Access granted. Welcome email sent.":"Access granted. Email not confirmed. Share https://bcx-connect-thyna.vercel.app/ directly."};
 };
 if(action==="deleteAccount"){
   if(state.role!=="Admin"||!person||person.role==="Admin")return;
   const reports=people.filter(p=>p.leader===id||p.vp===id);
   const identity='<p><strong>'+esc(person.name)+'</strong> · '+esc(person.role)+'<br>'+esc(person.email)+'</p>';
   if(reports.length)return modal("Reassign the team first",identity+"<p>Use Edit profile to move these accounts before deleting their manager.</p>"+reports.map(p=>btn("Edit "+p.name,"editMember",p.id)).join(""));
   const count=tasks.filter(t=>t.person===id).length;
   const extra=person.role==="VP"?" Partner records keep the former VP’s name until you assign a replacement.":"";
   modal("Delete account permanently?",identity+'<p>This removes sign-in access, partner assignments and '+count+' assigned tasks with their updates. Partner records and outreach history stay intact.'+extra+'</p><p>This cannot be undone. To pause access instead, use Revoke access.</p>'+field("confirmEmail","","email","Type the account email to confirm",true),async v=>{
     if(v.confirmEmail.trim().toLowerCase()!==person.email.toLowerCase())throw Error("Email does not match.");
     await save("deleteAccount",{person:id,role:person.role,confirmEmail:v.confirmEmail});
     return ()=>$("notice").textContent=person.name+"’s account was deleted.";
   },"Delete permanently");
   return;
 }
 if(action==="setLeader"){
   const leaders=people.filter(p=>p.role==="Team leader"&&p.vp===person.vp&&!p.disabled);
   return modal("Assign team leader",`<p>${esc(person.name)}</p><label>Reports to<select name="leader"><option value="">Directly to VP</option>${leaders.map(p=>`<option value="${esc(p.id)}" ${person.leader===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>${leaders.length?"":"<p>Add a team leader in this department first.</p>"}`,v=>save("setLeader",{person:id,leader:v.leader}),"Save assignment");
 }
 if(action==="newOfficer"){
   const available=["iGT","iGV","BD&EwA","LCP"].filter(d=>!people.some(p=>p.department===d||d==="LCP"&&p.role==="LCP"));
   if(!person&&!available.length)return modal("Leadership","Each department already has an officer. Edit access from Users.");
   const toggle=(key,title,hint)=>`<label class="aclTick"><input type="checkbox" name="${key}" ${person?.[key]?"checked":""}><span><b>${title}</b><small>${hint}</small></span></label>`;
   const fields=person?'<h3>'+esc(person.name)+' · '+esc(person.department)+'</h3>':form(field("name","","text","Full name",true)+field("email","","email","AIESEC email",true)+field("department","",["",...available],"Department or LCP",true));
   return modal(person?"Edit VP permissions":"Add a department VP or LCP",fields+'<section id="vpRights"><p class="guide">Partner VPs can view their department’s partners, manage their own outreach and schedule follow-ups.</p><h3>Additional access</h3>'+toggle("teamAccess","Team management","Add team leaders and members, assign partners and manage tasks")+toggle("activity","Activity history","Review call notes and email history")+toggle("performance","Performance","See department goals and results")+'</section><p id="lcpRights" hidden>LCP has committee-wide oversight and goal editing. Only Zied manages access.</p>',v=>save(action,{...v,person:person?.id,teamAccess:!!v.teamAccess,performance:!!v.performance,activity:!!v.activity}),person?"Save permissions":"Create and send welcome");
 }

 if(action==="access")return modal((person.disabled?"Restore":"Revoke")+" access",`<p>${esc(person.name)} · ${esc(person.email)}</p><p>${person.disabled?"This account will receive a welcome email and can sign in again with Google.":"Access ends on the next request. All saved work stays in place."}${!person.disabled&&person.role==="VP"?" This also pauses their team's workspace until you restore access or transfer the team.":""}</p>`,()=>save("access",{person:id,disabled:!person.disabled}),person.disabled?"Restore access":"Revoke access");
 const identity=()=>field("name",person?.name||"","text","Full name",true)+field("email",person?.email||"","email","AIESEC email",true);
 if(action==="viewer"){
   const units=["iGT","iGV","BD&EwA"];
   const tick=(key,title,on)=>`<label class="aclTick"><input type="checkbox" name="${key}" ${on?"checked":""}>${title}</label>`;
   return modal(person?"Edit VP dashboard":"Grant VP access",form(identity())+'<h3>Department overview</h3><div class="buttons">'+units.map((d,i)=>tick("unit"+i,d,person?.departments.includes(d))).join("")+'</div><h3>Optional views</h3>'+tick("details","Partner names and contact details",person?.details)+tick("activity","Activity dates, actors and outcomes",person?.activity)+'<p class="sub">Read only. This VP cannot edit partners, contact them or manage users.</p>',v=>save("viewer",{person:person?.id,name:v.name,email:v.email,departments:units.filter((d,i)=>v["unit"+i]),details:!!v.details,activity:!!v.activity}),"Save access");
 }
 if(["createMember","editMember"].includes(action))return modal(person?"Edit team access":"Grant team access",form(identity()+vpPicker+roleControls(person))+'<p class="sub">Choose Team leader or Member and enter their primary @aiesec.net address. Members see assigned partners and tasks. Team leaders also see their direct team. A welcome email is sent automatically.</p>',v=>save(action,{...v,person:person?.id}),"Save access");

 if(action==="manage")return modal("Manage task",form(field("title",task.title,"text","Task",true)+field("due",task.due,"date","Deadline",true)+field("status",task.status,["To do","In progress","Done"],"Status")+field("note","","area","Management note or reason for change",true))+"<p>Changes are recorded under your admin name.</p>",v=>save("manageTask",{...v,person:task.person,task:id,revision:task.updates.length}),"Save changes");
 if(action==="transfer")return modal("Change VP · "+person.name,form(vpPicker)+"<p>Current tasks and notes move with this member.</p>",v=>save(action,{person:id,...v}));
 if(action==="task")return modal("Assign to "+person.name,form(field("title","","text","Task or partner objective",true)+field("due",today(),"date","Due date",true)),v=>save("assignTask",{person:id,...v}),"Assign task");
 if(action==="progress")return modal(task.title,form(field("status",task.status,["To do","In progress","Done"],"Progress")+field("note","","area","Outcome or next step",true)),v=>save("updateTask",{task:id,person:task.person,revision:task.updates.length,...v}),"Post update");
 const remove=action==="removeUser",permanent=["Member","Team leader"].includes(person.role);
 const label=remove?(permanent?"Delete account":"Remove access"):"Restore access";
 modal(label,`<p>${esc(person.name)} · ${esc(person.email)}</p><p>${!remove?"Enable this account again?":permanent?"This permanently deletes this member’s login, tasks and updates.":"This signs them out and blocks access. Existing partner records remain intact."}</p>`,()=>save(action,{person:id}),label);
}

function sculpture(){return "";}
function gauge(signed,goal){
 const ratio=goal?Math.min(1,signed/goal):0;
 const ticks=Array.from({length:62},(_,i)=>{
 const a=i*260/61-130;
 return `<path d="M0 -85v${i%5?13:18}" stroke="${i<ratio*62?"#ff2c2c":"#393b41"}" stroke-width="4" transform="rotate(${a})"/>`;
 }).join("");
 return `<div class="gauge"><svg viewBox="-100 -96 200 162" aria-hidden="true">${ticks}</svg><div><b>${signed}</b><span>${goal===null?"Signed":"of "+goal+" signed"}</span></div></div>`;
}
function lineGraph(values,peak){
 const point=(n,i)=>[1000*(i+.5)/values.length,180-180*n/peak];
 let route="M"+point(values[0],0);
 for(let i=1;i<values.length;i++){
   const [x,y]=point(values[i],i),[u,v]=point(values[i-1],i-1),mid=(x+u)/2;
   route+=` C${mid},${v} ${mid},${y} ${x},${y}`;
 }
 return `<svg class="curve" viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#ff2c2c" stop-opacity=".45"/><stop offset="1" stop-color="#ff2c2c" stop-opacity=".01"/></linearGradient></defs>
 <path fill="url(#fill)" d="${route} V180 H${500/values.length} Z"/>
 <path fill="none" d="${route}" stroke="#ff2c2c" stroke-width="3" vector-effect="non-scaling-stroke" pathLength="1"/></svg>`;
}
function canSetStage(r){
 return state.role==="Admin"||state.role==="LCP"||state.role==="VP"&&r.Owner===member;
}
function stageButton(r){
 return canSetStage(r)?btn("Change stage","setStage",r.ID,"stageMove"):"";
}
function setDealStage(r){
 if(!canSetStage(r)||!funnel(r))throw Error("Only the responsible VP or LC management can change this stage.");
 const from=r["Funnel Stage"]&&r["Funnel Stage"]!=="LEAD"?r["Funnel Stage"]:"CONTACTED";
 modal("Move "+r.Name,`<p class="guide">Current stage · ${esc(stages[from])}</p>${field("destination","",["",...Object.keys(stages).slice(1).filter(x=>x!==from)],"Move to",true)}<p class="guide">Choose Proposal once it has been sent. Confirm Signed or Lost only when the decision is final.</p>${field("loss","","text","Reason if lost")}`,async v=>{
  if(v.destination==="LOST"&&!v.loss.trim())throw Error("Enter the reason lost.");await saveRecord("partners",r,{...r,"Funnel Stage":v.destination,...(v.destination==="LOST"?{"Rejection Reason":v.loss}:{})});
  stage="";
 },"Move partner");
}
function board(rows){
 const columns=Object.keys(stages).slice(1).filter(key=>!stage||stage===key);
 return `${columns.length>1?'<div class="laneArrows"><button data-action="pan" data-id="-1" aria-label="Previous stage">←</button><button data-action="pan" data-id="1" aria-label="Next stage">→</button></div>':""}<div class="board" tabindex="0">${columns.map((key,i)=>{
 const list=rows.filter(r=>(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD"?"CONTACTED":r["Funnel Stage"])===key);
 return `<section class="lane" data-stage="${key}"><h3>${esc(stages[key])} <small>${list.length}</small></h3>${list.map(r=>`<div class="dealItem"><button data-action="detail" data-id="${esc(r.ID)}"><small>${esc(r.Department||"No department")} · ${esc(r.Priority||"Normal")}</small><b>${esc(r.Name)}</b><span>${esc(r.delegateName||r.Owner||"Unassigned")}</span><small class="${isOverdue(r)?"whenLate":""}">${friendlyDay(r["Next follow-up"])}</small></button>${stageButton(r)}</div>`).join("")||'<div class="slot">No deals</div>'}</section>`;
 }).join("")}</div>`;
}
function agenda(rows){
 let day="";
 return `${live?btn("My calendar","calendar"):""}<div class="agenda">${rows.map(r=>{
 const next=r["Next follow-up"];
 const label=day===next?"":`<h3 class="${isOverdue(r)?"danger":""}">${friendlyDay(next)}</h3>`;
 day=next;
 return label+`<div class="appointment"><div class="identity"><b class="avatar">${initials(r.Name)}</b><div>${btn(r.Name,"detail",r.ID,"name")}<small>${esc([profile(r).time,r.Phone||r.Email||"No contact details"].filter(Boolean).join(" · "))}</small></div></div><span>${esc(r.delegateName||r.Owner||"Unassigned")}</span><span class="chip">${esc(stages[r["Funnel Stage"]]||"Target")}</span>${actionButtons(r)}</div>`;
 }).join("")}</div>`;
}
function quickFind(){
 modal("Search workspace",`<input type="search" id="finder" placeholder="Search partners and pages" aria-label="Search partners and pages" autocomplete="off"><section id="results"></section>`);
 function results(){
 const q=$("finder").value.toLowerCase().trim();
 const pages=[...document.querySelectorAll("nav button")].filter(b=>b.textContent.toLowerCase().includes(q)).map(b=>btn(b.textContent,"jump",b.dataset.id));
 const rows=state.partners.filter(r=>r.ID&&[r.Name,r.Owner,r.Email,r.Phone,r.delegateName].join(" ").toLowerCase().includes(q)).slice(0,20);
 $("results").innerHTML=pages.join("")+rows.map(r=>btn(r.Name+" · "+(r.Owner||"Unassigned"),"detail",r.ID)).join("")||"<p>No results</p>";
 }
 $("finder").oninput=results;$("finder").focus();results();
}

function mascot(){
 const arms=["M226 207C180 321 45 272 81 191S16 114 22 164","M228 187C284 275 417 234 389 155S452 88 445 137","M226 215C105 206 100 335 166 327S196 267 166 290","M237 222C331 183 400 309 341 324S283 274 321 275","M201 209C234 244 254 308 220 358","M266 220Q330 260 283 356"];
 return `<svg class="oct" aria-hidden="true" viewBox="0 0 470 350">
 <defs>
 <linearGradient id="leg" x1=".1" x2=".7" y2="1"><stop stop-color="#ffca76"/><stop offset=".28" stop-color="#ff533c"/><stop offset=".75" stop-color="#cf1033"/><stop offset="1" stop-color="#5b1035"/></linearGradient>
 <radialGradient id="coral" cx=".35" cy=".26" r=".78"><stop stop-color="#ffac64"/><stop offset=".45" stop-color="#ff492f"/><stop offset=".74" stop-color="#e11b31"/><stop offset="1" stop-color="#7e0b35"/></radialGradient>
 <linearGradient id="visor" x2=".25" y2="1"><stop stop-color="#8c6ec8"/><stop offset=".25" stop-color="#422552"/><stop offset=".74" stop-color="#1f102e"/><stop offset="1" stop-color="#521737"/></linearGradient>
 <linearGradient id="metal" x2=".8" y2="1"><stop stop-color="#ffe392"/><stop offset=".28" stop-color="#ff9161"/><stop offset=".51" stop-color="#81334d"/><stop offset=".8" stop-color="#503459"/><stop offset="1" stop-color="#eaa6cd"/></linearGradient>
 </defs>
 <g fill="#fff1b2"><path d="M77 75l4 12 13 4-13 4-4 14-4-14-13-4 13-4zM379 30l4 11 11 4-11 3-4 11-3-11-11-3 11-4zM421 239l3 8 8 3-8 3-3 9-3-9-9-3 9-3z"/><circle cx="109" cy="131" r="4"/><circle cx="340" cy="38" r="3"/></g>
 <circle cx="239" cy="187" r="158" fill="#ffae5f" opacity=".23"/>
 <g fill="none" stroke-linecap="round">${arms.map((d,i)=>`<g><path d="${d}" stroke="#50132d" stroke-width="${i<2?34:47}"/><path d="${d}" stroke="url(#leg)" stroke-width="${i<2?28:41}"/><path d="${d}" stroke="#ffbb82" stroke-width="6" stroke-dasharray="1 14" transform="translate(2 7)"/></g>`).join("")}</g>
 <g transform="rotate(-11 233 160)">
 <path d="M123 153C93 -20 372 -26 354 171" fill="none" stroke="#2a1833" stroke-width="30"/>
 <path d="M123 147C93 -24 372 -26 354 166" fill="none" stroke="url(#metal)" stroke-width="12"/>
 <path d="M130 181C94 30 243 3 306 63C369 120 326 232 281 250Q165 294 130 181" fill="url(#coral)" stroke="#69182d" stroke-width="4"/>
 <path d="M156 97Q182 47 254 56Q196 57 156 97" fill="#ffda8b"/>
 <g stroke="#27122d" stroke-width="7" fill="url(#metal)"><rect x="98" y="129" width="41" height="80" rx="20"/><rect x="320" y="123" width="45" height="86" rx="20"/></g>
 <path d="M133 129Q148 108 217 122Q252 127 297 115Q327 113 318 158C310 204 271 210 239 187Q223 176 206 189C154 227 108 170 133 129" fill="url(#visor)" stroke="#37132d" stroke-width="6"/>
 <path d="M139 138Q148 121 183 126M252 133L301 123" fill="none" stroke="#ffc9b2" stroke-width="5" stroke-linecap="round"/>
 <g fill="#fff4ad"><ellipse cx="173" cy="156" rx="8" ry="16"/><ellipse cx="269" cy="153" rx="8" ry="16"/></g>
 <path d="M201 212Q227 236 246 207" fill="none" stroke="#50132d" stroke-width="6" stroke-linecap="round"/>
 <path d="M349 183Q350 240 273 228" fill="none" stroke="#30162e" stroke-width="8"/><rect x="252" y="216" width="40" height="21" rx="10" fill="#2b1936"/><circle cx="264" cy="226" r="5" fill="#ff6258"/>
 </g></svg>`;
}
function badgeArt(department){
 const code=department.toLowerCase().includes("bd")?"bd":department.toLowerCase().includes("gv")?"igv":"igt";
 return `<img alt="" class="${code}" src="${code}.${code==="bd"?"jpg":"png"}">`;
}
function orbitPanel(items){
 const nums=[["Cold call","Calls",items.filter(e=>e.Type==="Cold call").length],["Email","Emails",items.filter(e=>e.Type==="Email").length],["Members","Other",items.filter(e=>!["Cold call","Email"].includes(e.Type)).length]];
 return `<button class="orbitPanel" data-action="view" data-id="3"><div class="orb"><div><small>Last ${period} days</small><strong>${items.length}</strong><span>Activities</span></div></div><div class="orbKeys">${nums.map(([symbol,label,n])=>`<span><i>${icon(symbol)}</i>${n}<small>${label}</small></span>`).join("")}</div></button>`;
}

function vpNames(){
 return state.units?state.units.map(u=>u.name):PEOPLE;
}
function welcomeIdentity(){
 const first=(member||"").trim().split(/\s+/)[0];
 const vp=fieldTeam()?state.team.manager:member;
 const dept=state.units?.find(u=>u.name===vp)?.department||baseTargets.find(t=>t["Department owner"]===vp)?.Department;
 const unit=state.role==="Viewer"?"LC Thyna":state.role==="Admin"?"IM":state.role==="LCP"?"LC Thyna":dept||"LC Thyna";
 return {first,unit,vp};
}
function profileTitle(){
 if(state.role==="Viewer")return "LCVP · Read only";
 const {unit}=welcomeIdentity();
 if(state.role==="LCP")return "LCP";
 if(state.role==="Admin")return "LCVP IM · Admin";
 return (state.role==="VP"?"LCVP":state.role)+" "+unit;
}
function welcomeBanner(message,action){
 const {unit,first}=welcomeIdentity();
 const logo=unit==="IM"?'<img src="im.png" alt="IM">':unit==="LC Thyna"?'<img src="lc-thyna.png" alt="">':badgeArt(unit);
 const day=new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",timeZone:"Africa/Tunis"});
 return `<section class="dayHero"><div class="dayIntro"><div class="dayRole">${portrait11(logo)}<div><b>${esc(profileTitle())}</b><small>LC THYNA · ${esc(state.term6||"27.28")}</small></div></div><p>${esc(day)}</p><h1>Welcome, ${esc(first)}<span>.</span></h1><div class="dayMessage">${esc(message)}</div><div class="buttons">${action}${state.role==="Admin"?btn("Manage goals","goals"):state.role==="Viewer"?btn("Refresh","refresh"):btn("My calendar","calendar")}</div></div><div class="dayArt">${mascot()}</div></section>`;
}

function profile(r){
 const pieces=String(r.Notes||"").split("\n[BCX4] ");
 let meta={};
 if(pieces.length>1){try{meta=JSON.parse(pieces.at(-1))||{};pieces.pop()}catch{meta={}}}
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

let trendType="All";
function closed(r){return won(r)||r["Funnel Stage"]==="LOST"}
function activeRecords(){return state.partners.filter(r=>r.ID&&(state.role!=="VP"||r.Owner===member))}
const clockFormat6=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Tunis",hour:"2-digit",minute:"2-digit"});
function tunisTime(){return clockFormat6.format(Date.now())}
function callbackAt(r){return due(r)?r["Next follow-up"]+" "+(profile(r).time||""):""}
function queueRows(mode){
 const rows=activeRecords(),work=rows.filter(r=>!closed(r)&&!blocked(r));
 const list=({"All partners":()=>rows.slice(),"Open deals":()=>rows.filter(r=>funnel(r)&&!closed(r)),"Signed":()=>rows.filter(won),"To contact":()=>work.filter(r=>!funnel(r)),"Missing details":()=>work.filter(r=>!r.Phone||!r.Email||r.Email==="x@x.x"),"No next step":()=>work.filter(r=>funnel(r)&&!due(r)),"Unassigned":()=>work.filter(r=>!r.Owner||!r.delegate&&state.role==="VP"),"Overdue":()=>work.filter(isOverdue),"Today":()=>work.filter(r=>due(r)&&r["Next follow-up"]===today()),"Paused":()=>rows.filter(blocked)})[mode]?.();
 return (list||work.filter(r=>(!due(r)||r["Next follow-up"]<=today())&&(ownWork(r)||["Admin","LCP","Team leader"].includes(state.role)))).sort((a,b)=>(callbackAt(a)||"z").localeCompare(callbackAt(b)||"z")||["HIGH","MEDIUM","LOW"].indexOf(a.Priority)-["HIGH","MEDIUM","LOW"].indexOf(b.Priority));
}
function queueList(rows){
 return rows.map(r=>`<div class="qrow"><button data-action="detail" data-id="${esc(r.ID)}"><strong>${esc(r.Name)}</strong><small>${esc([r.delegateName||r.Owner||"Unassigned",profile(r).heat,blocked(r)?"Do not contact":callbackAt(r)||stages[r["Funnel Stage"]]||"Target"].filter(Boolean).join(" · "))}</small></button>${ownWork(r)&&!blocked(r)&&!closed(r)?btn(r.Phone?"Cold call":r.Email&&r.Email!=="x@x.x"?"Email":"Details",r.Phone?"Cold call":r.Email&&r.Email!=="x@x.x"?"Email":"detail",r.ID):btn("View","detail",r.ID)}</div>`).join("")||'<p class="muted4">Nothing waiting here.</p>';
}
function chart4(){
 const days=Array.from({length:7},(_,i)=>tunisDay.format(new Date(Date.now()-(6-i)*86400000)));
 const counts=days.map(day=>state.activities.filter(e=>valid(e)&&Number.isFinite(Date.parse(e["Recorded at"]))&&tunisDay.format(new Date(e["Recorded at"]))===day&&(trendType==="All"||e.Type===trendType||trendType==="Meeting"&&e.Type.endsWith("Meeting"))).length);
 const peak=Math.max(...counts,1);
 return `<section class="panel4"><div class="line4"><h2>Outreach</h2><select aria-label="Activity type" onchange="trendType=this.value;render()">${options(["All","Cold call","Email","Meeting"],trendType)}</select></div><div class="total4">${counts.reduce((a,b)=>a+b,0)} <small>last 7 days</small></div><div class="bars4">${days.map((d,i)=>`<div><b style="height:${counts[i]*75/peak}%"><span>${counts[i]}</span></b><small>${new Date(d+"T12:00").toLocaleDateString("en",{weekday:"short"})}</small></div>`).join("")}</div></section>`;
}
function team4(){
 if(["Admin","LCP"].includes(state.role))return state.targets.filter(t=>t.Department).map(t=>{
 const rows=activeRecords().filter(r=>r.Department===t.Department),n=rows.filter(won).length,g=Number(t["Signed target"]),vp=t["Department owner"];
 return `<button class="unit4" data-action="${vp?"reviewVP":state.role==="Admin"?"view":"goals"}" data-id="${esc(vp||6)}">${badgeArt(t.Department)}<span><strong>${esc(t.Department)}</strong><small>${esc(vp||"No VP assigned")} · ${rows.length} partners</small></span><span>${g?n+" / "+g+" signed":"Goal unset"}<i><em style="width:${g?Math.min(100,100*n/g):0}%"></em></i></span></button>`;
 }).join("");
 if(state.role==="Member"||state.permissions?.team===false)return state.team.tasks.filter(t=>t.status!=="Done").map(t=>btn(t.title+" · "+t.due,"manage",t.id)).join("")||"No pending tasks.";
 return state.team.people.filter(m=>["Member","Team leader"].includes(m.role)).map(m=>`<div class="line4"><span>${esc(m.name)}<small>${esc(m.role)}</small></span><span>${activeRecords().filter(r=>r.delegate===m.id).length+" assigned · "+activeRecords().filter(r=>r.delegate===m.id&&isOverdue(r)).length+" late"}</span></div>`).join("")||"No teammates yet.";
}
function home4(){
 const boss=["Admin","LCP"].includes(state.role),canReport=boss||state.role==="VP"&&state.permissions?.performance!==false;
 const rows=activeRecords(),late=queueRows("Overdue").length,now=queueRows("Today").length;
 const stats=(boss?["All partners","Open deals","Signed","Conversion"]:["To contact","Today","Overdue","Open deals"]).map((label,i)=>`<button data-action="${i===3&&boss?"report4":"queue4"}" data-id="${label}"><small>${label}</small><strong>${label==="Conversion"?rate(rows.filter(won).length,rows.filter(funnel).length):queueRows(label).length}</strong></button>`).join("");
 const focus=`<section class="panel4"><div class="line4"><h2>${boss?"Needs attention":"Your next actions"}</h2>${btn("View all","queue4","Priority")}</div>${boss?["Overdue","No next step","Unassigned","Missing details","Paused"].map(k=>`<button class="issue4" data-action="queue4" data-id="${k}">${k}<b>${queueRows(k).length}  ›</b></button>`).join(""):queueList(queueRows("Priority").slice(0,4))}</section>`;
 const chart=state.permissions?.activity===false?"":chart4();
 const upcoming=state.activities.filter(e=>valid(e)&&e.meeting?.end>Date.now()).sort((a,b)=>a.meeting.start-b.meeting.start).slice(0,4);
 const recent=state.activities.filter(valid).slice().sort((a,b)=>Date.parse(b["Recorded at"])-Date.parse(a["Recorded at"])).slice(0,5);
 return `<div class="home4">${welcomeBanner(`${late} overdue · ${now} due today`,boss?(late?btn("Review overdue","queue4","Overdue"):btn("View pipeline","view",1)):callable6().length?btn(fr6()?"Appeler":"Start calling","session6"):btn("Start outreach","queue4","Priority"))}<div class="stats4">${stats}</div>${desk6(rows,boss)}
 <div class="grid4">${boss?chart+focus:focus+chart}</div>
 ${boss&&upcoming.length?'<section class="panel4"><h2>Upcoming meetings</h2>'+upcoming.map(e=>'<div class="entry4">'+esc(e.Partner)+' · '+esc(e.Actor)+'<small>'+esc(localMeetingTime(e.meeting))+'</small></div>').join("")+'</section>':""}
 <div class="grid4"><section class="panel4"><div class="line4"><h2>${boss?"Departments":state.role==="Member"||state.permissions?.team===false?"My tasks":"Team workload"}</h2>${canReport?btn("Weekly report","report4"):state.permissions?.team!==false?btn("See all","view",5):""}</div>${team4()}</section>
 <section class="panel4"><div class="line4"><h2>${boss?"Latest activity":"Upcoming meetings"}</h2>${boss?btn("Log","view",3):btn("Calendar","calendar")}</div>${boss?recent.map(e=>`<div class="entry4"><strong>${esc(e.Partner)} · ${esc(e.Type)}</strong><small>${esc(e.Actor||e["Responsible VP"])} · ${esc(date(e["Recorded at"]))}</small></div>`).join("")||"No activity yet.":myMeetings().slice(0,4).map(e=>btn(e.title+" · "+localMeetingTime(e),"calendar")).join("")||"No upcoming meetings."}</section></div></div>`;
}

function edit4(r){
 const m=profile(r);
 return `<details class="extraInfo"><summary>Decision-makers & preferences</summary><div class="fields">${field("who",m.who,"text","Primary contact")}${field("job",m.job,"text","Position")}${field("site",m.site,"url","Website")}${field("social",m.social,"url","LinkedIn")}${field("heat",m.heat,["","Cold","Warm","Hot"],"Temperature")}${field("interest",m.interest,"text","Interests · HR, sponsorship, CSR…")}${field("time",m.time,"time","Callback time · Tunis")}${field("pause4",blocked(r)?"Do not contact":"Allowed",["Allowed","Do not contact"],"Outreach")}${field("Rejection Reason",r["Rejection Reason"],"text","Reason lost")}</div><div id="more4">${m.contacts.map(person4).join("")}</div>${btn("Add another contact","person4")}</details>`;
}
function person4(c={}){
 return `<fieldset class="fields">${["Name","Position","Phone","Email"].map(k=>field('secondary4'+k,c[k],k==="Email"?"email":"text",k)).join("")}${btn("Remove contact","remove4")}</fieldset>`;
}
function merge4(record,v){
 if(v.Notes?.includes("[BCX4]"))throw Error("Remove the reserved [BCX4] marker from notes.");const contacts=[...document.querySelectorAll("#more4 fieldset")].map(group=>Object.fromEntries([...group.querySelectorAll("input")].map(el=>[el.name.slice(10),el.value.trim()]))).filter(c=>Object.values(c).some(Boolean));
 for(const key of Object.keys(v))if(key.startsWith('secondary4'))delete v[key];const meta={...profile(record),contacts,notes:v.Notes||""};
 for(const k of ["who","job","site","social","heat","interest","time"]){meta[k]=v[k];delete v[k]}
 if(meta.time&&!v["Next follow-up"])throw Error("Choose a callback date.");
 v.Notes=pack4(meta);
 v.Status=v.pause4==="Do not contact"?"DO NOT CONTACT":blocked(record)?"ACTIVE":record.Status||"ACTIVE";
 delete v.pause4;
 const next={...record,...v};
 if(next["Funnel Stage"]==="LOST"&&!next["Rejection Reason"]?.trim())throw Error("Add the reason lost in contact preferences.");
 const match=duplicate4(state.partners,next,state.partners.find(x=>x.ID===record.ID));
 if(match)throw Error("Already listed under "+match.Name+" · "+(match.Owner||"Unassigned"));
 return next;
}
function kit4(r){
 const m=profile(r),ok=ownWork(r)&&!blocked(r);
 const link=(url,title)=>/^https?:\/\//i.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`:"";
 const contacts=[{Name:m.who,Position:m.job,Phone:r.Phone,Email:r.Email},...m.contacts];
 return `<div class="kit4"><p>${esc([blocked(r)?"DO NOT CONTACT":"",m.heat,m.interest,callbackAt(r),r["Rejection Reason"]].filter(Boolean).join(" · "))}</p>${link(m.site,"Website")}${link(m.social,"LinkedIn")}${contacts.map((c,i)=>{
 let n=(c.Phone||"").replace(/\D/g,"").replace(/^00/,"");if(n.length===8)n="216"+n;
 return `<p><b>${esc([c.Name,c.Position].filter(Boolean).join(" · ")||(i?"Additional contact":"Primary contact"))}</b><br>${esc([c.Phone,c.Email].filter(Boolean).join(" · "))}</p>${ok&&n.length>=8?link("https://wa.me/"+n+"?text="+encodeURIComponent("Bonjour "+(c.Name||"")+", je suis "+member+" d’AIESEC à Thyna. Seriez-vous disponible pour discuter d’un partenariat avec "+r.Name+" ?"),"WhatsApp"):""}${ok&&i?btn("Call","call4",r.ID+"|"+i)+btn("Email","mail4",r.ID+"|"+i):""}`;
 }).join("")}${ok?'<details><summary>Call guide · FR / EN</summary><p>Bonjour, je suis '+esc(member)+' d’AIESEC à Thyna. Qui gère vos partenariats ? Puis-je vous poser deux questions sur vos priorités ?\n\nWhat are your hiring or community goals this term? Could we book 15 minutes to explore a fit?\n\nBusy → Ask for a callback time.\nNo budget → Ask whether an in-kind partnership fits.\nNo further calls → Mark Do not contact.</p></details>'+btn("Do not contact","stop4",r.ID):""}</div>`;
}
function compose4(r){
 const f=$("form").elements,key="draft4:"+JSON.stringify([state.team.self,r.ID,r.Email]);
 const draft=JSON.parse(sessionStorage.getItem(key)||"null");
 if(draft){f.output.value=draft.body;f.subject.value=draft.subject}
 const save=()=>sessionStorage.setItem(key,JSON.stringify({body:f.output.value,subject:f.subject.value}));
 f.output.oninput=f.subject.oninput=save;
 const topic=r.Department==="iGT"?["recrutement international","international recruitment"]:r.Department==="iGV"?["projets de volontariat","volunteering projects"]:["partenariats et événements","partnerships and events"];
 const greet=r.contact4||profile(r).who||"";
 f.output.closest("label").insertAdjacentHTML("beforebegin",field("template4","",["","Introduction · FR","Introduction · EN","Follow-up · FR","Follow-up · EN","Introduction · AR","Follow-up · AR"],"Replace message with template")+`<label>Department PDF<select name="doc4"><option value="">None / upload below</option>${(state.library||[]).map(d=>`<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}</select></label><small>Draft saved in this tab. Attachments must be reselected.</small>`);
 f.template4.onchange=()=>{
 const n=f.template4.selectedIndex;if(!n)return;
 if(n>=5){
   f.subject.value="فرصة شراكة مع آيزك طينة — "+r.Name;
   f.output.value="مرحبًا "+greet+"،\n\n"+(n===5?"نودّ استكشاف فرص التعاون مع ":"أتابع تواصلنا السابق حول الشراكة مع ")+r.Name+". هل يناسبكم لقاء لمدة 15 دقيقة هذا الأسبوع لمناقشة احتياجاتكم؟\n\nمع التحية،\n"+member+"\nآيزك طينة";
   f.output.dir="rtl";save();return;
  }
  f.output.dir="auto";
  const follow=n>2,en=n%2===0;
 f.subject.value="AIESEC × "+r.Name+" | "+topic[en?1:0];
 f.output.value=(en?`Hello ${greet},\n\n${follow?"I’m following up on our conversation":"I’m reaching out"} about ${topic[1]} at ${r.Name}. Would you have 15 minutes this week to explore a collaboration with AIESEC in Thyna?\n\nBest regards,`:`Bonjour ${greet},\n\n${follow?"Je reviens vers vous":"Je vous contacte"} au sujet de vos besoins en matière de ${topic[0]} chez ${r.Name}. Seriez-vous disponible cette semaine pour un échange de 15 minutes avec AIESEC à Thyna ?\n\nBien cordialement,`)+"\n"+member;save();
 };
 return key;
}
function report4(){
 const rows=activeRecords(),log=state.activities.filter(valid),week=log.filter(e=>Date.parse(e["Recorded at"])>=Date.now()-604800000);
 const calls=log.filter(e=>e.Type==="Cold call");
 const connects=calls.filter(e=>["Connected","Interested","Meeting booked","Declined","Proposal requested","Proposal sent","Negotiation started","Completed"].includes(e.Outcome));
 const meetings=log.filter(e=>e.Type.endsWith("Meeting")&&e.Outcome==="Completed");
 const proposals=new Set(log.filter(e=>e.Outcome==="Proposal sent"||e.proposal4).map(e=>e["Partner ID"]));
 const touched=rows.filter(funnel),signed=rows.filter(won);
 const active=state.team.people.filter(m=>!m.disabled&&["Team leader","Member"].includes(m.role));
 const result=[["Last 7 days",week.length+" actions"],["Targets attempted",rate(touched.length,rows.length)],["Connected / calls",rate(connects.length,calls.length)],["Bookings / connected calls",rate(connects.filter(e=>e.Outcome==="Meeting booked").length,connects.length)],["Meetings completed",meetings.length],["Met partners with proposal",rate(new Set(meetings.filter(e=>proposals.has(e["Partner ID"])).map(e=>e["Partner ID"])).size,new Set(meetings.map(e=>e["Partner ID"])).size)],["Proposals converted",rate(signed.filter(r=>proposals.has(r.ID)).length,proposals.size)],["Target achieved",rate(signed.length,state.targets.reduce((a,t)=>a+Number(t["Signed target"]||0),0))]];
 const durations=[],dueDates=[];
 for(const r of rows){
 const seq=log.filter(e=>e["Partner ID"]===r.ID).sort((a,b)=>Date.parse(a["Recorded at"])-Date.parse(b["Recorded at"]));
 const end=state.history4?.find(h=>h.partner===r.ID&&h.text.endsWith("→ CONTRACT_SIGNED"));
 if(end&&signed.includes(r)&&seq.length)durations.push(Math.max(0,Date.parse(end.at)-Date.parse(seq[0]["Recorded at"]))/86400000);
 seq.forEach((e,i)=>{const d=e["Next follow-up"];if(d&&d<today())dueDates.push(!!seq[i+1]&&tunisDay.format(new Date(seq[i+1]["Recorded at"]))<=d)});
 }
 result.push(["On-time next touches",rate(dueDates.filter(Boolean).length,dueDates.length)],["Mean days to sign",durations.length?(durations.reduce((a,b)=>a+b,0)/durations.length).toFixed(1):"—"]);
 for(const t of state.targets){
 const count=days=>log.filter(e=>rows.some(r=>r.ID===e["Partner ID"]&&r.Department===t.Department)&&Date.parse(e["Recorded at"])>=Date.now()-(days+7)*86400000&&Date.parse(e["Recorded at"])<=Date.now()-days*86400000).length;
 result.push([t.Department+" · actions this week / prior 7d",count(0)+" / "+count(7)]);
 }
 for(const m of active){
 const assigned=rows.filter(r=>r.delegate===m.id);
 result.push([m.name,week.filter(e=>e.actorId===m.id).length+" actions in 7d · "+assigned.filter(isOverdue).length+" late · "+assigned.filter(r=>!funnel(r)).length+" untouched"]);
 }
 modal("Weekly report",'<p>Ratios use all available history. A dash means insufficient data. Signing times use tracked stage changes.</p>'+result.map(([a,b])=>`<div class="entry4 line4"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`).join("")+btn("Download CSV","csv4")+'<h3>Change history</h3>'+[...(state.history4||[])].reverse().map(h=>`<p>${esc(date(h.at))} · ${esc(h.by)} · ${esc(rows.find(r=>r.ID===h.partner)?.Name||"Partner")} · ${esc(h.text)}</p>`).join(""));
 document.querySelector('[data-action="csv4"]').onclick=()=>{
 const a=document.createElement("a");a.download="BcX-"+today()+".csv";a.href=URL.createObjectURL(new Blob([result.map(line=>line.map(v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n")],{type:"text/csv"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
}

function dock4(tabs){
 const dock=$("dock4");
 dock.innerHTML=[7,0,1,2].filter(i=>tabs.includes(i)).map(i=>`<button data-action="view" data-id="${i}" class="${view===i?"active":""}">${icon(views[i])}<span>${["Targets","Funnel","Due","","","","","Home"][i]}</span></button>`).join("")+`<button data-action="more4">${icon("Members")}<span>More</span></button>`;
 dock.dataset.tabs=tabs.join(",");
}
function extraActions4(){
 return `<div class="kit4">${state.role==="VP"?btn("Proposals","library4")+(state.permissions?.team===false?"":btn("Bulk assign","batch4")):""}${["Admin","VP"].includes(state.role)?btn("Import CSV / Excel","import4"):""}${btn("Paused","queue4","Paused")}</div>`;
}
function proposal4(){
 modal("Department proposals",`<p>Publish a PDF for your team to attach. Max 25 MB.</p>${(state.library||[]).map(d=>`<div class="line4">${esc(d.name)}${btn("Remove","delDoc4",d.id)}</div>`).join("")}${pdfInput()}`,async()=>{
 const f=$("partnerPdf").files[0];if(!f)throw Error("Choose a PDF.");
 state.library=await remote("library4",{pdf:await uploadPdf(f)});
 },"Publish PDF");setupPdf();
}
async function batch4(rows,run){
 if(!rows.length)throw Error("Choose at least one target.");
 let done=0;
 for(const row of rows){
 $("error").textContent=`Saving ${done+1} of ${rows.length}…`;
 try{await run(row);done++}catch(err){return ()=>modal("Stopped after "+done+" saves",`<p>${esc(row.Name)} · ${esc(err.message)}</p><p>Refresh before continuing. Earlier confirmed changes were kept.</p>`)}
 }
 return ()=>$("notice").textContent=done+" targets updated.";
}
function assign4(){
 const people=state.team.people.filter(m=>!m.disabled&&m.vp===state.team.self);
 modal("Bulk assignment",`<label>Assign to<select required name="person"><option value="">Choose teammate</option>${people.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.role)}</option>`).join("")}</select></label>${activeRecords().filter(r=>!funnel(r)&&!blocked(r)).map(r=>`<label class="entry4"><input type="checkbox" style="width:auto" value="${esc(r.ID)}"> ${esc(r.Name)} · ${esc(r.delegateName||"Unassigned")}</label>`).join("")}`,v=>batch4([...$("form").querySelectorAll("input:checked")].map(el=>state.partners.find(r=>r.ID===el.value)),r=>saveDelegate(r,v.person)),"Assign selected");
}
async function import4(file){
 if(!file||file.size>2000000)throw Error("Choose a CSV or XLSX up to 2 MB.");
 if(!window.sheets4)await new Promise((resolve,reject)=>{const el=document.createElement("script");el.src="/sheets4.js";el.onload=resolve;el.onerror=()=>reject(Error("Cannot load importer."));document.head.append(el)});
 const parsed=/\.xlsx$/i.test(file.name)?{data:await sheets4.read(file)}:sheets4.papa.parse(await file.text(),{skipEmptyLines:"greedy"});
 if(parsed.errors?.some(e=>e.type==="Quotes"))throw Error("Invalid CSV quoting.");
 const [header,...data]=parsed.data;
 if(!header||data.length>500)throw Error("Use headers and up to 500 rows per batch.");
 const keys=header.map(h=>String(h).trim().toLowerCase());
 const rows=[],reasons=[];
 for(const [i,values] of data.entries()){
 const row={ID:crypto.randomUUID(),Status:"ACTIVE","Funnel Stage":"LEAD",Priority:"MEDIUM",Owner:state.role==="VP"?member:""};
 for(const k of ["Name","Phone","Email","City","Field","Department"])row[k]=String(values[keys.indexOf(k.toLowerCase())]??"").trim();
 if(state.role==="VP")row.Department=welcomeIdentity().unit;
 const err=!row.Name?"Missing Name":row.Department&&!baseTargets.some(t=>t.Department===row.Department)?"Unknown department":row.Email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.Email)?"Invalid email":Object.values(row).some(v=>/^[=@-]/.test(v))?"Invalid value":duplicate4([...state.partners,...rows],row)?"Duplicate":"";
 if(err)reasons.push("Row "+(i+2)+" · "+err);else rows.push(row);
 }
 return ()=>modal(`Preview · ${rows.length} new targets`,`<p>${reasons.length} excluded. ${state.role==="VP"?"Assigned to you.":"Unassigned until you choose a VP."}</p><details><summary>Excluded rows</summary>${reasons.map(esc).join("<br>")}</details>`+rows.map(r=>`<p>${esc([r.Name,r.Department,r.Email,r.Phone].join(" · "))}</p>`).join(""),rows.length?()=>batch4(rows,r=>saveRecord("partners",null,r)):null,"Import targets");
}
function alerts4(){
 if(!live||document.hidden||state.role==="Viewer"||$("dialog").open||window.Notification?.permission==="granted")return;
 const dueNow=activeRecords().filter(r=>!blocked(r)&&due(r)&&r["Next follow-up"]===today()&&profile(r).time&&profile(r).time<=tunisTime()&&ownWork(r));
 const first=dueNow.find(r=>!sessionStorage.getItem("alert4:"+state.team.self+r.ID+callbackAt(r)));
 if(first){
 sessionStorage.setItem("alert4:"+state.team.self+first.ID+callbackAt(first),"1");
 $("notice").innerHTML="Callback due · "+btn(first.Name,"detail",first.ID);
 }
}
setInterval(alerts4,30000);

function reviewVP(name){
 const vp=state.team.people.find(p=>p.name===name);
 const rows=state.partners.filter(r=>r.Owner===name);
 const team=state.team.people.filter(p=>p.vp===vp?.id&&["Member","Team leader"].includes(p.role));
 const tasks=state.team.tasks.filter(t=>team.some(m=>m.id===t.person));
 const list=reportEvents().items.filter(e=>e["Responsible VP"]===name).reverse();
 modal(name,`<div class="buttons">${btn(rows.length+" partners","vpPartners",name)}${vp?btn(team.length+(team.length===1?" member":" members"),"vpMembers",vp.id):""}${btn(rows.filter(isOverdue).length+" overdue","late",name)}</div><p>${tasks.filter(t=>t.status==="Done").length} of ${tasks.length} tasks complete</p><h3>Outreach · ${period} days</h3>${timeline(list)}`);
}

function render(){
 const rows=state.partners.filter(r=>r.ID),targets=rows.filter(r=>!funnel(r)),signed=rows.filter(won).length;
 $("crumb").textContent=views[view];
 const locked=!live&&!window.BCX_LOCAL;
 document.body.classList.toggle("locked",locked);
 if(locked){$("orbit").innerHTML=mascot();initGoogle()}else{$("orbit").replaceChildren();$("recovery").open=false}
 $("connection").innerHTML=live?`${profilePic()}<span>${esc(member)}<small>${esc(profileTitle())}</small></span>`:"Offline";
 if(locked||state.role==="Viewer")$("dock4").replaceChildren();
 if(locked){
   $("content").replaceChildren();
   document.querySelector("nav").replaceChildren();
   $("notice").textContent="";
   return;
 }

 document.querySelector(".find").hidden=state.role==="Viewer";$("bell5").hidden=state.role==="Viewer";
 $("syncStatus").textContent="";
 if(state.role==="Viewer")return viewerPage();
 const tabs=fieldTeam()?[0,1,2,3,5]:state.role==="Admin"?[7,4,0,1,2,3,5,6]:state.role==="LCP"?[7,4,0,1,2,3,5]:state.role==="VP"?[0,1,2,...(state.permissions?.activity===false?[]:[3]),...(state.permissions?.performance===false?[]:[4]),...(state.permissions?.team===false?[]:[5])]:[0,1,2,3,4];
 if(live&&!tabs.includes(7))tabs.unshift(7);
 dock4(tabs);
 if(!tabs.includes(view)){view=tabs[0];$("crumb").textContent=views[view];}
 document.querySelector("nav").innerHTML=tabs.map(i=>(i===0?'<small>Pipeline</small>':i===5&&tabs.length>1?'<small>Team</small>':"")+btn(fieldTeam()&&i===0?"My targets":state.role==="Member"&&i===5?"My tasks":views[i],"view",i,view===i?"active":"")).join("");
 if(compact()){
   const nav=document.querySelector("nav"),active=nav.querySelector(".active");
   if(active)nav.scrollLeft+=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2;
 }
 $("content").dataset.view=view;
 $("syncStatus").textContent=live?state.role==="Admin"?"Google Sheets connected":"": "Device only";
 if(view===7){$("content").innerHTML=home4();return;}
 if(view>=5){
   const title=view===6?"Users":state.role==="Member"?"My tasks":state.role==="Team leader"?"My team":"Members";
   $("content").innerHTML=`<div class="head"><div><p class="kicker">${view===6?"Administration":"Team workspace"}</p><h1>${title}</h1></div>${state.role==="Admin"?'<div class="buttons">'+(view===6?btn("Add VP or LCP","newOfficer")+btn("Add read-only VP","viewer"):"")+btn("Add team member","createMember","","primary")+"</div>":state.role==="VP"&&state.permissions?.team?btn("Add leader or member","createMember","","primary"):""}</div>${view===6?userPage():teamPage()}`;
   return;
 }
 const label=[fieldTeam()?"Assigned to you · "+(state.team.leader||state.team.manager||"Team"): "Partners awaiting their first contact","Track every deal from contact to signature","Scheduled outreach by date","Conversations and outreach by the team","Conversions, department goals and VP activity"][view];
 const headings=[fieldTeam()?"My targets":"Target list","Sales funnel","Follow-ups","Activity log","Performance"];
 const tabData=[["Target list",targets.length],["In the funnel",rows.length-targets.length],["Follow-ups",rows.filter(due).length],["Signed",signed]];
 const strip=tabData.map(([name,count],i)=>`<button data-action="metric" data-id="${i}" class="${i===(view===1&&stage==="CONTRACT_SIGNED"?3:view===3?-1:view)?"selectedMetric":""}">${icon(i===1?"Sales funnel":name)}<span>${name}</span><b>${count}</b></button>`).join("");
 $("content").innerHTML=`<div class="head"><div><h1>${headings[view]}</h1><p>${esc(label)}</p></div>${fieldTeam()?"":state.role==="Admin"?view===4?btn("Edit goals","goals","","primary"):view===0?'<div class="buttons">'+btn("Unassigned","unassigned")+btn("Add target","add","","primary")+"</div>":view===2?btn("Overdue","late"):view===1?btn("Open deals","openDeals"):"":btn("Add target","add","","primary")}</div>
 ${view===0?extraActions4():""}${view===0&&live&&state.role!=="LCP"?'<p class="guide">'+(fieldTeam()?(state.role==="Team leader"?"Assign a teammate or open a partner to record your own outreach.":"Choose Cold call to log an outcome or Email to send a message.")+" After the first contact, open Sales funnel to follow up.":"Choose a responsible VP first. Use Assign to member to hand outreach to a team leader or member.")+'</p>':""}
 ${view===4?performance():view===3?activityList():directory()+'<details class="extraInfo"><summary>Pipeline summary</summary><div class="snapshot">'+summaryPanel(rows)+'<div class="metricstrip">'+strip+'</div></div></details>'}`;

}
function edit(r,assignOnly=false,resume=""){
 const record=r||{ID:crypto.randomUUID(),Status:"ACTIVE","Funnel Stage":"LEAD",Priority:"MEDIUM",...(live&&state.role==="VP"?{Owner:member,Department:welcomeIdentity().unit}:{})};
 const entries={Field:["","Languages","Marketing","IT","Healthcare","Finance","Business","Environmental","Others","Architecture","Travel","Insurance","coworking space","training space"],Owner:["",...vpNames()],Department:["",...baseTargets.map(t=>t.Department)],Priority:["","LOW","MEDIUM","HIGH"],"Funnel Stage":Object.keys(stages).slice(1),"Next follow-up":"date",Notes:"area","Pain Points":"area"};
 if(state.role==="VP"&&state.permissions){entries.Owner=[member];entries.Department=[welcomeIdentity().unit]}
 if(state.role==="Admin")entries["Funnel Stage"]=Object.keys(stages);
 const names=assignOnly?["Owner","Department"]:["Name","Owner","Department","Priority","Phone","Email","City","Field","Next follow-up",...(r&&(funnel(r)||state.role==="Admin")?["Funnel Stage"]:[]),"Pain Points","Notes",...(state.role==="Admin"?["Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations"]:[])];
 const controls=names.map(h=>field(h,h==="Notes"?profile(record).notes:record[h],entries[h]||"text",({Name:"Partner name",Owner:"Responsible VP",City:"Region / city",Field:"Sector",Phone:"Phone number","Funnel Stage":"Sales stage"})[h]||h,h==="Name"||(h==="Owner"&&Boolean(resume))));
 modal(assignOnly?(resume?resume+" · Assign a VP":"Assign "+r.Name):r?"Edit partner":"Add target",'<div class="fields">'+controls.slice(0,9).join('')+'</div>'+(controls.length>9?'<details class="extraInfo" '+(r?'open':'')+'><summary>More details and notes</summary><div class="fields">'+controls.slice(9).join('')+'</div></details>':'')+(assignOnly?'':edit4(record)),async values=>{
   if(values["Funnel Stage"]==="LEAD"&&r&&events(r).some(valid))throw Error("Recorded outreach keeps this partner in the funnel.");
   if(!assignOnly&&!values.Name.trim())throw Error("Enter the partner name.");
   await saveRecord("partners",r,assignOnly?{...record,...values}:merge4(record,values));if(!r)switchView(0);
   if(resume&&values.Owner)return ()=>outreach(state.partners.find(x=>x.ID===r.ID),resume);
  },assignOnly?"Assign VP":r?"Save partner":"Add target");
}
function detail(r){
 const canEdit=!fieldTeam()&&(state.role!=="VP"||!r.Owner||r.Owner===member);
 const log=events(r);
 const stageName=funnel(r)?(stages[r["Funnel Stage"]]&&r["Funnel Stage"]!=="LEAD"?stages[r["Funnel Stage"]]:"Contacted"):"Target";
 const fields=HEADERS.filter(k=>r[k]&&!["ID","Name","Org ID","Owner","Department","Phone","Email","City","Funnel Stage","Next follow-up","Field"].includes(k));
 const extra=fields.length?`<details class="partnerExtra"><summary>Partner details · ${fields.length}</summary><dl>${fields.map(k=>`<div><dt>${esc(k)}</dt><dd>${esc(k==="Notes"?profile(r).notes:r[k])}</dd></div>`).join("")}</dl></details>`:"";
 const actions=actionButtons(r,false);
 const manage=(funnel(r)?stageButton(r):"")+(canEdit?btn("Edit partner","edit",r.ID)+btn(r.Owner?"Change VP":"Assign VP","assign",r.ID):"")+(mayDelegate(r)?assignmentControl(r):"");
 const info=(glyph,label,text)=>`<div>${icon(glyph)}<div><dt>${label}</dt><dd>${esc(text||"Not added")}</dd></div></div>`;
 const email=/^x@x[.]x$/i.test((r.Email||"").trim())?"":r.Email;
 const meta=[r.Department,r.Field,r.City].filter(Boolean).join(" · ");
 modal(r.Name,`<div class="partnerProfile">
 ${actions?`<div class="partnerActions">${actions}${ownWork(r)&&!blocked(r)?btn("Schedule meeting","schedule",r.ID)+btn("Log meeting","Meeting",r.ID)+btn("Follow-up","Follow-up",r.ID):""}</div>`:""}
 <div class="partnerColumns"><section class="partnerSummary">
 <h3>Contact details</h3><dl>${info("Cold call","Phone",r.Phone)}${info("Email","Email",email)}${info("Follow-ups","Next follow-up",r["Next follow-up"]?(isOverdue(r)?"Overdue · ":"")+r["Next follow-up"]:"Not scheduled")}</dl>
 ${kit4(r)}${life6(r)}<h3>Ownership</h3><dl>${info("Users","Responsible VP",r.Owner||"Unassigned")}${info("Members","Assigned teammate",r.delegateName||"Unassigned")}</dl>
 ${manage?`<div class="buttons">${manage}</div>`:""}${extra}</section>
 <section class="partnerLog"><h3>Activity history <span>${log.length}</span></h3>${log.length?timeline(log):`<div class="noTouches">${icon("Activity log")}<strong>No outreach yet</strong><small>Calls, emails and meetings will appear here.</small></div>`}</section></div></div>`);
 const title=$("form").querySelector(".modalhead h2");
 title.innerHTML=`<span class="partnerMark">${esc(initials(r.Name))}</span><span>${esc(r.Name)}<small>${esc(meta)}</small></span><b>${esc(stageName)}</b>`;
 $("form").querySelector(".dismiss").setAttribute("aria-label","Close partner");
}

function pdfInput(){
 return '<label class="wide pdfUpload">Attach PDF (optional) · Max 25 MB · Sent as an attachment<input id="partnerPdf" type="file" accept=".pdf,application/pdf"><small id="pdfStatus" role="status"></small></label><button type="button" id="removePdf" hidden>Remove PDF</button>';
}
function pdfProblem(file){
 if(!file)return "";
 if(file.size>25000000)return "Choose a PDF up to 25 MB.";
 if(!file.size||!/^.{1,116}[.]pdf$/i.test(file.name))return "Choose a non-empty PDF with a filename up to 120 characters.";
 return "";
}
function setupPdf(){
 const input=$("partnerPdf"),remove=$("removePdf");
 input.onchange=()=>{
   const file=input.files[0],problem=pdfProblem(file);
   remove.hidden=!file;
   input.setCustomValidity(problem);
   $("pdfStatus").textContent=problem||(file?file.name+" · "+Math.ceil(file.size/1024)+" KB":"");
 };
 remove.onclick=()=>{input.value="";input.onchange()};
}
async function readPdf(file){
 if(!file)return undefined;
 const problem=pdfProblem(file);
 if(problem)throw Error(problem);
 const bytes=new Uint8Array(await file.arrayBuffer());
 const text=new TextDecoder();
 if(text.decode(bytes.slice(0,5))!=="%PDF-"||!text.decode(bytes.slice(-1024)).includes("%%EOF"))throw Error("This PDF appears incomplete. Choose another file.");
 let raw="";
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {name:file.name,data:btoa(raw)};
}


async function uploadPdf(file){
 if(!file||file.size<=2097152)return readPdf(file);
 const problem=pdfProblem(file);
 if(problem)throw Error(problem);
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-"||!new TextDecoder().decode(bytes.slice(-1024)).includes("%%EOF"))throw Error("Invalid PDF.");
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const upload=crypto.randomUUID(),size=file.size,step=3000000;
 let done=0;
 const count=Math.ceil(size/step);
 for(let start=0;start<count;start+=2){
   await Promise.all(Array.from({length:Math.min(2,count-start)},async(_,i)=>{
     const index=start+i,part=bytes.subarray(index*step,(index+1)*step);
     let raw="";
     for(let n=0;n<part.length;n+=8192)raw+=String.fromCharCode(...part.subarray(n,n+8192));
     await remote("pdfPart",{upload,index,data:btoa(raw)});
     if($("pdfStatus"))$("pdfStatus").textContent="Uploading PDF · "+(++done)+" / "+count;
   }));
 }
 if($("pdfStatus"))$("pdfStatus").textContent="Sending "+file.name+" as an attachment…";
 return {name:file.name,upload,size,digest};
}


let gmail=null;
function connectMailbox(r){
 modal("Connect your Gmail",'<p>Send from <strong>'+esc(state.senderEmail)+'</strong>. Partner replies go straight to your inbox.</p><p class="guide">Allow BcX Connect to send email. We won’t ask to read your inbox. You’ll review the message before sending.</p>',async()=>{
   if(!state.mailClientId)throw Error("Reload the dashboard to connect Gmail.");
   const key="mail-"+crypto.randomUUID();
   sessionStorage.setItem("bcx.mail",JSON.stringify({key,partner:r.ID,to:r.Email,email:state.senderEmail}));
   const query=new URLSearchParams({client_id:state.mailClientId,redirect_uri:location.origin+"/",response_type:"token",state:key,login_hint:state.senderEmail,hd:"aiesec.net",scope:"openid email https://www.googleapis.com/auth/gmail.send"});
   location.assign("https://accounts.google.com/o/oauth2/v2/auth?"+query);
 },"Connect Gmail");
}
function outreach(r,type,schedule=false,session=null){
 if(blocked(r))throw Error("Partner marked do not contact.");
 let draftKey;
 if(!r.Owner)return edit(r,true,type);
 if(!ownWork(r))throw Error("Only the assigned teammate or responsible VP can log outreach.");
 const email=type==="Email",id=crypto.randomUUID(),phone=(r.Phone||"").replace(/[^+\d]/g,"");
 const message="Bonjour,\n\nJe suis "+(live?member:r.Owner)+", membre de l’équipe AIESEC à Thyna. Nous souhaitons échanger avec "+r.Name+" sur vos priorités et explorer une collaboration autour du développement des jeunes.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\n"+(live?member:r.Owner)+"\nAIESEC à Thyna";
 const info=`<p>${esc(r.Name)} · ${esc(live?member:r.Owner)} · ${esc(date(new Date().toISOString()))}</p>`;
 if(email&&(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(r.Email?.trim()||"")||/^x@x\.x$/i.test(r.Email.trim())))return modal("Verify recipient",info+'<p class="msg">Add a valid partner email before sending.</p>'+(fieldTeam()?"<p>Ask your VP to correct the address.</p>":btn("Edit partner","edit",r.ID)));
 if(email&&live&&(!gmail||gmail.email!==state.senderEmail||gmail.until<Date.now()))return connectMailbox(r);
 const form=email?`<p>To ${esc(r.Email)}</p>${live?'<p class="guide">From '+esc(state.senderEmail)+' · Replies go directly to you.</p>':""}${live?"":'<p class="msg">Preview only. Sign in to send and save the email to the team log.</p>'}<div class="fields">${field("subject","AIESEC à Thyna × "+r.Name+" | Proposition de partenariat","text","Subject",true)}${field("nextDate","","date","Next follow-up")}${field("output",message,"area","Message",true)}${pdfInput()}<label class="wide proposalFlag"><input type="checkbox" name="proposal" value="yes"> This email sends a proposal · Move to Proposal after sending</label></div>`:`<p class="sub">${phone?'<a href="tel:'+phone+'">Dial '+esc(r.Phone)+'</a>':"Phone unavailable"}</p><div class="fields">${type==="Meeting"?field("meetingType","",["","Virtual Meeting","Physical Meeting"],"Meeting format",true):""}${field("outcome",schedule?"Meeting booked":"",["","Connected","Interested","No answer","Call back","Meeting booked","Proposal requested","Proposal sent","Negotiation started","Declined","Wrong number","Completed"],"Outcome",true)}${field("nextDate","","date","Next follow-up")}${field("output","","area","Output / conversation notes",true)}${field("proof","","url","Document or proof link")}${planningFields()}</div>`;
 modal(schedule?"Schedule meeting":type,info+form+field("time","","time","Callback time · Tunis"),email&&!live?null:async values=>{
  if(["No show","Rescheduled"].includes(values.minutes6)&&values.outcome==="Completed")throw Error("Select a follow-up outcome for a missed meeting.");
  if(values.minutes6||values.steps6){
   values.output+="\nAttendance: "+values.minutes6+"\nNext steps: "+values.steps6;
   delete values.minutes6;delete values.steps6;
  }
  if(schedule&&!values.output.trim())values.output=values.meetingType;

  if(session&&values.outcome==="Call back"&&(!values.nextDate||!values.time))throw Error("Set a callback date and time.");
  if(!values.output.trim())throw Error("Add the message or outcome notes.");
  const planned=!email&&values.outcome==="Meeting booked";
  if(planned){
   CalendarKit.schedule(values.when,values.duration,values.place);
   values.nextDate=values.nextDate||values.when.slice(0,10);
  }
  if(values.time&&!values.nextDate)throw Error("Choose a callback date.");
  if(values.doc4&&$("partnerPdf").files.length)throw Error("Select one PDF source.");
  if(r.contact4&&!email)values.output=r.contact4+" · "+values.output;
  const attachment=email?(values.doc4?{library:values.doc4}:await uploadPdf($("partnerPdf").files[0])):undefined;
  const saved=await contact({...values,gmailToken:email?gmail?.token:undefined,attachment,type:values.meetingType||type,id,partnerId:r.ID,owner:r.Owner,to:(r.Email||"").trim()}).catch(err=>{if(email&&/connect Gmail/i.test(err.message))gmail=null;throw err});if(draftKey)sessionStorage.removeItem(draftKey);if(session){
   session.done++;
   if(!saved?.stageWarning&&!saved?.meeting)return ()=>nextCall6(session);
  }
  switchView(1);
  if(saved?.stageWarning||saved?.meeting)return ()=>{
   if(saved.meeting)calendarPanel(saved.eventId);
   if(saved.stageWarning)$("notice").textContent="Outreach saved. Stage update unconfirmed. Refresh and check the stage before changing it manually.";
  };
 },email?"Send email":"Log "+type.toLowerCase());
 if(email){setupPdf();draftKey=compose4(r)}
 if(session){
   callPanel6(session,r,phone);
   const f=$("form").elements;
   f.outcome.addEventListener("change",()=>{if(f.outcome.value==="No answer"&&!f.nextDate.value)f.nextDate.value=offset6(1)});
  }
 if(type==="Meeting"&&!schedule)$("form").elements.output.closest("label").insertAdjacentHTML("afterend",field("minutes6","",["","Attended","Rescheduled","No show"],"Attendance")+field("steps6","","text","Next action and owner"));
 if((compact()||session)&&!schedule&&["Cold call","Follow-up"].includes(type))callShortcuts();
 if(schedule){
  const f=$("form").elements;
  f.outcome.closest("label").hidden=true;
  f.output.required=false;
  f.output.closest("label").firstChild.textContent="Agenda (optional)";
  f.proof.closest("label").hidden=true;
  f.nextDate.closest("label").hidden=true;
  $("form").querySelector(".sub")?.remove();
 }
 if(!email){
  if(!session)$("form").querySelector('[type="submit"]').dataset.normal="Log "+type.toLowerCase();
  updatePlanning();
 }
}

function myMeetings(){
 return state.activities.filter(e=>e.meeting&&e.actorId===state.team?.self&&e.meeting.end>Date.now())
 .map(e=>({...e.meeting,title:"BcX · "+e.Partner,id:e["Event ID"],created:Date.parse(e["Recorded at"])}))
 .sort((a,b)=>a.start-b.start);
}
const localMeetingTime=e=>new Date(e.start).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Tunis"});
function calendarPanel(id){
 const list=myMeetings().filter(e=>!id||e.id===id);
 modal(id?"Meeting scheduled":"My calendar",list.map(e=>{
   const params=new URLSearchParams({action:"TEMPLATE",text:e.title,dates:CalendarKit.stamp(e.start)+"/"+CalendarKit.stamp(e.end),location:e.place});
   return '<section class="planning"><strong>'+esc(e.title)+'</strong><p>'+esc(localMeetingTime(e))+' · Tunis · '+(e.end-e.start)/60000+' min</p><p>'+esc(e.place)+'</p>'+
    (e.invite?'<p>'+(e.invite==="sent"?"Google Calendar invitation sent from Zied. Please RSVP.":"Invitation queued from Zied. Bookings are checked every 5 minutes.")+'</p>':"")+
    (e.start-Date.now()<3600000?'<p>Less than an hour away. Set an immediate reminder instead.</p>':'')+
    '<div class="buttons">'+btn("Download .ics","ics",e.id,"primary")+'<a target="_blank" rel="noopener noreferrer" href="https://calendar.google.com/calendar/render?'+esc(params.toString())+'">Add to Google Calendar ↗</a></div></section>';
 }).join("")+(list.length?'<p>Use manual import only if you need a backup. To avoid duplicates, accept the invitation instead. Check your own calendar notification is set to 1 hour before.</p>':'<p>No upcoming meetings. Open an assigned partner to schedule one.</p>')+
 '<section class="planning"><h3>Automatic updates</h3><p>Subscribe once to your private BcX calendar. Updates can take hours, so use the file for short notice. Only your own meetings are included.</p>'+btn("Set up calendar","subscription")+'</section>');
}
async function subscription(rotate=false){
 if(rotate&&!confirm("Disable the old link? You will need to subscribe again."))return;
 const {key}=await remote(rotate?"renewCalendar":"calendar");
 if(!$("dialog").open)return;
 const link=location.origin+"/api/crm?calendar="+key;
 modal("Subscribe to BcX Connect",'<p>Anyone with this private link can read your meeting titles, times and locations. Keep it private.</p><section class="planning"><label>Your subscription link<input readonly id="feedLink" value="'+esc(link)+'"></label><div class="buttons">'+btn("Copy link","copyFeed","","primary")+'<a href="'+esc(link.replace("https:","webcal:"))+'">Open calendar app ↗</a></div></section><p>In Google Calendar on a computer, go to Other calendars → + → From URL. Paste the link and select Add calendar. Leave public access off.</p><p>In this calendar’s settings, set event notifications to 1 hour before. Allow notifications on your device. Calendar apps control refresh times and may ignore embedded alerts.</p>'+btn("Replace private link","rotateFeed"));
}
function downloadMeeting(id){
 const e=myMeetings().find(e=>e.id===id);
 if(!e)throw Error("Meeting unavailable. Refresh the calendar.");
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([CalendarKit.file([e])],{type:"text/calendar;charset=utf-8"}));
 a.download="BcX-meeting.ics";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}
function planningFields(){
 return '<section class="planning wide" id="planning" hidden><strong>Schedule in Tunisia time (UTC+1)</strong><div class="fields">'+field("when","","datetime-local","Date and time",true)+field("duration","60",["15","30","45","60","90","120"],"Minutes",true)+field("place","","text","Location or video link")+'</div><p>Zied’s calendar will invite you at your account email. Please RSVP and check your 1-hour reminder. The partner won’t receive an invitation.</p></section>';
}
function updatePlanning(){
 const panel=$("planning");
 if(!panel)return;
 const active=$("form").elements.outcome.value==="Meeting booked";
 panel.hidden=!active;
 panel.querySelectorAll("input,select").forEach(el=>el.disabled=!active);
 const submit=$("form").querySelector('[type="submit"]');
 if(submit)submit.textContent=active?"Save & view calendar":submit.dataset.normal||"Log activity";
}
$("form").addEventListener("change",e=>{if(e.target.name==="outcome")updatePlanning()});


async function initGoogle(){
 if(window.BCX_LOCAL||window.BCX_BOUND||live)return;
 const box=$("googleAccess"),button=$("googleButton");
 box.hidden=false;
 const start=document.createElement("button");
 start.type="button";
 start.style.cssText="display:flex;align-items:center;justify-content:center;gap:12px;width:100%;background:white;color:#1f1f1f;border-radius:24px;font-size:15px;font-weight:600;padding:13px";
 start.innerHTML='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.32v2.76h3.57c2.09-1.92 3.28-4.75 3.28-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05a6.6 6.6 0 0 1-6.16-4.56H2.15v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.07a6.65 6.65 0 0 1 0-4.14V7.09H2.15a11 11 0 0 0 0 9.82Z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.85 6.09l3.69 2.84A6.6 6.6 0 0 1 12 5.38Z"/></svg>Sign in with Google';
 button.replaceChildren(start);
 start.onclick=async()=>{
   start.disabled=true;
   $("loginError").textContent="Connecting to Google…";
   try{
     const {clientId,nonce}=await remote("googleConfig",{},AbortSignal.timeout(15000));
     if(!clientId||!nonce)throw Error("Google sign-in is unavailable. Refresh or contact Zied.");
     const state=crypto.randomUUID();
     sessionStorage.setItem("bcx.signin",state);
     const params=new URLSearchParams({client_id:clientId,nonce,state,scope:"openid email profile",response_type:"id_token",redirect_uri:location.origin+"/",prompt:"select_account",hd:"aiesec.net"});
     location.assign("https://accounts.google.com/o/oauth2/v2/auth?"+params);
   }catch(err){start.disabled=false;$("loginError").textContent=err.message}
 };
}
window.addEventListener("pageshow",e=>{if(e.persisted&&!live)location.reload()});
async function openWorkspace(){
 const status=$("loginError"),slot=$("googleButton"),admin=$("submitLogin");
 const reminder=new URLSearchParams(location.search).get("reminder");
 if(reminder)sessionStorage.setItem("bcx.reminder",reminder.slice(0,160));
 const params=new URLSearchParams(location.hash.slice(1));
 const mail=params.get("state")?.startsWith("mail-");
 let resume;
 if(mail||params.has("access_token")){
   history.replaceState(null,"","/");
   resume=JSON.parse(sessionStorage.getItem("bcx.mail")||"null");
   sessionStorage.removeItem("bcx.mail");
   if(resume&&resume.key===params.get("state")&&params.get("access_token")&&params.get("scope")?.split(" ").includes("https://www.googleapis.com/auth/gmail.send")){
     gmail={token:params.get("access_token"),email:resume.email,until:Date.now()+1000*(Number(params.get("expires_in")||3600)-60)};
   }else gmail=null;
 }
 const callback=!mail&&(params.has("id_token")||params.has("error"));
 admin.disabled=true;
 slot.replaceChildren();
 status.style.color="#d5d9e6";
 let checking=callback,next;
 try{
   if(callback){
     history.replaceState(null,"","/");
     const expected=sessionStorage.getItem("bcx.signin");
     sessionStorage.removeItem("bcx.signin");
     if(!expected||params.get("state")!==expected)throw Error("Google sign-in expired. Try again.");
     if(!params.get("id_token"))throw Error("Google sign-in was cancelled or denied. Try again.");
     status.textContent="Verifying your AIESEC account…";
     const session=await remote("googleLogin",{credential:params.get("id_token"),sessionOnly:true,bootstrap:true},AbortSignal.timeout(18000));
     if(!session.authenticated)throw Error("Refresh and sign in again.");
     next=session.dashboard;checking=false;
   }
   status.textContent=callback?"Signed in. Loading your dashboard…":"Opening your workspace…";
   const slow=setTimeout(()=>{status.textContent="Still loading your dashboard. You can stay on this page."},6500);
   try{next??=await remote("read",callback?{prime:true}:{bootstrap:true},AbortSignal.timeout(30000));}finally{clearTimeout(slow)}
   member=next.member;state=next;live=true;lastRead6=next.refreshPending?0:Date.now();
   status.textContent="";
   switchView(7);openReminder();
   if(mail){
     const partner=state.partners?.find(x=>x.ID===resume?.partner);
     if(gmail&&state.senderEmail===gmail.email&&partner&&ownWork(partner)){const c=profile(partner).contacts.find(c=>c.Email===resume.to);if(resume.to===partner.Email||c)outreach(c?{...partner,Email:c.Email,contact4:c.Name}:partner,"Email");else detail(partner);}
     else modal("Email","<p>No message sent. Open the partner and choose Email to continue with your AIESEC account.</p>");
   }
   if(next.refreshPending){
     $("syncStatus").textContent="Updating…";
     checkForTeamChanges();
   }
 }catch(error){
   live=false;
   render();
   status.style.color="";
   status.textContent=error.status===401&&!callback?"":error.name==="TimeoutError"?
      (checking?"Google verification timed out. Sign in again.":"Dashboard loading timed out. Retry without signing in again."):error.message;
   if(!checking&&error.status!==401){
     const retry=document.createElement("button");
     retry.type="button";retry.textContent="Retry dashboard";retry.onclick=openWorkspace;
     slot.replaceChildren(retry);
   }
 }finally{admin.disabled=false}
}
async function googleSetup(){
 const {clientId}=await remote("googleConfig",{},AbortSignal.timeout(15000));
 modal("Google sign-in",`<p>Only active team accounts can sign in. Use a Web application client from <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Google Auth Platform</a>.</p>
 <p>Authorized redirect URLs (include the final slash)</p><p>https://bcx-connect-thyna.vercel.app/<br>https://bcx-partner-desk.vercel.app/</p>
 ${field("clientId",clientId,"text","Public Google client ID")}
 <p>Never enter a client secret. The team uses Google sign-in. Changing the ID affects everyone.</p>`,async v=>{
   await remote("googleSetup",{clientId:v.clientId.trim()});
 },"Save Google settings");
}


function portrait11(badge=""){
 if(!state.photo)return badge;
 return '<span class="portrait11"><img class="self11" referrerpolicy="no-referrer" alt="Your Google profile photo" src="'+esc(state.photo)+'" onerror="this.parentElement.classList.add(&quot;missing11&quot;);this.remove()">'+(badge||'<b class="avatar">'+initials(member)+'</b>')+'</span>';
}
function profilePic(){
 return (state.photo?`<img class="accountPhoto" referrerpolicy="no-referrer" src="${esc(state.photo)}" alt="" onerror="this.remove()">`:"")+`<b class="avatar">${initials(member)}</b>`;
}
const canPush=()=>window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
async function phoneSubscription(){
 if(!canPush())return null;
 const reg=await navigator.serviceWorker.getRegistration("/");
 return reg?.pushManager.getSubscription();
}
async function removePhone(){
 const sub=await phoneSubscription();
 if(!sub)return;
 try{await remote("phone",{mode:"off",subscription:sub.toJSON()},AbortSignal.timeout(6000))}
 finally{await sub.unsubscribe()}
}
async function phoneSettings(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;
 const installed=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone;
 const blurb=`<p>Reminders reach this device even when BcX Connect is closed. Meeting alerts go to the person who booked them. Follow-ups and callbacks go to the assigned teammate, or the VP if unassigned.</p><div class="notifyRows"><div>Meetings <strong>1 hour before</strong></div><div>Callbacks <strong>10 minutes before</strong></div><div>Untimed follow-ups <strong>09:00 Tunis</strong></div></div>`;
 if(ios&&!installed)return modal("Install on iPhone or iPad",blurb+"<p>In Safari, tap Share → Add to Home Screen. Open BcX Connect from that icon, sign in, then tap the bell and enable notifications. Requires iOS or iPadOS 16.4 or later.</p>");
 if(!canPush())return modal("Phone reminders",blurb+"<p>This browser does not support background alerts here. Try Chrome on Android or install from Safari on iPhone.</p>");
 modal("Phone reminders",blurb+'<p id="pushStatus" role="status">Checking this device…</p><div class="kit4" id="pushControls"></div>');
 const status=$("pushStatus"),controls=$("pushControls");
 try{
 const reg=await navigator.serviceWorker.register("/sw.js");
 await navigator.serviceWorker.ready;
 const sub=await reg.pushManager.getSubscription();
 const info=await remote("phone",{mode:"key",endpoint:sub?.endpoint});
 const enabled=info.enabled&&Notification.permission==="granted";
 status.textContent=Notification.permission==="denied"?"Notifications are blocked. Allow them in your device or browser settings and reopen this panel.":enabled?"On for this device. Signing out disconnects reminders.":"Off on this device. Only enable on a personal device.";
 controls.innerHTML=enabled?'<button type="button" class="primary" id="testPhone">Send test</button><button type="button" id="offPhone">Turn off</button>':Notification.permission!=="denied"?'<button class="primary" type="button" id="onPhone">Enable notifications</button>':"";
 controls.onclick=async event=>{
 const action=event.target.closest("button")?.id;if(!action)return;
 const buttons=[...controls.querySelectorAll("button")];buttons.forEach(b=>b.disabled=true);
 try{
 if(action==="onPhone"){
   if(await Notification.requestPermission()!=="granted")throw Error("Allow notifications in your browser settings to continue.");

   const key=Uint8Array.from(atob(info.key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
   if(sub)await sub.unsubscribe();
   const created=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   await remote("phone",{mode:"on",subscription:created.toJSON()});
   return phoneSettings();
 }
 if(action==="offPhone"){await removePhone();return phoneSettings()}
 await remote("phone",{mode:"test",subscription:sub.toJSON()});
 status.textContent="Test accepted by your push service. Check your notifications.";
 }catch(err){status.textContent=err.message}
 finally{buttons.forEach(b=>b.disabled=false)}
 };
 }catch(err){status.textContent="Could not connect this device. "+err.message}
}
function openReminder(){
 const id=new URLSearchParams(location.search).get("reminder")||sessionStorage.getItem("bcx.reminder");
 if(!id||!live||state.refreshPending)return;
 sessionStorage.removeItem("bcx.reminder");
 history.replaceState(null,"","/");
 const r=state.partners.find(row=>row.ID===id);
 if(r&&state.role!=="Viewer")detail(r);
 else $("notice").textContent="This reminder is no longer assigned to you.";
}

function workspace(){
 const me=state.photo?'<div class="identity">'+portrait11()+'<strong>'+esc(member)+'</strong></div>':"";
 if(window.BCX_LOCAL)return modal("Offline copy","Edits in this file stay on this device.");
 if(live){
   if(state.role==="Viewer")return modal("Team workspace",me+btn("Sign out","logout"));
   if(state.role!=="Admin")return modal("Team workspace",me+`<p>Signed in as ${esc(member)} · ${esc(profileTitle())}</p>${btn("Phone reminders","phone5")} ${btn("My calendar","calendar")} ${btn("Sign out","logout")}`);
   modal("Team workspace",me+`<p>Signed in as ${esc(member)}. Changes save automatically to Google Sheets.</p><p class="sub"><a href="${esc(state.sheet)}" target="_blank" rel="noopener">Open workbook ↗</a></p>${btn("Google sign-in","googleSetup")} ${btn("Phone reminders","phone5")} ${btn("My calendar","calendar")} ${btn("Sign out","logout")}`);
   return;
 }
 }
$("connection").onclick=workspace;
$("form").onsubmit=async e=>{
 e.preventDefault();if(!submitAction||$("form").getAttribute("aria-busy")==="true")return;
 $("form").setAttribute("aria-busy","true");
 const buttons=[...$("form").querySelectorAll("button")],values=Object.fromEntries(new FormData(e.target));
 buttons.forEach(b=>b.disabled=true);
 const submit=$("form").querySelector('button[type="submit"]');
 const originalLabel=submit?.textContent;
 if(submit)submit.textContent=originalLabel==="Send email"?"Sending…":"Saving…";
 try{const resume=await submitAction(values);$("dialog").close();render();$("notice").textContent=live?(values.subject?"Email sent.":"Changes saved."):"Device only · Edits stay in this browser.";if(resume)resume();}
 catch(err){$("error").textContent=err.message;}
 finally{$("form").removeAttribute("aria-busy");buttons.forEach(b=>b.disabled=false);if(submit)submit.textContent=originalLabel;}
};
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b)return;
 const {action,id}=b.dataset,r=state.partners.find(r=>r.ID===id);
 $("notice").textContent="";
 try{
 switch(action){
 case "session6":start6();break;
 case "desk6":tools6(id);break;
 case "life6":contract6(r);break;
 case "pickOutcome":{
  const f=$("form").elements;
   f.outcome.value=id;updatePlanning();
   if(id==="No answer"&&!f.nextDate.value)f.nextDate.value=offset6(1);
   if(!f.output.value.trim()&&id==="No answer")f.output.value="No answer";
   else if(id!=="No answer"&&f.output.value==="No answer")f.output.value="";
   break;
 }
 case "pickDate":{
   const d=new Date(today()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(id));
   $("form").elements.nextDate.value=d.toISOString().slice(0,10);break;
 }
 case "daily":switchView(2);if(state.role==="VP")owner=member;scheduleRange=id;render();window.scrollTo(0,0);break;
 case "range":overdueOnly=false;scheduleRange=id;page=0;render();break;
 case "clear":query=owner=dept=stage="";page=0;render();break;
 case "goals":modal("Department goals",goalRows(state.targets,state.partners));break;
 case "reviewVP":reviewVP(id);break;
 case "vpMembers":$("dialog").close();teamVP=id;switchView(5);break;
 case "lateJobs":{
   const jobs=state.team.tasks.filter(t=>t.status!=="Done"&&t.due<today());
   modal("Overdue tasks",jobs.length?jobs.map(t=>`<div class="job split"><div>${esc(t.title)}<br><small>${esc(state.team.people.find(x=>x.id===t.person)?.name)} · ${esc(t.due)}</small></div>${btn("Manage","manage",t.id)}</div>`).join(""):"<p>No overdue tasks.</p>");break;
 }
 case "unassigned":switchView(0);owner="Unassigned";render();break;
 case "vpPartners":case "allPartners":case "openDeals":{
   const matches=state.partners.filter(x=>x.ID&&(action==="allPartners"|| (action==="vpPartners"?x.Owner===id:funnel(x)&&!won(x)&&x["Funnel Stage"]!=="LOST")));
   modal(action==="openDeals"?"Open deals":action==="vpPartners"?id:"All partners",matches.length?matches.map(x=>`<div class="job split"><div>${esc(x.Name)}<br><small>${esc(x.Owner||"Unassigned")} · ${esc(stages[x["Funnel Stage"]]||"Target")}</small></div>${btn("Review","detail",x.ID)}</div>`).join(""):"<p>No partners in this group.</p>");break;
 }
 case "assignTarget":assignTargetTo(id);break;
 case "delegate":delegatePartner(r);break;
 case "report":memberReport(id);break;
 case "manage":
   if(state.role==="LCP"){
    const task=state.team.tasks.find(t=>t.id===id);
    if(task)modal(task.title,"<p>"+esc(task.status)+" · Due "+esc(task.due)+"</p>"+task.updates.map(u=>"<p>"+esc(u.by)+" · "+esc(u.status)+"<br>"+esc(u.note)+"</p>").join(""));
    break;
   }
   teamDialog(action,id);syncLeader();break;
 case "deleteAccount":case "setLeader":case "newOfficer":case "viewer":case "access":case "editMember":case "createMember":case "transfer":case "removeUser":case "restoreUser":case "task":case "progress":teamDialog(action,id);syncLeader();break;
 case "close":$("dialog").close();break;
 case "pick":{focused=id;const pane=document.querySelector(".spotList"),pos=pane?.scrollTop;render();if(pos)document.querySelector(".spotList").scrollTop=pos;break;}
 case "mode":mode=id;render();break;
 case "finder":quickFind();break;
 case "jump":$("dialog").close();switchView(+id);break;
 case "pan":document.querySelector(".board").scrollBy({left:Number(id)*(document.querySelector(".lane").offsetWidth+12),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});break;
 case "layout":layout=id;page=0;render();break;
 case "homeList":switchView(+id);if(state.role==="VP"){owner=member;render();}window.scrollTo(0,0);break;
 case "view":$("dialog").close();switchView(+id);window.scrollTo(0,0);break;
 case "metric":
   if(id==="3"){switchView(1);stage="CONTRACT_SIGNED";render();}
   else switchView(+id);
   break;
 case "period":period=Number(id);render();break;
 case "late":
   $("dialog").close();switchView(2);owner=id;overdueOnly=true;render();break;
 case "day":modal(id,timeline(reportEvents().items.filter(e=>e.day===id).reverse()));break;
 case "inspect":{
   const list=reportEvents().items.filter(e=>e["Responsible VP"]===id).reverse();
   const count=state.partners.filter(r=>r.Owner===id&&isOverdue(r)).length;
   modal(id,`<div class="split"><h3>Last ${period} days</h3>${count?btn(count+" overdue","late",id,"late"):""}</div>${timeline(list)}`);
   break;
 }
 case "next":page++;render();break;
 case "prev":page--;render();break;
 case "setStage":setDealStage(r);break;
 case "detail":detail(r);break;
 case "queue4":modal(id==="Priority"?"Outreach queue":id,queueList(queueRows(id)));break;
 case "more4":modal("Workspace",'<div class="kit4">'+$("dock4").dataset.tabs.split(",").map(i=>btn(views[i],"jump",i)).join("")+"</div>");break;
 case "person4":$("more4").insertAdjacentHTML("beforeend",person4());break;
 case "remove4":b.closest("fieldset").remove();break;
 case "call4":case "mail4":{
 const [rid,index]=id.split("|"),row=state.partners.find(x=>x.ID===rid),c=profile(row).contacts[index-1];
 outreach({...row,Email:c.Email,Phone:c.Phone,contact4:c.Name||c.Phone},action==="mail4"?"Email":"Cold call");break;}
 case "stop4":modal("Stop outreach?",'<p>Pause calls, emails and follow-ups for '+esc(r.Name)+' across the team.</p>',async()=>{await remote("stop4",{partnerId:r.ID});r.Status="DO NOT CONTACT";state={...state,partners:state.partners.map(p=>p.ID===r.ID?r:p)}},"Do not contact");break;
 case "library4":proposal4();break;
 case "delDoc4":modal("Remove proposal?","This removes the shared PDF from your team library.",async()=>{state.library=await remote("library4",{remove:id})},"Remove");break;
 case "report4":report4();break;
 case "batch4":assign4();break;
 case "import4":modal("Import targets",'<p>CSV or XLSX, first sheet. Include a Name column. Optional columns are Phone, Email, Department, City and Field. Keep phone numbers as text.</p><input id="batchFile" type="file" accept=".csv,.xlsx" required>',()=>import4($("batchFile").files[0]),"Preview rows");break;
 case "csv4":break;
 case "add":edit();break;
 case "edit":edit(r);break;
 case "assign":edit(r,true);break;
 case "refresh":{
   b.disabled=true;b.textContent="Updating…";
   try{await refresh();lastRead6=Date.now();if($("dialog").open)$("dialog").close();render();$("notice").textContent="Up to date."}
   finally{b.disabled=false;b.textContent="Refresh"}
   break;
 }
 case "calendar":calendarPanel();break;
 case "subscription":await subscription();break;
 case "rotateFeed":await subscription(true);break;
 case "copyFeed":$("feedLink").select();await navigator.clipboard.writeText($("feedLink").value);b.textContent="Copied";break;
 case "ics":downloadMeeting(id);break;
 case "schedule":outreach(r,"Meeting",true);break;
 case "workspace":workspace();break;
 case "googleSetup":await googleSetup();break;
 case "phone5":await phoneSettings();break;
 case "logout":await removePhone().catch(()=>{});for(const k of Object.keys(sessionStorage))if(k.startsWith("draft4:"))sessionStorage.removeItem(k);gmail=null;teamVP="";await remote("logout");window.google?.accounts?.id?.disableAutoSelect();$("googleButton").replaceChildren();$("googleAccess").hidden=true;member="";live=false;state=localState();$("dialog").close();switchView(0);initGoogle();break;
 case "goal":{
 const t=state.targets.find(x=>x.Department===id);
 modal(id+" · "+t["Department owner"],'<div class="fields">'+field("Signed target",t["Signed target"],"number")+'</div>',v=>saveRecord("targets",t,{...t,...v}));break;
 }
 default:if(r)outreach(r,action);
 }
 }catch(err){($("dialog").open?$("error"):$("notice")).textContent=err.message;}
});
document.addEventListener("input",e=>{
 if(e.target.id==="logQuery"){historyTerm=e.target.value;$("logResults").innerHTML=historyResults();return;}
 if(e.target.id!=="query")return;
 const pos=e.target.selectionStart;query=e.target.value;page=0;render();$("query").focus();$("query").setSelectionRange(pos,pos);
});
document.addEventListener("change",async e=>{
 if(e.target.name==="department"&&$("vpRights")){
   $("vpRights").hidden=e.target.value==="LCP";$("lcpRights").hidden=e.target.value!=="LCP";
 }
 if(e.target.name==="Owner"&&$("form").elements.Department&&!$("form").elements.Department.value){
   $("form").elements.Department.value=state.units?.find(u=>u.name===e.target.value)?.department||baseTargets.find(t=>t["Department owner"]===e.target.value)?.Department||"";
 }
 if(["role","vp"].includes(e.target.name))syncLeader();
 const {id,value}=e.target;
 if(id==="teamVP")teamVP=value;else if(id==="owner")owner=value;else if(id==="dept")dept=value;else if(id==="stage")stage=value;else return;
 page=0;render();
});
$("reveal").onclick=()=>{
 const show=$("password").type==="password";
 $("password").type=show?"text":"password";
 $("reveal").textContent=show?"Hide":"Show";
};
$("signin").onsubmit=async e=>{
 e.preventDefault();
 const button=$("submitLogin");
 button.disabled=true;button.textContent="Signing in…";
 $("loginError").textContent="";
 try{
   await signIn($("email").value.trim(),$("password").value);
   $("password").value="";
   switchView(7);openReminder();
 }catch(error){$("loginError").textContent=error.message;}
 finally{button.disabled=false;button.textContent="Sign in ↗";}
};

document.addEventListener("keydown",e=>{
 if(state.role==="Viewer")return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!document.body.classList.contains("locked")&&!$("dialog").open){
   e.preventDefault();quickFind();
 }
});
$("orbit").innerHTML=mascot();
render();
if(!window.BCX_LOCAL)openWorkspace();

let refreshing=false;
async function checkForTeamChanges(){
  if(!live||refreshing||document.hidden||$("dialog").open||document.activeElement?.matches("input,textarea,select"))return;
  const before=state;
  refreshing=true;
  try{
    const snapshot=await remote("read",{prime:!!before.refreshPending},AbortSignal.timeout(30000));
    if(!live||state!==before||$("dialog").open||document.activeElement?.matches("input,textarea,select"))return;
    lastRead6=Date.now();
    if(JSON.stringify(snapshot)!==JSON.stringify(before)){
      state=snapshot;
      render();openReminder();
    }
    $("syncStatus").textContent=state.role==="Admin"?"Google Sheets connected":"";
  }catch{
    if(live)$("syncStatus").textContent="Refresh failed · Retrying";
  }finally{refreshing=false;}
}
if(!window.BCX_LOCAL){
  setInterval(checkForTeamChanges,60000);
  document.addEventListener("visibilitychange",checkForTeamChanges);
}

// Work through a fixed list. Dialing never writes an activity.
function fr6(){return localStorage.getItem("bcx.guide")==="fr"}
function dial6(r){return String(r.Phone||"").replace(/[^0-9+]/g,"")}
function daily6(){
 const key="bcx.goal:"+state.team.self;
 const goal=Number(localStorage.getItem(key))||0;
 const done=new Set(state.activities.filter(e=>valid(e)&&e.Type==="Cold call"&&(e.actorId?e.actorId===state.team.self:(e.Actor||e["Responsible VP"])===member)&&Number.isFinite(Date.parse(e["Recorded at"]))&&tunisDay.format(new Date(e["Recorded at"]))===today()).map(e=>e["Partner ID"])).size;
 return {key,done,goal};
}
function progress6(){
 const {done,goal}=daily6();
 return '<p>'+done+(goal?" / "+goal:"")+' distinct partners called today'+(goal&&done>=goal?" · ★ Goal met":"")+'</p>'+(goal?'<progress style="accent-color:#ff4545;max-width:100%" aria-label="Daily calls" value="'+Math.min(done,goal)+'" max="'+goal+'"></progress>':"");
}
function callable6(){
 return queueRows("Priority").filter(r=>ownWork(r)&&r.Owner&&(state.role!=="VP"||!r.delegate)&&/^\+?\d{8,15}$/.test(dial6(r))&&!(callbackAt(r)>today()+" "+tunisTime()));
}
function start6(){
 if(state.refreshPending)return modal("Updating your list","Wait for the latest assignments before calling.");
 const ids=callable6().map(r=>r.ID);
 nextCall6({ids,total:ids.length,done:0,skip:0});
}
function nextCall6(s){
 while(s.ids.length){
  const id=s.ids.shift(),r=state.partners.find(x=>x.ID===id);
  if(r&&ownWork(r)&&!blocked(r)&&!closed(r))return outreach(r,"Cold call",false,s);
  s.skip++;
 }
 modal("Session complete",'<div class="pulse6"><strong>'+s.done+' logged · '+s.skip+' skipped</strong><p>Skipped partners stay in your queue.</p></div>'+btn("Close","close"));
}
function callPanel6(s,r,phone){
 const form=$("form"),prev=events(r).find(valid),f=form.elements;
 const panel=document.createElement("section");
 panel.className="pulse6";
 panel.innerHTML='<div class="line4"><b>Call '+(s.total-s.ids.length)+' / '+s.total+'</b><button type="button" id="skip6">Skip →</button></div><progress max="'+s.total+'" value="'+(s.total-s.ids.length-1)+'"></progress><h3>'+esc(r.Name)+'</h3><p>'+esc([profile(r).who,r.Department,prev?prev.Outcome:"First attempt"].filter(Boolean).join(" · "))+'</p><a class="dial6" href="tel:'+phone+'">'+(fr6()?"Appeler":"Call")+' '+esc(r.Phone)+'</a><details><summary>'+(fr6()?"Guide d’appel":"Call guide")+'</summary><p>'+esc(fr6()?"Bonjour, ici "+member+" d’AIESEC à Thyna. Qui gère vos partenariats ? Pourrions-nous échanger quinze minutes cette semaine ?":"Hi, this is "+member+" from AIESEC in Thyna. Who handles partnerships? Could we schedule 15 minutes this week to discuss your priorities?")+'</p><p>'+esc(prev?.Output?.slice(0,360))+'</p></details>'+btn("Do not contact","stop4",r.ID);
 form.querySelector(".modalhead").after(panel);
 panel.nextElementSibling.hidden=true;
 form.querySelector(".sub")?.remove();
 $("skip6").onclick=()=>{if(!f.output.value||confirm("Discard this note and skip?")){sessionStorage.removeItem(key);nextCall6(s)}};
 form.querySelector('[type="submit"]').dataset.normal=s.ids.length?"Save & next":"Finish session";
 const key="draft4:call:"+state.team.self+":"+r.ID;
 const stored=sessionStorage.getItem(key);
 if(stored)f.output.value=stored;
 f.output.oninput=()=>sessionStorage.setItem(key,f.output.value);
 const submit=submitAction;
 submitAction=async v=>{const resume=await submit(v);sessionStorage.removeItem(key);return resume};
}
function offset6(days,day=today()){
 return new Date(Date.parse(day+"T12:00:00Z")+days*86400000).toISOString().slice(0,10);
}
function contractOf6(r){return profile(r).delivery6||{}}
function needs6(r){
 const c=contractOf6(r);
 return won(r)&&c.status!=="Ended"&&(!c.end||c.end<=offset6(rules6().renewal)||c.status!=="Delivered"&&c.deadline&&c.deadline<=today());
}
function life6(r){
 const m=profile(r),c=contractOf6(r);
 if(!won(r)){
  if(blocked(r)||closed(r)||m.heat)return "";
  const last=events(r).find(valid),stage=r["Funnel Stage"];
  const suggested=["NEGOTIATION","PROPOSAL","FIRST_MEETING","MET","INTERESTED"].includes(stage)?"Hot":stage==="CONNECTED"?"Warm":last&&Date.parse(last["Recorded at"])<Date.now()-30*86400000?"Inactive":"Cold";
  return '<p class="guide">Suggested temperature · '+suggested+'</p>';
 }
 const link=/^https:\/\//i.test(c.url||"")?'<a class="wa6" target="_blank" rel="noreferrer" href="'+esc(c.url)+'">Agreement ↗</a>':"";
 return '<div class="pulse6"><b>'+esc(c.status||"Set up delivery")+'</b><p>'+esc([c.offer,c.lead,c.deadline&&"Due "+c.deadline,c.end&&"Expires "+c.end,c.tasks,c.feedback].filter(Boolean).join(" · "))+'</p>'+link+(state.role==="Admin"||state.role==="VP"&&ownWork(r)?btn("Manage delivery","life6",r.ID):"")+'</div>';
}
function contract6(r){
 if(!r||!won(r)||!(state.role==="Admin"||state.role==="VP"&&ownWork(r)))return;
 const c=contractOf6(r);
 const fields=[["lead","Delivery lead","text"],["offer","Package / contribution","text"],["start","Start","date"],["end","Expiry","date"],["deadline","Next deliverable due","date"],["status","Delivery",["Planned","In progress","Delivered","Renewal discussion","Renewed","Ended"]],["url","Team-visible agreement link","url"],["tasks","Commitments and next steps","area"],["feedback","Partner feedback","area"]];
 modal(r.Name+" · Delivery",'<div class="fields">'+fields.map(([k,label,type])=>field(k,c[k]||"",type,label,["lead","start","end","offer"].includes(k))).join("")+'</div>',async values=>{
  if(values.end<values.start)throw Error("Expiry must follow the start date.");
  if(values.url&&!/^https:\/\//i.test(values.url))throw Error("Use a secure HTTPS link.");
  await saveRecord("partners",r,{...r,Notes:pack4({...profile(r),delivery6:values})});
  return ()=>detail(state.partners.find(x=>x.ID===r.ID));
 },"Save delivery");
}
function risk6(rows){
 const cutoff=Date.now()-rules6().proposal*86400000;
 const groups=[["Proposals waiting "+rules6().proposal+"+ days",r=>r["Funnel Stage"]==="PROPOSAL"&&Date.parse(events(r).find(valid)?.["Recorded at"])<cutoff],["Meeting report missing",r=>r["Funnel Stage"]==="FIRST_MEETING"&&events(r).some(e=>e.meeting?.end<Date.now())&&!events(r).some(e=>e.meeting?.end>=Date.now())],["No next step",r=>funnel(r)&&!due(r)],["New targets waiting "+rules6().untouched+"+ days",r=>!funnel(r)&&created.get(r.ID)<Date.now()-rules6().untouched*86400000]];
 const created=new Map((state.history4||[]).filter(h=>h.text.startsWith("Created target")).map(h=>[h.partner,Date.parse(h.at)]));
 const open=rows.filter(r=>!closed(r)&&!blocked(r));
 return groups.map(([k,f])=>[k,open.filter(f)]).filter(x=>x[1].length);
}
function desk6(rows,boss){
 const n=rows.filter(needs6).length,risks=risk6(rows);
 const buttons=(name,id,count)=>btn(name+(count==null?"":" · "+count),"desk6",id);
 const personal=state.role==="Member"||state.role==="Team leader";
 const calls=personal?callable6().length:0;
 return '<section class="desk6"><div><small>'+esc(profileTitle())+' / '+esc(today())+'</small><h2>'+({Admin:"LC control center",LCP:"LC priorities",VP:"Department priorities","Team leader":"Team priorities",Member:"My day"}[state.role]||"Priorities")+'</h2><p>'+esc(personal?calls+(calls===1?" call ready · ":" calls ready · "):"")+esc(new Set(risks.flatMap(x=>x[1])).size)+" partners need review"+'</p>'+(personal?progress6():'')+'</div><div>'+buttons("Review","risks")+buttons("Delivery","delivery",n)+(state.permissions?.performance===false||state.permissions?.activity===false?"":buttons(state.role==="Member"?"My week":"Scorecards","scores"))+(state.role==="Admin"?buttons("Health & handover","health"):"")+(personal?buttons("Daily goal","daily"):"")+(!boss?buttons(fr6()?"Guide · FR":"Guide · EN","lang"):"")+'</div></section>';
}

function tools6(id){
 const rows=activeRecords();
 if(id==="daily"){
  const {key,goal}=daily6();
  return modal("My daily call goal","<p>Counts distinct partners with logged calls. This preference stays on this device. Enter zero to turn it off.</p>"+field("daily6",goal,"number","Partners per day",true),async v=>{
    if(!Number.isInteger(+v.daily6)||+v.daily6>500||+v.daily6<0)throw Error("Choose a whole number from 0 to 500.");
    localStorage.setItem(key,v.daily6);
    return ()=>$("notice").textContent="Daily goal updated on this device.";
  });
 }
 if(id==="lang"){localStorage.setItem("bcx.guide",fr6()?"en":"fr");return render()}
 if(id==="risks"){
  const groups=risk6(rows);
  return modal("Follow-up review",groups.map(([label,list])=>'<h3>'+esc(label)+' · '+list.length+'</h3>'+queueList(list)).join("")||'<p>No outstanding review items.</p>');
 }
 if(id==="delivery"){
  const signed=rows.filter(won).sort((a,b)=>Number(needs6(b))-Number(needs6(a)));
  return modal("Delivery & renewal",'<p>Review missing expiry dates, upcoming renewals within ' +rules6().renewal+' days and outstanding commitments.</p>'+signed.map(r=>{
   const c=contractOf6(r);
   return '<div class="pulse6">'+btn(r.Name,"detail",r.ID)+'<p>'+esc([needs6(r)?"Review":"",c.status||"No plan",c.lead||r.Owner,c.end&&"Expires "+c.end].filter(Boolean).join(" · "))+'</p></div>';
  }).join("")+(signed.length?"":"<p>Signed partnerships will appear here.</p>"));
 }
 if(id==="scores"&&state.permissions?.performance!==false&&state.permissions?.activity!==false){
  modal("Outreach scorecards",'<div class="fields">'+field("since",offset6(-6),"date","From")+field("until",today(),"date","Through")+'</div><p>Tunis dates · Confirmed activity by author. Previous period uses the same number of days.</p><div id="scores6"></div>');
  const f=$("form").elements;
  const show=()=>{
   const from=f.since.value,to=f.until.value;
   if(!from||!to||from>to||from<"2000-01-01")return $("scores6").textContent="Choose a valid date range.";
   const prev=offset6(-1-(Date.parse(to)-Date.parse(from))/86400000,from);
   const groups=new Map(),personal=state.role==="Member"||state.permissions?.team===false;
   for(const e of state.activities){
    if(!valid(e)||!Number.isFinite(Date.parse(e["Recorded at"])))continue;
    const name=e.Actor||e["Responsible VP"];
    if(state.role==="Team leader"&&e.actorId!==state.team.self&&!state.team.people.some(p=>p.id===e.actorId&&p.role==="Member"))continue;
    if(personal&&(e.actorId?e.actorId!==state.team.self:name!==member))continue;
    const d=tunisDay.format(new Date(e["Recorded at"]));
    if(d<prev||d>to)continue;
    const key=e.actorId||name;
    if(!groups.has(key))groups.set(key,{name,now:[],last:0});
    const g=groups.get(key);
    if(d<from)g.last++;else g.now.push(e);
   }
   $("scores6").innerHTML=[...groups.values()].map(({name,now,last})=>{
    const calls=now.filter(e=>e.Type==="Cold call"),meet=now.filter(e=>e.meeting).length;
    return '<article class="pulse6"><strong>'+esc(name)+'</strong><h3>'+now.length+' actions · '+last+' previously</h3><p>'+new Set(now.map(e=>e["Partner ID"])).size+' partners · '+calls.length+(calls.length===1?' call · ':' calls · ')+now.filter(e=>e.Type==="Email").length+' emails · '+meet+' bookings</p><p>'+esc(meet?"★ Meeting maker":now.length?"✓ Outreach logged":"No current activity")+'</p></article>';
   }).join("")||"<p>No recorded activity for these dates.</p>";
  };
  f.since.onchange=f.until.onchange=show;show();return;
 }
 if(id==="health"&&state.role==="Admin"){
  const failures=state.activities.filter(e=>!valid(e));
  const noOwner=rows.filter(r=>!r.Owner);
  const body=()=>'<div class="pulse6"><b>'+esc(state.refreshPending?"Checking latest records":lastRead6?"Last successful read · "+date(new Date(lastRead6).toISOString()):"Refresh to check the source")+'</b><p>'+rows.length+' partners · '+state.activities.length+' activities · '+noOwner.length+' without a VP</p>'+btn("Refresh","refresh")+'</div><h3>Unconfirmed activity · '+failures.length+'</h3>'+failures.slice(-5).map(e=>'<p>'+esc([e.Partner,e.Type,e.Delivery].join(" · "))+'</p>').join("")+'<h3>Term handover</h3><p>Download a fresh private snapshot of partner records, goals, activities, assignments and changes. Store it securely. Login credentials are excluded.</p>'+field("term6",state.term6||"27.28","text","Term label (for example 27.28)",true)+'<h3>Recent changes</h3>'+[...(state.history4||[])].reverse().slice(0,10).map(e=>'<p>'+esc(date(e.at)+" · "+e.by+" · "+(rows.find(r=>r.ID===e.partner)?.Name||"Partner")+" · "+e.text)+'</p>').join("");
  modal("IM · Health & handover",handover6(rows)+body(),async v=>{
   const fresh=await remote("read");
   if(fresh.role!=="Admin"||fresh.refreshPending)throw Error("A fresh admin session is required.");
   const {partners,targets,activities,history4,team}=fresh;
   const data={term:v.term6,created:new Date().toISOString(),partners,targets,activities,history4,tasks:team.tasks};
   return download6(data,v.term6);
  },"Download private JSON");
 }
 return admin6(id);
}
function admin6(id){
 if(state.role!=="Admin")return;
 const term=state.term6||"27.28";
 if(id==="rules"){
  const r=rules6();
  return modal("Review deadlines",'<p>Whole days · Applies across all departments.</p><div class="fields">'+field("untouched",r.untouched,"number","Untouched target",true)+field("proposal",r.proposal,"number","Proposal follow-up",true)+field("renewal",r.renewal,"number","Expiry warning",true)+'</div>',async v=>{
    const rules=await remote("rules6",v);state={...state,rules6:rules};
  });
 }
 if(id==="archive"){
  const y=Number(term.slice(-2));
  return modal("Archive "+term+" and start a new term",'<p>Save a private copy of current partners, goals, tasks and activity. The LC term label will change for the team. Live records, permissions, goals and assignments carry over. Review outgoing officers in Users.</p>'+field("next",y+"."+(y+1),"text","Next term",true)+field("confirm6","","text","Type "+term+" to confirm",true),async v=>{
   if(v.confirm6!==term)throw Error("Confirm the current term.");
   const result=await remote("archive6",{current:term,next:v.next});
   state={...state,...result};
  },"Archive and change term");
 }
 if(id.startsWith("copy-")){
  const item=state.archives6?.find(x=>x.id===id.slice(5));if(!item)return;
  return modal("Download "+item.term,"<p>This copy includes private partner and activity data. Keep it in restricted storage.</p>",async()=>{
   const data=await remote("restoreCopy6",{id:item.id});
   return download6(data,item.term);
  },"Download snapshot");
 }
}
function rules6(){return state.rules6||{untouched:2,proposal:7,renewal:30}}
function download6(data,label){
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
 link.download="BcX-"+label.replace(/[^a-z0-9.-]/gi,"_")+"-"+today()+".json";link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 return ()=>$("notice").textContent="Private snapshot download requested.";
}
function handover6(rows){
 return '<div class="pulse6">'+btn("Review deadlines","desk6","rules")+btn("Start next term","desk6","archive")+'<h3>Portfolio snapshots</h3><p>Live · '+rows.filter(won).length+' signed / '+rows.length+' partners</p>'+(state.archives6||[]).map(a=>btn(a.term+" · "+a.signed+" signed / "+a.total+" partners","desk6","copy-"+a.id)).join("")+'</div>';
}
