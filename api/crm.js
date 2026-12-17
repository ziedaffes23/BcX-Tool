// Forward authenticated requests only to the committee's configured Apps Script deployment.
module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","private, no-store");
  if(req.method!=="POST")return res.status(405).json({error:"POST required."});
  const endpoint=process.env.BCX_SCRIPT_URL;
  if(!endpoint||!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint))return res.status(503).json({error:"The team workbook connection still needs activation."});
  try{
    const payload=typeof req.body==="string"?JSON.parse(req.body):req.body;
    if(!payload?.key || !["read","save","contact"].includes(payload.action))return res.status(400).json({error:"Invalid workspace request."});
    const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(payload),signal:AbortSignal.timeout(50000)});
    const body=await result.json();return res.status(body.error?400:200).json(body);
  }catch{return res.status(502).json({error:"Workbook response unavailable. Refresh the activity log before repeating an outreach action."});}
};
