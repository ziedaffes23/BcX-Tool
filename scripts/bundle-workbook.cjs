const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,"public",name),"utf8");
let html=read("index.html").replace('<link rel="stylesheet" href="style.css">',()=>"<style>"+read("style.css")+"</style>");
const logo=fs.readFileSync(path.join(root,"public","lc-thyna.png")).toString("base64");
html=html.replaceAll("lc-thyna.png","data:image/png;base64,"+logo);
for(const name of ["config","data","app","import"]){
  html=html.replace('<script src="'+name+'.js"></script>',()=>"<script>"+(name==="config"?"window.BCX_BOUND=true;":"")+read(name+".js")+"</script>");
}
const source=fs.readFileSync(path.join(__dirname,"google-workbook.gs"),"utf8");
fs.writeFileSync(process.argv[2]||"BCX-Workbook.gs","const CRM_HTML = "+JSON.stringify(html)+";\n"+source);
