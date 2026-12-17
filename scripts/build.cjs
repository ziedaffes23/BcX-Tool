const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname,"..");
const dest = path.join(root,"dist");
fs.mkdirSync(dest,{recursive:true});
for(const file of ["index.html","style.css","app.js","data.js","config.js","import.js"]) fs.copyFileSync(path.join(root,"public",file),path.join(dest,file));
const clientId=process.env.GOOGLE_CLIENT_ID;
if(clientId) fs.appendFileSync(path.join(dest,"config.js"),"\nwindow.BCX_CONFIG.clientId = "+JSON.stringify(clientId)+";\n");
console.log("Built BCX Connect in dist.");
