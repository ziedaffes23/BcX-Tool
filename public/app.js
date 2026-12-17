const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const views=["Target list","Sales funnel","Follow-ups","Activity log","Performance"];
const stages={LEAD:"Target",CONTACTED:"Contacted",FIRST_MEETING:"First meeting",PROPOSAL:"Proposal",NEGOTIATION:"Negotiation",CONTRACT_SIGNED:"Signed",LOST:"Lost"};
let view=0,page=0,query="",owner="",dept="",stage="",submitAction;
const valid=e=>["Recorded","Sent"].includes(e.Delivery);
const events=r=>state.activities.filter(e=>e["Partner ID"]===r.ID).reverse();
const funnel=r=>Boolean((r["Funnel Stage"]&&r["Funnel Stage"]!=="LEAD")||events(r).some(valid));
const won=r=>r["Funnel Stage"]==="CONTRACT_SIGNED";
const due=r=>r["Next follow-up"]&&!won(r)&&r["Funnel Stage"]!=="LOST";
const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Tunis"});
const date=d=>!d?"Date unavailable":d.length===10?d:new Date(d).toLocaleString("en-GB",{timeZone:"Africa/Tunis",dateStyle:"medium",timeStyle:"short"});
const rate=(n,d)=>d?(100*n/d).toFixed(1)+"%":"—";
const btn=(label,action,id="",cls="")=>`<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const options=(list,value)=>list.map(x=>`<option value="${esc(x)}" ${x===value?"selected":""}>${esc(stages[x]||x)}</option>`).join("");
function field(name,v="",type="text",title=name,required=false){
 const attr=`name="${esc(name)}" ${required?"required":""}`;
 const input=Array.isArray(type)?`<select ${attr}>${options(type,v)}</select>`:type==="area"?`<textarea rows="5" ${attr}>${esc(v)}</textarea>`:`<input ${attr} type="${type}" value="${esc(v)}" ${type==="number"?'min="0" step="1"':""}>`;
 return `<label class="${type==="area"?"wide":""}">${esc(title)}${input}</label>`;
}
function modal(title,body,action,label="Save changes"){
 submitAction=action;
 $("form").innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2>${btn("×","close")}</div>${body}<p class="error" role="alert" id="error"></p>${action?`<div class="bottom">${btn("Cancel","close")}<button class="primary" type="submit">${esc(label)}</button></div>`:""}`;
 if(!$("dialog").open)$("dialog").showModal();
}
function switchView(i){view=i;page=0;query=owner=dept=stage="";render();}
function stat(name,value,note){return `<div class="stat"><label>${name}</label><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`;}
function timeline(items){
 return items.length?'<div class="history">'+items.map(e=>`<article><small>${esc(date(e["Recorded at"]))} · ${esc(e["Responsible VP"])} · ${esc(e.Delivery)}</small><strong>${esc(e.Partner)} · ${esc(e.Type)}</strong> ${esc(valid(e)?e.Outcome:"")}<p>${esc(e.Output)}</p><small>${esc(e["Proof / documents"])} ${e["Next follow-up"]?" · Next "+esc(e["Next follow-up"]):""}</small></article>`).join("")+"</div>":'<p class="empty">No outreach recorded yet.</p>';
}
function actionButtons(r){return `<div class="tile-actions">${btn("Cold call","Cold call",r.ID)}${btn("Email","Email",r.ID)}${btn("•••","detail",r.ID)}</div>`;}
function row(r){
 const last=events(r)[0];
 return `<tr><td>${btn(r.Name,"detail",r.ID,"name")}<small>${esc([r.City,r.Field,r.Department].filter(Boolean).join(" · "))}</small></td>
 <td><span class="contact">${esc(r.Phone||"No phone")}</span><small>${esc(r.Email||"No email")}</small></td>
 <td>${btn(r.Owner||"＋ Assign","assign",r.ID,"name")}<small>${esc(r.Priority||"")}</small></td>
 ${view===0?"":`<td><span class="chip">${esc(stages[r["Funnel Stage"]==="LEAD"&&funnel(r)?"CONTACTED":r["Funnel Stage"]]||"Contacted")}</span><small>${esc(last?date(last["Recorded at"])+" · "+last.Type:"")}</small><small>${esc(last?.Output?.slice(0,85))}</small></td><td>${esc(r["Next follow-up"]||"—")}</td>`}
 <td>${actionButtons(r)}</td></tr>`;
}
function filters(label,id,list,value){return `<select aria-label="${label}" id="${id}"><option value="">${label}</option>${options(list,value)}</select>`;}
function directory(){
 let rows=state.partners.filter(r=>r.ID&&(view===0?!funnel(r):view===1?funnel(r):due(r)));
 if(view===2)rows.sort((a,b)=>a["Next follow-up"].localeCompare(b["Next follow-up"]));
 if(view===1)rows.sort((a,b)=>(events(b)[0]?.["Recorded at"]||"").localeCompare(events(a)[0]?.["Recorded at"]||""));
 rows=rows.filter(r=>(!owner||(r.Owner||"Unassigned")===owner)&&(!dept||r.Department===dept)&&(!stage||r["Funnel Stage"]===stage)&&[r.Name,r.Email,r.Phone,r.City,r.Field,r.Owner].join(" ").toLowerCase().includes(query.toLowerCase()));
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/15)-1));
 return `<div class="panel"><div class="row spread"><h2>${["Ready for outreach","Contacted partners","Next actions"][view]} · ${rows.length}</h2>${btn("Refresh","refresh")}</div>
 <div class="toolbar"><input id="query" aria-label="Search partners" value="${esc(query)}" placeholder="Search names, phone, email, city…">${filters("All VPs","owner",["Unassigned",...PEOPLE],owner)}${filters("Departments","dept",baseTargets.map(t=>t.Department),dept)}${view===1?filters("Stages","stage",Object.keys(stages).slice(1),stage):""}</div>
 <div class="scroll"><table><thead><tr><th>Partner</th><th>Contact</th><th>Assigned VP</th>${view?"<th>Latest activity</th><th>Next date</th>":""}<th>Outreach</th></tr></thead><tbody>${rows.slice(page*15,page*15+15).map(row).join("")}</tbody></table></div>
 ${rows.length?"":'<p class="empty">No matching partners. Log a call or send an email to move a target into the funnel.</p>'}
 <div class="bottom"><span>Page ${page+1} of ${Math.max(1,Math.ceil(rows.length/15))}</span><div>${page?btn("Previous","prev"):""} ${rows.length>(page+1)*15?btn("Next","next"):""}</div></div></div>`;
}
function performance(){
 const ts=state.targets.filter(t=>t.Department),goal=ts.every(t=>t["Signed target"]!=="")?ts.reduce((n,t)=>n+Number(t["Signed target"]),0):null;
 function card(title,rows,n,person){
 const count=rows.filter(won).length;
 return `<div class="deptbox"><h2>${esc(title)}</h2><p>${esc(person||"All departments")}</p><strong>${count} / ${n??"—"}</strong> signed<div class="bar"><i style="width:${n?Math.min(100,100*count/n):0}%"></i></div><p>${n===null?"Allocation pending":rate(count,n)+" achieved · "+Math.max(0,n-count)+" remaining"}</p><small>${rows.length} partners · ${rate(count,rows.length)} conversion</small><p>${person?btn("Edit target","goal",title):""}</p></div>`;
 }
 return card("Overall BCX target",state.partners,goal)+`<div class="deptgrid sectionline">${ts.map(t=>card(t.Department,state.partners.filter(r=>r.Department===t.Department),t["Signed target"]===""?null:Number(t["Signed target"]),t["Department owner"])).join("")}</div><section class="panel"><h2>VP activity</h2>${PEOPLE.map(p=>{const items=state.activities.filter(e=>e["Responsible VP"]===p&&valid(e));return `<p class="sectionline"><b>${esc(p)}</b> · ${state.partners.filter(r=>r.Owner===p).length} assigned · ${items.filter(e=>e.Type==="Cold call").length} calls · ${items.filter(e=>e.Type==="Email").length} emails</p>`}).join("")}</section>`;
}
function render(){
 const rows=state.partners.filter(r=>r.ID),targets=rows.filter(r=>!funnel(r)),signed=rows.filter(won).length;
 $("connection").textContent=live?member+" · Connected":state.demo?"Demo · Open workspace":"Local · Open workspace";
 document.querySelector("nav").innerHTML=views.map((v,i)=>btn(v,"view",i,view===i?"active":"")).join("")+btn("Workspace","workspace");
 $("content").innerHTML=`<div class="head"><div><p class="kicker">Partner outreach / 27.28</p><h1>${views[view]}</h1></div>${btn("＋ Add target","add","","primary")}</div>
 <div class="stats">${stat("Target list",targets.length,targets.filter(r=>!r.Owner).length+" awaiting assignment")}${stat("In the funnel",rows.length-targets.length,"Including signed partners")}${stat("Follow-ups",rows.filter(due).length,rows.filter(r=>due(r)&&r["Next follow-up"]<=today()).length+" due by today")}${stat("Signed",signed,rate(signed,rows.length)+" overall conversion")}</div>
 ${state.demo?'<div class="msg">Sample workspace · '+btn("Open partner list","workspace")+'</div>':""}
 ${view<3?directory():view===3?'<div class="panel"><div class="row spread"><h2>Outreach history</h2>'+btn("Refresh","refresh")+'</div>'+timeline([...state.activities].reverse())+'</div>':performance()}`;
}
function edit(r,assignOnly=false){
 const record=r||{ID:crypto.randomUUID(),Status:"ACTIVE","Funnel Stage":"LEAD",Priority:"MEDIUM"};
 const entries={Owner:["",...PEOPLE],Department:["",...baseTargets.map(t=>t.Department)],Priority:["","LOW","MEDIUM","HIGH"],"Funnel Stage":Object.keys(stages).slice(1),"Next follow-up":"date",Notes:"area","Pain Points":"area"};
 const names=assignOnly?["Owner","Department"]:["Name","Owner","Department","Priority","Phone","Email","City","Field","Next follow-up",...(r&&funnel(r)?["Funnel Stage"]:[]),"Pain Points","Notes"];
 const controls=names.map(h=>field(h,record[h],entries[h]||"text",h==="Owner"?"Assigned VP":h,h==="Name")).join("");
 modal(assignOnly?"Assign "+r.Name:r?"Edit partner":"Add target",'<div class="fields">'+controls+'</div>',async values=>{
   if(!assignOnly&&!values.Name.trim())throw Error("Enter the partner name.");
   await saveRecord("partners",r,{...record,...values});if(!r)switchView(0);
 });
}
function detail(r){
 const pairs=HEADERS.filter(k=>r[k]&&!["ID","Name","Org ID"].includes(k));
 modal(r.Name,`<div class="buttons">${btn("Edit","edit",r.ID)}${btn("Assign VP","assign",r.ID)}${actionButtons(r)}${btn("Meeting","Meeting",r.ID)}${btn("Follow-up","Follow-up",r.ID)}</div>
 <dl class="detailgrid">${pairs.map(k=>`<div><dt>${esc(k)}</dt><dd>${esc(r[k])}</dd></div>`).join("")}</dl><h3>Touchpoint history</h3>${timeline(events(r))}`);
}
function outreach(r,type){
 if(!r.Owner)return edit(r,true);
 if(live&&member!==r.Owner)throw Error("Assigned to "+r.Owner+". Sign in as the assigned VP or update the assignment.");
 const email=type==="Email",id=crypto.randomUUID(),phone=(r.Phone||"").replace(/[^+\d]/g,"");
 const message="Bonjour,\n\nJe suis "+r.Owner+", membre de l’équipe AIESEC à Thyna. Nous souhaitons échanger avec "+r.Name+" sur vos priorités et explorer une collaboration autour du développement des jeunes.\n\nSeriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\nBien cordialement,\n"+r.Owner+"\nAIESEC à Thyna";
 const info=`<p>${esc(r.Name)} · ${esc(r.Owner)} · ${esc(date(new Date().toISOString()))}</p>`;
 if(email&&(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(r.Email?.trim()||"")||/^x@x\.x$/i.test(r.Email.trim())))return modal("Verify recipient",info+'<p class="msg">Add a valid partner email before sending.</p>'+btn("Edit partner","edit",r.ID));
 const form=email?`<p>To ${esc(r.Email)}</p>${live?"":'<p class="msg">Preview only. Sign in to send and save the email to the team log.</p>'}<div class="fields">${field("subject","AIESEC à Thyna × "+r.Name+" | Proposition de partenariat","text","Subject",true)}${field("nextDate","","date","Next follow-up")}${field("output",message,"area","Message",true)}</div>`:`<p class="sub">${phone?'<a href="tel:'+phone+'">Dial '+esc(r.Phone)+'</a>':"Phone unavailable"}</p><div class="fields">${field("outcome","",["","Interested","No answer","Call back","Meeting booked","Proposal requested","Declined","Wrong number","Completed"],"Outcome",true)}${field("nextDate","","date","Next follow-up")}${field("output","","area","Output / conversation notes",true)}${field("proof","","url","Document or proof link")}</div>`;
 modal(type,info+form,email&&!live?null:async values=>{
  if(!values.output.trim())throw Error("Add the message or outcome notes.");
  await contact({...values,type,id,partnerId:r.ID,owner:r.Owner,to:(r.Email||"").trim()});switchView(1);
 },email?"Send email":"Log "+type.toLowerCase());
}

async function unlock(code){
 const key=await crypto.subtle.importKey("raw",Uint8Array.from(atob(code),c=>c.charCodeAt(0)),"AES-GCM",false,["decrypt"]);
 const selected=$("privateFile")?.files?.[0];
 if(!selected)throw Error("Choose the BCX register file first.");
 const buf=new Uint8Array(await selected.arrayBuffer());
 const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:buf.slice(0,12)},key,buf.slice(12));
 const data=JSON.parse(new TextDecoder().decode(raw));
 if(!state.demo&&localStorage.getItem(storageKey))throw Error("This browser already has a private list. Open it from a fresh browser profile to avoid overwriting edits.");
 localStorage.setItem(storageKey,JSON.stringify(data));live=false;state=data;switchView(0);
}
function workspace(){
 const source=live?"Connected as "+esc(member):"Local edits are stored in this browser.";
 modal("Open workspace",`<p>${source}</p><p class="sub"><a href="${workbook}" target="_blank" rel="noopener">Open Google Sheets ↗</a></p>
 ${live?btn("Sign out","logout"):`<div class="fields"><label>Private register file<input type="file" id="privateFile" accept=".bin"></label>${field("code","","password","Private list code or team key",true)}</div><p class="muted">Choose the private register and enter the list code to open contacts on this device. A team key connects to the Google Sheets service.</p>${state.demo?'<div class="sectionline">Or open a local partner CSV <input type="file" accept=".csv" id="csv"></div>':""}`}`,live?null:async values=>{
 const code=values.code.trim();
 if(code.length===44){try{await unlock(code);}catch(e){throw Error(e.name==="OperationError"?"Invalid private list code.":e.message);}}
 else{await signIn(code);switchView(0);}
 },"Open workspace");
}
$("connection").onclick=workspace;
$("form").onsubmit=async e=>{
 e.preventDefault();if(!submitAction)return;
 const buttons=[...$("form").querySelectorAll("button")],values=Object.fromEntries(new FormData(e.target));
 buttons.forEach(b=>b.disabled=true);
 try{await submitAction(values);$("dialog").close();render();$("notice").textContent=live?"Shared workspace updated.":"Local workspace updated.";}
 catch(err){$("error").textContent=err.message;}
 finally{buttons.forEach(b=>b.disabled=false);}
};
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b)return;
 const {action,id}=b.dataset,r=state.partners.find(r=>r.ID===id);
 $("notice").textContent="";
 try{
 switch(action){
 case "close":$("dialog").close();break;
 case "view":switchView(+id);break;
 case "next":page++;render();break;
 case "prev":page--;render();break;
 case "detail":detail(r);break;
 case "add":edit();break;
 case "edit":edit(r);break;
 case "assign":edit(r,true);break;
 case "refresh":await refresh();render();break;
 case "workspace":workspace();break;
 case "logout":sessionStorage.removeItem("bcx-member-key");memberKey=member="";live=false;state=localState();$("dialog").close();switchView(0);break;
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
 if(id==="csv"&&e.target.files.length){
 try{const data=parseExport(await e.target.files[0].text());data.activities=[];localStorage.setItem(storageKey,JSON.stringify(data));state=data;$("dialog").close();switchView(0);}
 catch(err){$("error").textContent=err.message;}return;
 }
 if(id==="owner")owner=value;else if(id==="dept")dept=value;else if(id==="stage")stage=value;else return;
 page=0;render();
});
render();
if(memberKey)signIn(memberKey).then(render).catch(e=>{$("notice").textContent=e.message;});

