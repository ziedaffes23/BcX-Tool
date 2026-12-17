const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const views=["Target list","Sales funnel","Follow-ups","Activity log","Performance"];
const stages={LEAD:"Target",CONTACTED:"Contacted",FIRST_MEETING:"First meeting",PROPOSAL:"Proposal",NEGOTIATION:"Negotiation",CONTRACT_SIGNED:"Signed",LOST:"Lost"};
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
 if(live && (state.role==="Supervisor" || (r.Owner && member!==r.Owner))){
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
 const hint=filtered?"Try another name or clear the filters.":["Add a partner and choose the VP responsible for the first contact.","Log a cold call or send an email from the target list to start a conversation.","Select a partner and set a next follow-up date to schedule outreach."][view];
 return `<div class="emptybox">${icon(views[view])}<h3>${title}</h3><p>${hint}</p>${filtered?btn("Clear filters","view",view):view===0?btn("Add your first target","add"):btn("Open target list","view",0)}</div>`;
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
   const edit=!live||state.role==="Supervisor";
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
 document.querySelector("nav").innerHTML=views.map((v,i)=>btn(v,"view",i,view===i?"active":"")).join("");
 const label=["Prospecting","Pipeline","Schedule","History","Team overview"][view];
 const headings=["Target list","Sales funnel","Follow-ups","Activity log","Performance"];
 const tabData=[["Target list",targets.length],["In the funnel",rows.length-targets.length],["Follow-ups",rows.filter(due).length],["Signed",signed]];
 const strip=tabData.map(([name,count],i)=>`<button data-action="metric" data-id="${i}" class="${i===view?"selectedMetric":""}">${icon(i===1?"Sales funnel":name)}<span>${name}</span><b>${count}</b></button>`).join("");
 $("content").innerHTML=`<div class="head"><div><p class="kicker">${label}</p><h1>${headings[view]}</h1></div>${btn("Add target","add","","primary")}</div>
 ${view===4?performance():`<div class="metricstrip">${strip}</div>`+(view<3?directory():'<div class="panel"><div class="row spread"><h2>Outreach history</h2>'+btn("Refresh","refresh")+'</div>'+timeline([...state.activities].reverse())+'</div>')}`;
 if(view===4)drawRibbon();
}
function edit(r,assignOnly=false,resume=""){
 const record=r||{ID:crypto.randomUUID(),Status:"ACTIVE","Funnel Stage":"LEAD",Priority:"MEDIUM"};
 const entries={Field:["","Languages","Marketing","IT","Healthcare","Finance","Business","Environmental","Others","Architecture","Travel","Insurance","coworking space","training space"],Owner:["",...PEOPLE],Department:["",...baseTargets.map(t=>t.Department)],Priority:["","LOW","MEDIUM","HIGH"],"Funnel Stage":Object.keys(stages).slice(1),"Next follow-up":"date",Notes:"area","Pain Points":"area"};
 const names=assignOnly?["Owner","Department"]:["Name","Owner","Department","Priority","Phone","Email","City","Field","Next follow-up",...(r&&funnel(r)?["Funnel Stage"]:[]),"Pain Points","Notes"];
 const controls=names.map(h=>field(h,record[h],entries[h]||"text",({Name:"Partner name",Owner:"Responsible VP",City:"Region / city",Field:"Sector",Phone:"Phone number","Funnel Stage":"Sales stage"})[h]||h,h==="Name"||(h==="Owner"&&Boolean(resume)))).join("");
 modal(assignOnly?(resume?resume+" · Assign a VP":"Assign "+r.Name):r?"Edit partner":"Add target",'<div class="fields">'+controls+'</div>',async values=>{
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
 case "logout":await remote("logout");member="";live=false;state=localState();$("dialog").close();switchView(0);break;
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
 if(id==="owner")owner=value;else if(id==="dept")dept=value;else if(id==="stage")stage=value;else return;
 page=0;render();
});
function startGlobe(){
 const canvas=$("globe");
 const context=canvas.getContext("2d");
 const reduce=matchMedia("(prefers-reduced-motion: reduce)");
 let frame=0;
 function draw(time){
   frame=0;
   if(!document.body.classList.contains("locked"))return;
   const size=canvas.clientWidth;
   if(!size)return;
   const pixels=Math.round(size*Math.min(devicePixelRatio,2));
   if(canvas.width!==pixels)canvas.width=canvas.height=pixels;
   context.setTransform(pixels/1000,0,0,pixels/1000,pixels/2,pixels/2);
   context.clearRect(-500,-500,1000,1000);
   context.rotate(-.33);
   const angle=reduce.matches?0:time/12000;
   function project(lat,lon){
     const x=Math.cos(lat)*Math.sin(lon),z=Math.cos(lat)*Math.cos(lon),y=Math.sin(lat);
     return [x*368,(y*.94-z*.341)*368,z*.94+y*.341];
   }
   function stroke(point,n,color,width){
     context.beginPath();
     let pen=false;
     for(let i=0;i<=n;i++){
       const [x,y,z]=point(i/n);
       if(z<0){pen=false;continue;}
       if(pen)context.lineTo(x,y);else context.moveTo(x,y);
       pen=true;
     }
     context.strokeStyle=color;context.lineWidth=width;context.stroke();
   }
   context.beginPath();context.arc(0,0,368,0,2*Math.PI);
   context.fillStyle="#191919";context.fill();
   for(let i=-8;i<=8;i++)stroke(t=>project(i*Math.PI/18,t*2*Math.PI),160,"#ff655e",1.4);
   for(let i=0;i<32;i++)stroke(t=>project((t-.5)*Math.PI,angle+i*Math.PI/16),100,"#ff655e",1.4);
   context.rotate(.14);
   context.beginPath();context.ellipse(0,0,483,107,-.24,0,Math.PI*2);
   context.strokeStyle="#fff6e7";context.lineWidth=3;context.stroke();
   for(let i=0;i<3;i++){
     const a=angle*3.2+i*2*Math.PI/3;
     const x=483*Math.cos(a),y=107*Math.sin(a);
     context.beginPath();context.arc(x*.971+y*.238,y*.971-x*.238,10,0,Math.PI*2);
     context.fillStyle="#fff6e7";context.fill();
   }
   if(!reduce.matches)frame=requestAnimationFrame(draw);
 }
 function restart(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}
 new ResizeObserver(restart).observe(canvas);
 reduce.addEventListener("change",restart);
 restart();
}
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
   switchView(state.role==="Supervisor"?4:0);
 }catch(error){$("loginError").textContent=error.message;}
 finally{button.disabled=false;button.textContent="Sign in ↗";}
};
startGlobe();
render();
if(!window.BCX_LOCAL){
 const button=$("submitLogin");
 button.disabled=true;
 remote("read").then(next=>{
   member=next.member;state=next;live=true;
   switchView(state.role==="Supervisor"?4:0);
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
    $("syncStatus").textContent="Google Sheets connected";
  }catch{
    if(live)$("syncStatus").textContent="Refresh failed · Retrying";
  }finally{refreshing=false;}
}
if(!window.BCX_LOCAL){
  setInterval(checkForTeamChanges,60000);
  document.addEventListener("visibilitychange",checkForTeamChanges);
}