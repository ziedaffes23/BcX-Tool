const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname,"..");
const dest = path.join(root,"dist");
fs.mkdirSync(dest,{recursive:true});
for(const file of ["site.webmanifest","sw.js","icon192.png","icon512.png","sheets4-licenses.txt","sheets4.js","calendar.js","igt.png","igv.png","bd.jpg","bcx-logo.png","connect.svg","manrope.woff2","manrope-LICENSE.txt","im.png","lc-thyna.png","index.html","style.css","app.js","data.js","config.js","import.js"]) fs.copyFileSync(path.join(root,"public",file),path.join(dest,file));
