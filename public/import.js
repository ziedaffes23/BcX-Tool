function parseExport(text){
  const rows=[];let row=[],field="",quoted=false;
  text=text.replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted && text[i+1]==='"'){field+='"';i++;}
      else if(quoted || !field)quoted=!quoted;
      else field+=c;
    }else if(c===";"&&!quoted){row.push(field);field="";}
    else if((c==="\n"||c==="\r")&&!quoted){
      if(c==="\r"&&text[i+1]==="\n")i++;
      row.push(field);rows.push(row);row=[];field="";
    }else field+=c;
  }
  if(field||row.length){row.push(field);rows.push(row);}
  const headers=rows.shift()||[];
  if(!["ID","Name","Funnel Stage","Department"].every(h=>headers.includes(h)))throw Error("Select a semicolon-delimited partner export with ID, Name, Department and Funnel Stage columns.");
  const seen=new Set();
  const partners=rows.filter(row=>row.some(Boolean)).map(row=>{
    const r=Object.fromEntries(headers.map((h,i)=>[h,row[i]||""]));
    if(!r.ID||!r.Name||seen.has(r.ID))throw Error("A row has a missing or duplicate partner ID or missing name.");
    seen.add(r.ID);return r;
  });
  if(!partners.length)throw Error("This CSV has no partner records.");
  const targets=[["iGV","Fatma Guermazi"],["iGT","Adem Bahri"],["BD&EwA","Abderrahmen Bouderbela"]].map(([Department,owner])=>({Department,"Department owner":owner,"Signed target":""}));
  return {partners,targets};
}
document.addEventListener("change",async e=>{
  if(e.target.id!=="csvUpload"||!e.target.files.length)return;
  try{
    const snap=parseExport(await e.target.files[0].text());localStorage.setItem(localKey,JSON.stringify(snap));fileMode=true;await loadState();ready=true;
    $("notice").textContent="Private local workspace. Changes are saved in this browser.";render();
  }catch(error){$("notice").textContent=error.message;}
});
