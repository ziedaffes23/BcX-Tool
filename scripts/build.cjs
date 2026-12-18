const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname,"..");
const dest = path.join(root,"dist");
fs.mkdirSync(dest,{recursive:true});
for(const file of ["im.png","lc-thyna.png","index.html","style.css","app.js","data.js","config.js","import.js"]) fs.copyFileSync(path.join(root,"public",file),path.join(dest,file));
