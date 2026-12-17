const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const views=["Target list","Sales funnel","Follow-ups","Activity log","Performance","Members","Users","Overview"];
const stages={LEAD:"Target",CONTACTED:"Contacted",FIRST_MEETING:"First meeting",PROPOSAL:"Proposal",NEGOTIATION:"Negotiation",CONTRACT_SIGNED:"Signed",LOST:"Lost"};
let teamVP="";
let overdueOnly=false;
let view=0,page=0,query="",owner="",dept="",stage="",submitAction;
const valid=e=>["Recorded","Sent"].includes(e.Delivery);
const events=r=>state.activities.filter(e=>e["Partner ID"]===r.ID).reverse();
const funnel=r=>Boolean((r["Funnel Stage"]&&r["Funnel Stage"]!=="LEAD")||events(r).some(valid));
const won=r=>r["Funnel Stage"]==="CONTRACT_SIGNED";
const due=r=>r["Next follow-up"]&&!won(r)&&r["Funnel Stage"]!=="LOST";
const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Tunis"});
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
 $("dialog").classList.toggle("drawer",!action&&body.includes("detailgrid"));
 $("form").innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2>${btn("×","close")}</div>${body}<p class="error" role="alert" id="error"></p>${action?`<div class="bottom">${btn("Cancel","close")}<button class="primary" type="submit">${esc(label)}</button></div>`:""}`;
 if(!$("dialog").open)$("dialog").showModal();
 $("dialog").scrollTop=0;
}
function switchView(i){overdueOnly=false;view=i;page=0;query=owner=dept=stage="";render();}
function timeline(items){
 return items.length?'<div class="history">'+items.map(e=>`<article><small>${esc(date(e["Recorded at"]))} · ${esc(e["Responsible VP"])} · ${esc(e.Delivery)}</small><strong>${esc(e.Partner)} · ${esc(e.Type)}</strong> ${esc(valid(e)?e.Outcome:"")}<p>${esc(e.Output)}</p><small>${esc(e["Proof / documents"])} ${e["Next follow-up"]?" · Next "+esc(e["Next follow-up"]):""}</small></article>`).join("")+"</div>":'<p class="empty">No outreach recorded yet.</p>';
}
function actionButtons(r,showDetails=true){
 if(live && (["Admin","LCP"].includes(state.role) || (r.Owner && member!==r.Owner))){
   return showDetails?btn("View details","detail",r.ID):"";
 }
 return `<div class="tile-actions">${btn("Cold call","Cold call",r.ID)}${btn("Email","Email",r.ID)}${showDetails?btn("Open details","detail",r.ID,"chevron"):""}</div>`;
}
function row(r){
 const last=events(r)[0];
 const color=Array.from(r.Name).reduce((sum,c)=>sum+c.charCodeAt(0),0)%6;
 const email=/^x@x[.]x$/i.test(r.Email?.trim())?"":r.Email;
 const ownerButton=r.Owner?`<div class="assigned"><b>${initials(r.Owner)}</b>${btn(r.Owner,"assign",r.ID,"name")}</div>`:btn("Assign","assign",r.ID,"assign");
 const current=funnel(r)&&(!r["Funnel Stage"]||r["Funnel Stage"]==="LEAD")?"CONTACTED":r["Funnel Stage"];
 return `<tr><td><div class="partner"><b class="monogram tone${color}">${initials(r.Name)}</b><div>${btn(r.Name,"detail",r.ID,"name")}<small>${esc([r.City,r.Field].filter(Boolean).join(" · "))}</small></div></div></td>
 <td class="contactcell"><span class="contact">${esc(r.Phone||"No phone")}</span><small>${esc(email||"No email")}</small></td>
 <td class="owner">${ownerButton}</td>
 ${view===0?`<td class="department"><span class="chip">${esc(r.Department||"—")}</span></td>`:`<td class="latest"><span class="chip">${esc(stages[current]||"Contacted")}</span><small>${esc(last?date(last["Recorded at"])+" · "+last.Type:"")}</small><small>${esc(last?.Output?.slice(0,85))}</small></td><td class="next">${esc(r["Next follow-up"]||"—")}</td>`}
 <td class="outreach">${actionButtons(r)}</td></tr>`;
}
function filters(label,id,list,value){return `<select aria-label="${label}" id="${id}"><option value="">${label}</option>${options(list,value)}</select>`;}
function emptyView(){
 const filtered=query||owner||dept||stage||overdueOnly;
 const title=filtered?"No matches":["Your target list is empty","No outreach yet","No upcoming follow-ups"][view];
 const hint=state.role==="Admin"&&!filtered?["New targets will appear here for review and assignment.","Partner outreach will appear here once a VP makes contact.","No follow-ups are scheduled for the team."][view]:filtered?"Try another name or clear the filters.":["Add a partner and choose the VP responsible for the first contact.","Log a cold call or send an email from the target list to start a conversation.","Select a partner and set a next follow-up date to schedule outreach."][view];
 return `<div class="emptybox">${icon(views[view])}<h3>${title}</h3><p>${hint}</p>${filtered?btn("Clear filters","view",view):view===0?(state.role==="Admin"?btn("Review teams","view",7):btn("Add your first target","add")):btn("Open target list","view",0)}</div>`;
}
function directory(){
 let rows=state.partners.filter(r=>r.ID&&(view===0?!funnel(r):view===1?funnel(r):due(r)));
 if(view===2&&overdueOnly)rows=rows.filter(isOverdue);
 if(view===2)rows.sort((a,b)=>a["Next follow-up"].localeCompare(b["Next follow-up"]));
 if(view===1)rows.sort((a,b)=>(events(b)[0]?.["Recorded at"]||"").localeCompare(events(a)[0]?.["Recorded at"]||""));
 rows=rows.filter(r=>(!owner||(r.Owner||"Unassigned")===owner)&&(!dept||r.Department===dept)&&(!stage||r["Funnel Stage"]===stage)&&[r.Name,r.Email,r.Phone,r.City,r.Field,r.Owner].join(" ").toLowerCase().includes(query.toLowerCase()));
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/15)-1));
 return `<div class="panel"><div class="row spread"><h2>${overdueOnly?"Overdue follow-ups":["Ready for outreach","Contacted partners","Next actions"][view]} <span class="count">${rows.length}</span></h2>${btn("Refresh","refresh")}</div>
 <div class="toolbar">${overdueOnly?btn("Show all dates","view",2):""}<div class="searchbox">${icon("search")}<input id="query" aria-label="Search partners" value="${esc(query)}" placeholder="Search names, phone, email, city…"></div>${filters("All VPs","owner",["Unassigned",...PEOPLE],owner)}${filters("Departments","dept",baseTargets.map(t=>t.Department),dept)}${view===1?filters("Stages","stage",Object.keys(stages).slice(1),stage):""}</div>
 <div class="scroll"><table><thead><tr><th>Partner</th><th>Contact</th><th>Assigned VP</th>${view?"<th>Latest activity</th><th>Next date</th>":"<th>Dept.</th>"}<th>Outreach</th></tr></thead><tbody>${rows.slice(page*15,page*15+15).map(row).join("")}</tbody></table></div>
 ${rows.length?"":emptyView()}
 <div class="bottom" style="display:${rows.length>15?"flex":"none"}"><span>Page ${page+1} of ${Math.max(1,Math.ceil(rows.length/15))}</span><div>${page?btn("Previous","prev"):""} ${rows.length>(page+1)*15?btn("Next","next"):""}</div></div></div>`;
}
let period=7;
const tunisDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Tunis"});
function daysInView(){
 const end=Date.parse(today()+"T12:00:00Z");
 return Array.from({length:period},(_,i)=>new Date(end-(period-1-i)*86400000).toISOString().slice(0,10));
}
function isOverdue(r){return due(r)&&r["Next follow-up"]<today();}
function activityChart(days,items){
 const values=days.map(day=>items.filter(e=>e.day===day).length);
 const peak=Math.max(4,Math.ceil(Math.max(...values)/4)*4);
 const bars=days.map((day,i)=>{
   const label=new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{month:"short",day:"numeric"});
   const tick=period===7||i===period-1||i%Math.ceil(period/5)===0&&period-i>3;
   return `<button type="button" class="column" data-action="day" data-id="${day}" aria-label="${label}, ${values[i]} activities">
    <i style="height:${values[i]/peak*100}%;animation-delay:${i*12}ms"></i><span>${tick?label:""}</span>
    <b>${label} · ${values[i]}</b></button>`;
 }).join("");
 const lines=Array.from({length:5},(_,i)=>`<div class="gridline"><span>${peak-i*peak/4}</span></div>`).join("");
 return `<section class="surface trend"><div class="split"><h2>Outreach volume</h2><div class="segmented">${[7,14,30].map(n=>btn(n+"D","period",n,n===period?"chosen":"")).join("")}</div></div>
 <div class="periodtotal"><strong>${items.length}</strong> activities in ${period} days</div>
 <div class="plot"><div class="lines">${lines}</div><div class="series">${bars}</div>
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
 const rows=PEOPLE.map((name,i)=>{
   const assigned=state.partners.filter(r=>r.Owner===name);
   const entries=items.filter(e=>e["Responsible VP"]===name);
   const numbers=[assigned.length,entries.filter(e=>e.Type==="Cold call").length,entries.filter(e=>e.Type==="Email").length,entries.filter(e=>e.Type.endsWith("Meeting")).length,assigned.filter(won).length];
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
 return `<section class="scoreboard">
  <canvas id="ribbon" aria-hidden="true"></canvas>
  <div class="scorebody"><div class="overline">Signed partnerships</div>
  <div class="score">${signed}<span>${goal===null?"signed":"/ "+goal}</span></div>
  <div class="scorehint">${goal===null?(left+" department "+(left===1?"goal":"goals")+" to set"):goal?rate(signed,goal)+" achieved · "+Math.max(0,goal-signed)+" remaining":"Term target set to zero"}</div></div>
  <div class="scorefoot">
    <button data-action="view" data-id="0"><span>Untouched targets ↗</span><b>${partners.length-contacted}</b></button>
    <button data-action="view" data-id="1"><span>In funnel ↗</span><b>${contacted}</b></button>
    <div><span>Overall conversion</span><b>${rate(signed,partners.length)}</b></div>
    <button data-action="late" data-id=""><span>Overdue ↗</span><b>${late}</b></button>
  </div></section>
  <div class="reportgrid">${activityChart(days,items)}${goalRows(targets,partners)}</div>
  ${teamTable(items)}`;
}
function drawRibbon(){
 const canvas=$("ribbon");
 if(!canvas)return;
 const ctx=canvas.getContext("2d");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 let start;
 function draw(now){
   if(!canvas.isConnected)return;
   start??=now;
   const t=reduced?1:Math.min((now-start)/1800,1);
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const dpr=Math.min(devicePixelRatio,2);
   if(!w||!h)return;
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
     canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   }
   ctx.setTransform(dpr,0,0,dpr,0,0);
   ctx.clearRect(0,0,w,h);
   const grad=ctx.createLinearGradient(0,0,w,0);
   for(const [at,color] of [[0,"#ff2c2c00"],[.32,"#e61528"],[.62,"#ff8370"],[.77,"#ff2c2c"],[1,"#f00028"]])grad.addColorStop(at,color);
   ctx.strokeStyle=grad;
   const shift=.15*(1-t)**3;
   for(let i=0;i<76;i++){
     const f=i/75;
     ctx.beginPath();
     ctx.moveTo(0,h*(.98-f*.3));
     ctx.bezierCurveTo(w*.32,h*(.98-f*1.48+shift),w*.37,h*(.12+f*1.55),w*.61,h*(.53-f*.35+shift));
     ctx.bezierCurveTo(w*.8,h*(-.41+f*.72),w*.9,h*(.46-f*.6),w*1.05,h*(.06+f*.89));
     ctx.lineWidth=.6+Math.pow(Math.sin(f*7),4)*1.2;
     ctx.stroke();
   }
   if(t<1)requestAnimationFrame(draw);
 }
 requestAnimationFrame(draw);
}

function teamPage(){
 const {people,tasks,manager}=state.team;
 const admin=state.role==="Admin",self=state.role==="Member";
 const vps=people.filter(x=>x.role==="VP"&&!x.disabled);
 const members=people.filter(x=>x.role==="Member"&&(!teamVP||x.vp===teamVP));
 const jobs=tasks.filter(t=>members.some(m=>m.id===t.person));
 const closed=jobs.filter(t=>t.status==="Done").length;
 const late=t=>t.status!=="Done"&&t.due<today();
 const list=members.map(m=>{
  const work=jobs.filter(t=>t.person===m.id);
  const done=work.filter(t=>t.status==="Done").length;
  const vp=manager||vps.find(x=>x.id===m.vp)?.name||member;
  const cards=work.map(t=>`<article class="job">
   <div class="split"><strong>${esc(t.title)}</strong><span class="statusTag ${late(t)?"miss":t.status==="Done"?"done":""}">${esc(t.status)}</span></div>
   <div class="split"><small>${late(t)?"Overdue":"Due"} ${esc(t.due)} · Assigned by ${esc(t.by)}</small>${admin?btn("Manage","manage",t.id):btn("Update","progress",t.id)}</div>
   ${t.updates.length?`<details><summary>${t.updates.length} updates · ${esc(date(t.updates[0].at))}</summary>${t.updates.map(u=>`<p><small>${esc(u.by)} · ${esc(date(u.at))} · ${esc(u.status)}</small><br>${esc(u.note)}</p>`).join("")}</details>`:""}
  </article>`).join("");
  return `<section class="surface teamCard"><div class="split"><div class="identity"><b class="avatar shade1">${initials(m.name)}</b><div><strong>${esc(m.name)}</strong><small>VP · ${esc(vp)}</small></div></div>${self?"":btn("Assign task","task",m.id,"primary")}</div>
   <div class="meter"><i style="width:${work.length?done/work.length*100:0}%"></i></div>
   <small>${done} of ${work.length} tasks complete · ${work.filter(late).length} overdue</small>
   ${cards||'<p class="sub">No tasks assigned yet.</p>'}</section>`;
 }).join("");
 return `<section class="metricstrip teamStats">${[["Members",members.length],["Open tasks",jobs.length-closed],["Completed",closed],["Overdue",jobs.filter(late).length]].map(([k,n])=>`<div><span>${k}</span><b>${n}</b></div>`).join("")}</section>
 <div class="split teamTools"><h2>${self?"My assignments":admin?"Member progress":"My team"}</h2>${admin?`<select id="teamVP" aria-label="Filter by VP"><option value="">All VPs</option>${vps.map(v=>`<option value="${v.id}" ${teamVP===v.id?"selected":""}>${esc(v.name)}</option>`).join("")}</select>`:btn("Refresh","refresh")}</div>
 <div class="teams">${list||`<div class="surface"><h2>No members yet</h2><p>${admin?"Add a user and choose their VP to start assigning tasks.":"Zied can add members to your team from Users."}</p></div>`}</div>`;
}
function userPage(){
 const people=state.team.people;
 return `<section class="surface accounts"><div class="split"><h2>Workspace access</h2>${btn("Refresh","refresh")}</div>
 ${people.map(p=>`<div class="account"><div class="identity"><b class="avatar shade0">${initials(p.name)}</b><div><strong>${esc(p.name)}</strong><small>${esc(p.email)}</small></div></div>
 <div><b>${esc(p.role)}</b><small>${p.disabled?"Access removed":esc(people.find(x=>x.id===p.vp)?.name||"")}</small></div>
 <div class="buttons">${p.role==="Admin"?"Protected":p.disabled?btn("Restore","restoreUser",p.id):`${p.role==="Member"?btn("Edit profile","editMember",p.id):""}${btn(p.role==="Member"?"Delete":"Remove access","removeUser",p.id,"textAction")}`}</div></div>`).join("")}</section>`;
}
function teamDialog(action,id){
 const {people,tasks}=state.team;
 const person=people.find(x=>x.id===id);
 const task=tasks.find(x=>x.id===id);
 const vpPicker=`<label class="wide">Responsible VP<select name="vp" required><option value="">Select VP</option>${people.filter(x=>x.role==="VP"&&!x.disabled).map(x=>`<option value="${x.id}" ${x.id===(person?.vp||teamVP)?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>`;
 const form=content=>`<div class="fields">${content}</div>`;
 const save=async (kind,fields)=>{
   await remote(kind,fields);
   $("dialog").close();
   if(kind==="removeUser"||kind==="transfer"||kind==="createMember")teamVP="";
   $("notice").textContent="Saved. Refreshing team…";
   try{await refresh();render();$("notice").textContent="Team updated.";}
   catch{$("notice").textContent="Saved. Refresh to see the latest changes.";}
 };
 if(action==="createMember")return modal("Add member",form(field("name","","text","Full name",true)+field("email","","email","Email",true)+vpPicker+'<label class="wide">Private password<input name="password" autocomplete="new-password" type="password" required minlength="12" maxlength="128" placeholder="At least 12 characters"></label>')+'<p class="sub">Share the login privately. Members see only their own tasks.</p>',v=>save(action,v),"Create account");
 if(action==="editMember")return modal("Edit member",form(field("name",person.name,"text","Full name",true)+field("email",person.email,"email","Email",true)+vpPicker+'<label class="wide">Reset password<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" placeholder="Leave blank to keep current password"></label>')+"<p>Changing the email requires a new password. Tasks move with the member when changing VP.</p>",v=>save(action,{...v,person:id}));
 if(action==="manage")return modal("Manage task",form(field("title",task.title,"text","Task",true)+field("due",task.due,"date","Deadline",true)+field("status",task.status,["To do","In progress","Done"],"Status")+field("note","","area","Management note or reason for change",true))+"<p>Changes are recorded under your admin name.</p>",v=>save("manageTask",{...v,person:task.person,task:id,revision:task.updates.length}),"Save changes");
 if(action==="transfer")return modal("Change VP · "+person.name,form(vpPicker)+"<p>Current tasks and notes move with this member.</p>",v=>save(action,{person:id,...v}));
 if(action==="task")return modal("Assign to "+person.name,form(field("title","","text","Task or partner objective",true)+field("due",today(),"date","Due date",true)),v=>save("assignTask",{person:id,...v}),"Assign task");
 if(action==="progress")return modal(task.title,form(field("status",task.status,["To do","In progress","Done"],"Progress")+field("note","","area","Outcome or next step",true)),v=>save("updateTask",{task:id,person:task.person,revision:task.updates.length,...v}),"Post update");
 const remove=action==="removeUser",permanent=person.role==="Member";
 const label=remove?(permanent?"Delete account":"Remove access"):"Restore access";
 modal(label,`<p>${esc(person.name)} · ${esc(person.email)}</p><p>${!remove?"Enable this account again?":permanent?"This permanently deletes this member’s login, tasks and updates.":"This signs them out and blocks access. Existing partner records remain intact."}</p>`,()=>save(action,{person:id}),label);
}

function coast(){
 const waves=Array.from({length:70},(_,i)=>`<path d="M${200+i*127%700} ${258+i*23%99}h${8+i%9*5}" opacity="${.12+i%6*.08}"/>`).join("");
 const windows=(x,y,n,g)=>Array.from({length:n},(_,i)=>`<path d="M${x+i*g} ${y}v-13a4 5 0 0 1 8 0v13z"/>`).join("");
 return `<svg class="coast" viewBox="0 0 980 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ec2535"/><stop offset=".7" stop-color="#ff8657"/><stop offset="1" stop-color="#ffc786"/></linearGradient>
 <linearGradient id="water" x2="0" y2="1"><stop stop-color="#ff7750"/><stop offset="1" stop-color="#a51840"/></linearGradient>
 <linearGradient id="fade"><stop stop-color="#af0d2a"/><stop offset=".32" stop-color="#cc0f2b" stop-opacity=".93"/><stop offset=".69" stop-color="#ff2c2c" stop-opacity="0"/></linearGradient>
 <g id="palm" fill="#39152a"><path d="M0 0 Q-12 -73 6 -130 Q-4 -67 9 0Z"/>
 ${Array.from({length:10},(_,i)=>`<path transform="translate(5 -124) rotate(${i*30-40}) scale(${.74+i%4*.11})" d="M0 0Q34 -40 67 3Q49 -7 41 -6l-6 -6 1 6 -9 -3 -8 1Z"/>`).join("")}</g>
 </defs>
 <path fill="url(#sky)" d="M0 0h980v360H0z"/>
 <g class="sun"><circle cx="610" cy="161" r="102" fill="#ffd286" opacity=".21"/><circle cx="610" cy="161" r="85" fill="#ffe2a3"/></g>
 <path fill="#e85a4a" d="M270 241q142-72 228-23l60 6 94 23 126-67 202-28v123H270Z"/>
 <path fill="#c33543" d="M250 195l116-6 71 32 91 12 63 19 153-25 92-49 144 45v45H250Z"/>
 <path fill="url(#water)" d="M0 250h980v110H0z"/>
 <g stroke="#ffe2b3" stroke-width="1.6">${waves}<path d="M535 251h136m-96 6h70m-84 7h86m-50 8h44m-72 7h44m-13 6h56m-73 11h40"/></g>
 <g fill="#781735"><path d="M640 260l50-17 43-1 19-9 228-13v72l-174-6-55-19z"/>
 <path d="M770 230v-88h52v38h24v-58h58v41h76v84Z"/>
 <path d="M818 196v-34a22 22 0 0 1 44 0v38zM840 148v-23" stroke="#781735" stroke-width="3"/></g>
 <g fill="#ffad71"><path d="M739 247h-35l8-128h21z"/><path d="M682 248v-39h42v39zM748 244v-53h37v53z"/></g>
 <path fill="#ae1d39" d="M721 120h14l10 128h-22zM779 191h23v53h-23z"/>
 <path fill="#761331" d="M707 146h30l1 14h-32zM705 183h35l1 15h-37zM698 112h47v7h-47zM706 107V83h31v24h-5V87h-21v20zM699 83l22-18 23 18Z"/>
 <path d="M701 112V101h41v11m-21-47V49" fill="none" stroke="#761331" stroke-width="2"/>
 <circle fill="#fff2ae" cx="721" cy="95" r="7"/>
 <g fill="#45152d">${windows(690,240,2,14)}${windows(754,225,2,12)}<path d="M760 272v-49h58v-23h40v-21h122v181H534l101-27 38-21 62-15z"/></g>
 <path fill="#f1684b" d="M804 268v-77h44v77Z"/><path fill="#ffac70" d="M848 191h33v78h-33Z"/>
 <g fill="#671633">${windows(811,220,2,16)}${windows(854,220,2,13)}${windows(814,252,2,15)}</g>
 <use href="#palm" transform="translate(918 261) scale(1.45)"/><use href="#palm" transform="translate(858 273) scale(.72)"/>
 <path fill="#30142a" d="M738 310l59-40 91-18 92-42v150H490l130-24z"/>
 <g fill="none" stroke="#59152a" stroke-width="3" stroke-linecap="round" class="birds"><path d="M491 101q11-3 17 7 3-11 15-14M535 64q10 0 15 8 5-10 16-12M568 105q6-2 12 5 3-7 11-10"/></g>
 <path fill="url(#fade)" d="M0 0h980v360H0z"/></svg>`;
}

function overview(){
 const rows=state.partners.filter(r=>r.ID);
 const {people,tasks}=state.team;
 const members=people.filter(x=>x.role==="Member");
 const pending=tasks.filter(t=>t.status!=="Done"&&t.due<today());
 const missing=state.targets.filter(t=>t.Department&&t["Signed target"]==="");
 const signed=rows.filter(won).length;
 const quota=state.targets.reduce((n,t)=>n+Number(t["Signed target"]),0);
 const active=rows.filter(r=>funnel(r)&&!won(r)&&r["Funnel Stage"]!=="LOST");
 const days=daysInView().slice(-7);
 const recent=state.activities.filter(e=>valid(e)&&Number.isFinite(Date.parse(e["Recorded at"]))&&days.includes(tunisDay.format(new Date(e["Recorded at"]))));
 const issues=[
 ["Follow-ups",rows.filter(isOverdue).length,"Overdue follow-ups","late",""],
 ["assign",rows.filter(r=>!r.Owner&&!funnel(r)).length,"Unassigned targets","unassigned",""],
 ["Members",pending.length,"Overdue tasks","lateJobs",""],
 ["Target list",missing.length,"Goals to set","goals",""]
 ];
 const leadRows=state.targets.filter(t=>t.Department).map((t,i)=>{
   const name=t["Department owner"],vp=people.find(p=>p.name===name);
   const owned=rows.filter(r=>r.Owner===name);
   const group=members.filter(m=>m.vp===vp?.id);
   const count=rows.filter(r=>r.Department===t.Department&&won(r)).length;
   const n=t["Signed target"];
   return `<div class="leader"><div class="identity"><b class="avatar shade${i}">${initials(name)}</b><div><strong>${esc(name)}</strong><small>${esc(t.Department)} · ${group.length} ${group.length===1?"member":"members"}</small></div></div>
   <div class="figures"><b>${owned.length}</b><small>Partners</small></div><div class="figures"><b>${recent.filter(e=>e["Responsible VP"]===name).length}</b><small>Activities · 7d</small></div>
   <button class="miniGoal" data-action="goal" data-id="${esc(t.Department)}"><span>${n===""?"Set goal":count+" / "+esc(n)+" signed"}</span><div class="meter"><i style="width:${Number(n)?Math.min(100,count*100/n):0}%"></i></div></button>
   ${btn("Review","reviewVP",name)}</div>`;
 }).join("");
 const stats=[["Target list","All partners",rows.length,"allPartners",""],["Sales funnel","Open deals",active.length,"openDeals",""],["Signed","Signed",signed,"metric","3"],["Members","Members",members.length,"view","5"]];
 const feed=[...tasks.flatMap(t=>t.updates.map(u=>({at:u.at,name:u.by,label:u.status+" · "+t.title,action:"manage",id:t.id}))),...state.activities.filter(valid).map(e=>({at:e["Recorded at"],name:e["Responsible VP"],label:e.Type+" · "+e.Partner,action:"detail",id:e["Partner ID"]}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,6);
 return `<div class="overview">
 <section class="horizon">${coast()}<div class="intro"><div>${esc(new Date(today()+"T12:00Z").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"}))}</div><h1>Welcome back, Zied.</h1>
 <p>${missing.length?"Set "+missing.length+" department "+(missing.length===1?"goal":"goals")+" to complete your term plan.":signed+" of "+quota+" partnerships signed this term."}</p>
 ${btn(missing.length?"Set goals":"Review performance",missing.length?"goals":"view","4")}</div></section>
 <div class="overviewStats">${stats.map(([symbol,label,value,action,id],i)=>`<button data-action="${action}" data-id="${id}"><i class="swatch sw${i}">${icon(symbol)}</i><span>${label}<b>${value}</b></span><em>↗</em></button>`).join("")}</div>
 <div class="adminGrid"><section class="surface leads"><div class="split"><h2>Department leads</h2>${btn("Performance","view",4,"quiet")}</div>${leadRows}</section>
 <section class="surface attention"><div class="split"><h2>Needs attention</h2>${icon("Activity log")}</div>
 ${issues.map(([symbol,n,label,action,id])=>`<button data-action="${action}" data-id="${id}">${icon(symbol)}<span>${label}</span><b class="${n?"alert":""}">${n}</b>${icon("detail")}</button>`).join("")}</section>
 <section class="surface recent"><div class="split"><h2>Latest updates</h2>${btn("Activity log","view",3,"quiet")}</div>${feed.map(f=>`<button data-action="${f.action}" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><span>${esc(f.label)}</span><small>${esc(date(f.at))}</small></button>`).join("")||'<p class="sub">Calls, emails and task updates will appear here.</p>'}</section>
 <section class="surface shortcuts"><h2>Administration</h2>${btn("Manage accounts","view",6)}${btn("Review member tasks","view",5)}${btn("Edit department goals","goals")}</section>
 </div></div>`;
}
function reviewVP(name){
 const vp=state.team.people.find(p=>p.name===name);
 const rows=state.partners.filter(r=>r.Owner===name);
 const team=state.team.people.filter(p=>p.vp===vp?.id&&p.role==="Member");
 const tasks=state.team.tasks.filter(t=>team.some(m=>m.id===t.person));
 const list=reportEvents().items.filter(e=>e["Responsible VP"]===name).reverse();
 modal(name,`<div class="buttons">${btn(rows.length+" partners","vpPartners",name)}${vp?btn(team.length+(team.length===1?" member":" members"),"vpMembers",vp.id):""}${btn(rows.filter(isOverdue).length+" overdue","late",name)}</div><p>${tasks.filter(t=>t.status==="Done").length} of ${tasks.length} tasks complete</p><h3>Outreach · ${period} days</h3>${timeline(list)}`);
}

function render(){
 const rows=state.partners.filter(r=>r.ID),targets=rows.filter(r=>!funnel(r)),signed=rows.filter(won).length;
 $("crumb").textContent=views[view];
 const locked=!live&&!window.BCX_LOCAL;
 document.body.classList.toggle("locked",locked);
 $("connection").innerHTML=live?`<b class="avatar">${initials(member)}</b><span>${esc(member)}<small>${esc(state.role)}</small></span>`:"Offline";
 if(locked){
   $("content").replaceChildren();
   document.querySelector("nav").replaceChildren();
   $("notice").textContent="";
   return;
 }
 $("syncStatus").textContent=live?"Google Sheets connected":"Device only";
 const tabs=state.role==="Member"?[5]:state.role==="Admin"?[7,4,0,1,2,3,5,6]:state.role==="VP"?[0,1,2,3,4,5]:[0,1,2,3,4];
 if(!tabs.includes(view)){view=tabs[0];$("crumb").textContent=views[view];}
 document.querySelector("nav").innerHTML=tabs.map(i=>btn(views[i],"view",i,view===i?"active":"")).join("");
 $("syncStatus").textContent=[5,6].includes(view)?"Private team workspace":live?"Google Sheets connected":"Device only";
 if(view===7){$("content").innerHTML=overview();return;}
 if(view>=5){
   const title=view===6?"Users":state.role==="Member"?"My tasks":"Members";
   $("content").innerHTML=`<div class="head"><div><p class="kicker">${view===6?"Administration":"Team workspace"}</p><h1>${title}</h1></div>${state.role==="Admin"?btn("Add user","createMember","","primary"):""}</div>${view===6?userPage():teamPage()}`;
   return;
 }
 const label=["Prospecting","Pipeline","Schedule","History","Team overview"][view];
 const headings=["Target list","Sales funnel","Follow-ups","Activity log","Performance"];
 const tabData=[["Target list",targets.length],["In the funnel",rows.length-targets.length],["Follow-ups",rows.filter(due).length],["Signed",signed]];
 const strip=tabData.map(([name,count],i)=>`<button data-action="metric" data-id="${i}" class="${i===view?"selectedMetric":""}">${icon(i===1?"Sales funnel":name)}<span>${name}</span><b>${count}</b></button>`).join("");
 $("content").innerHTML=`<div class="head"><div><p class="kicker">${label}</p><h1>${headings[view]}</h1></div>${state.role==="Admin"?btn(view===4?"Edit goals":"Overview",view===4?"goals":"view",7,"primary"):btn("Add target","add","","primary")}</div>
 ${view===4?performance():`<div class="metricstrip">${strip}</div>`+(view<3?directory():'<div class="panel"><div class="row spread"><h2>Outreach history</h2>'+btn("Refresh","refresh")+'</div>'+timeline([...state.activities].reverse())+'</div>')}`;
 if(view===4)drawRibbon();
}
function edit(r,assignOnly=false,resume=""){
 const record=r||{ID:crypto.randomUUID(),Status:"ACTIVE","Funnel Stage":"LEAD",Priority:"MEDIUM"};
 const entries={Field:["","Languages","Marketing","IT","Healthcare","Finance","Business","Environmental","Others","Architecture","Travel","Insurance","coworking space","training space"],Owner:["",...PEOPLE],Department:["",...baseTargets.map(t=>t.Department)],Priority:["","LOW","MEDIUM","HIGH"],"Funnel Stage":Object.keys(stages).slice(1),"Next follow-up":"date",Notes:"area","Pain Points":"area"};
 if(state.role==="Admin")entries["Funnel Stage"]=Object.keys(stages);
 const names=assignOnly?["Owner","Department"]:["Name","Owner","Department","Priority","Phone","Email","City","Field","Next follow-up",...(r&&(funnel(r)||state.role==="Admin")?["Funnel Stage"]:[]),"Pain Points","Notes",...(state.role==="Admin"?["Proposed Solution","Location","AIESEC History","Products/Services","Goals/Motivations","Rejection Reason"]:[])];
 const controls=names.map(h=>field(h,record[h],entries[h]||"text",({Name:"Partner name",Owner:"Responsible VP",City:"Region / city",Field:"Sector",Phone:"Phone number","Funnel Stage":"Sales stage"})[h]||h,h==="Name"||(h==="Owner"&&Boolean(resume)))).join("");
 modal(assignOnly?(resume?resume+" · Assign a VP":"Assign "+r.Name):r?"Edit partner":"Add target",'<div class="fields">'+controls+'</div>',async values=>{
   if(values["Funnel Stage"]==="LEAD"&&r&&events(r).some(valid))throw Error("Recorded outreach keeps this partner in the funnel.");
   if(!assignOnly&&!values.Name.trim())throw Error("Enter the partner name.");
   await saveRecord("partners",r,{...record,...values});if(!r)switchView(0);
   if(resume&&values.Owner)return ()=>outreach(state.partners.find(x=>x.ID===r.ID),resume);
 });
}
function detail(r){
 const pairs=HEADERS.filter(k=>r[k]&&!["ID","Name","Org ID"].includes(k));
 modal(r.Name,`<div class="buttons">${btn("Edit","edit",r.ID)}${btn("Assign VP","assign",r.ID)}${actionButtons(r,false)}${!live||member===r.Owner?btn("Meeting","Meeting",r.ID)+btn("Follow-up","Follow-up",r.ID):""}</div>
 <dl class="detailgrid">${pairs.map(k=>`<div><dt>${esc(k)}</dt><dd>${esc(k==="Funnel Stage"?stages[r[k]]||r[k]:r[k])}</dd></div>`).join("")}</dl><h3>Touchpoint history</h3>${timeline(events(r))}`);
}
function outreach(r,type){
 if(!r.Owner)return edit(r,true,type);
 if(live&&member!==r.Owner)throw Error("Assigned to "+r.Owner+". Sign in as the assigned VP or update the assignment.");
 const email=type==="Email",id=crypto.randomUUID(),phone=(r.Phone||"").replace(/[^+\d]/g,"");
 const message="Bonjour,\n\nJe suis "+r.Owner+", membre de l’équipe AIESEC à Thyna. Nous souhaitons échanger avec "+r.Name+" sur vos priorités et explorer une collaboration autour du développement des jeunes.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\n"+r.Owner+"\nAIESEC à Thyna";
 const info=`<p>${esc(r.Name)} · ${esc(r.Owner)} · ${esc(date(new Date().toISOString()))}</p>`;
 if(email&&(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(r.Email?.trim()||"")||/^x@x\.x$/i.test(r.Email.trim())))return modal("Verify recipient",info+'<p class="msg">Add a valid partner email before sending.</p>'+btn("Edit partner","edit",r.ID));
 const form=email?`<p>To ${esc(r.Email)}</p>${live?"":'<p class="msg">Preview only. Sign in to send and save the email to the team log.</p>'}<div class="fields">${field("subject","AIESEC à Thyna × "+r.Name+" | Proposition de partenariat","text","Subject",true)}${field("nextDate","","date","Next follow-up")}${field("output",message,"area","Message",true)}</div>`:`<p class="sub">${phone?'<a href="tel:'+phone+'">Dial '+esc(r.Phone)+'</a>':"Phone unavailable"}</p><div class="fields">${type==="Meeting"?field("meetingType","",["","Virtual Meeting","Physical Meeting"],"Meeting format",true):""}${field("outcome","",["","Interested","No answer","Call back","Meeting booked","Proposal requested","Declined","Wrong number","Completed"],"Outcome",true)}${field("nextDate","","date","Next follow-up")}${field("output","","area","Output / conversation notes",true)}${field("proof","","url","Document or proof link")}</div>`;
 modal(type,info+form,email&&!live?null:async values=>{
  if(!values.output.trim())throw Error("Add the message or outcome notes.");
  await contact({...values,type:values.meetingType||type,id,partnerId:r.ID,owner:r.Owner,to:(r.Email||"").trim()});switchView(1);
 },email?"Send email":"Log "+type.toLowerCase());
}

function workspace(){
 if(window.BCX_LOCAL)return modal("Offline copy","Edits in this file stay on this device.");
 if(live){
   if([5,6].includes(view))return modal("Team workspace",`<p>Signed in as ${esc(member)} · ${esc(state.role)}</p>${btn("Sign out","logout")}`);
   modal("Team workspace",`<p>Signed in as ${esc(member)}. Changes save automatically to Google Sheets.</p><p class="sub"><a href="${workbook}" target="_blank" rel="noopener">Open workbook ↗</a></p>${btn("Sign out","logout")}`);
   return;
 }
 }
$("connection").onclick=workspace;
$("form").onsubmit=async e=>{
 e.preventDefault();if(!submitAction)return;
 const buttons=[...$("form").querySelectorAll("button")],values=Object.fromEntries(new FormData(e.target));
 buttons.forEach(b=>b.disabled=true);
 const submit=$("form").querySelector('button[type="submit"]');
 const originalLabel=submit?.textContent;
 if(submit)submit.textContent=originalLabel==="Send email"?"Sending…":"Saving…";
 try{const resume=await submitAction(values);$("dialog").close();render();if(resume)resume();$("notice").textContent=live?(values.code?"Connected to Google Sheets.":"Saved to Google Sheets."):"Device only · Edits stay in this browser.";}
 catch(err){$("error").textContent=err.message;}
 finally{buttons.forEach(b=>b.disabled=false);if(submit)submit.textContent=originalLabel;}
};
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b)return;
 const {action,id}=b.dataset,r=state.partners.find(r=>r.ID===id);
 $("notice").textContent="";
 try{
 switch(action){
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
 case "manage":case "editMember":case "createMember":case "transfer":case "removeUser":case "restoreUser":case "task":case "progress":teamDialog(action,id);break;
 case "close":$("dialog").close();break;
 case "view":switchView(+id);break;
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
 case "detail":detail(r);break;
 case "add":edit();break;
 case "edit":edit(r);break;
 case "assign":edit(r,true);break;
 case "refresh":await refresh();render();break;
 case "workspace":workspace();break;
 case "logout":teamVP="";await remote("logout");member="";live=false;state=localState();$("dialog").close();switchView(0);break;
 case "goal":{
 const t=state.targets.find(x=>x.Department===id);
 modal(id+" · "+t["Department owner"],'<div class="fields">'+field("Signed target",t["Signed target"],"number")+'</div>',v=>saveRecord("targets",t,{...t,...v}));break;
 }
 default:if(r)outreach(r,action);
 }
 }catch(err){($("dialog").open?$("error"):$("notice")).textContent=err.message;}
});
document.addEventListener("input",e=>{
 if(e.target.id!=="query")return;
 const pos=e.target.selectionStart;query=e.target.value;page=0;render();$("query").focus();$("query").setSelectionRange(pos,pos);
});
document.addEventListener("change",async e=>{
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
   switchView(state.role==="Member"?5:state.role==="Admin"?7:state.role==="LCP"?4:0);
 }catch(error){$("loginError").textContent=error.message;}
 finally{button.disabled=false;button.textContent="Sign in ↗";}
};
document.querySelector(".poster").insertAdjacentHTML("beforeend",coast().replaceAll('id="','id="login-').replaceAll('url(#','url(#login-').replaceAll('href="#','href="#login-'));
render();
if(!window.BCX_LOCAL){
 const button=$("submitLogin");
 button.disabled=true;
 remote("read").then(next=>{
   member=next.member;state=next;live=true;
   switchView(state.role==="Member"?5:state.role==="Admin"?7:state.role==="LCP"?4:0);
 }).catch(error=>{if(error.status!==401&&location.protocol!=="file:")$("loginError").textContent="Unable to restore your session. Sign in to reconnect.";})
 .finally(()=>{button.disabled=false;});
}


let refreshing=false;
async function checkForTeamChanges(){
  if(!live||refreshing||document.hidden||$("dialog").open||document.activeElement?.matches("input,textarea,select"))return;
  const before=state;
  refreshing=true;
  try{
    const snapshot=await remote("read");
    if(!live||state!==before||$("dialog").open||document.activeElement?.matches("input,textarea,select"))return;
    if(JSON.stringify(snapshot)!==JSON.stringify(before)){
      state=snapshot;
      render();
    }
    $("syncStatus").textContent=[5,6].includes(view)?"Private team workspace":"Google Sheets connected";
  }catch{
    if(live)$("syncStatus").textContent="Refresh failed · Retrying";
  }finally{refreshing=false;}
}
if(!window.BCX_LOCAL){
  setInterval(checkForTeamChanges,60000);
  document.addEventListener("visibilitychange",checkForTeamChanges);
}
