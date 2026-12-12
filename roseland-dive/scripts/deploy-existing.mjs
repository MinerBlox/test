import { readFile, readdir } from "node:fs/promises";
const project=new URL("../",import.meta.url);
const account="f86db63e8bfe805141b52fbbee59aa38",database="daae299d-6f8f-4a09-8aba-9f88a3bd8ffb",worker="roseland-dive";
const token=process.env.CUSTOM_DIVE_CF_TOKEN;
const base="https://api.cloudflare.com/client/v4/accounts/"+account,scriptPath="/workers/scripts/"+worker;
async function call(path,method="GET",body){
 const headers={Authorization:"Bearer "+token};
 if(body&&!(body instanceof FormData))headers["Content-Type"]="application/json";
 const res=await fetch(base+path,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(90000)});
 let data;try{data=await res.json()}catch{throw Error(method+" "+path+": HTTP "+res.status)}
 if(!res.ok||!data.success)throw Error(method+" "+path+": "+(data.errors||[]).map(x=>x.code+" "+x.message).join("; "));
 return data.result;
}
const config={main_module:"worker.js",compatibility_date:"2026-12-11",keep_assets:true,keep_bindings:["secret_text","secret_key","plain_text","json"],assets:{config:{run_worker_first:true,html_handling:"none",not_found_handling:"none"}},bindings:[{type:"d1",name:"DB",id:database},{type:"assets",name:"ASSETS"}]};
const form=new FormData();
form.append("metadata",new Blob([JSON.stringify(config)],{type:"application/json"}));
for(const file of (await readdir(new URL("src/",project),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
 if(!file.isFile()||!file.name.endsWith(".js"))throw Error("Unexpected source entry: "+file.name);
 form.append(file.name,new Blob([await readFile(new URL("src/"+file.name,project))],{type:"application/javascript+module"}),file.name);
}
if(!form.has("worker.js"))throw Error("Missing Worker entry point");
const sql=(await readFile(new URL("schema.sql",project),"utf8")).replace(/^\s*--.*$/gm,"").split(";").map(x=>x.trim()).filter(Boolean);
if(!sql.length||sql.some(x=>!/^CREATE\s+(?:TABLE|(?:UNIQUE\s+)?INDEX)\s+IF\s+NOT\s+EXISTS\b/i.test(x)))throw Error("Schema includes a non-additive migration: review manually");
if(process.argv.includes("--dry-run")){console.log("Validated upload manifest ("+[...form.keys()].length+" parts) and "+sql.length+" additive schema statements; no network calls.");process.exit(0)}
if(!token)throw Error("Set CUSTOM_DIVE_CF_TOKEN in GitHub Actions secrets first.");
const before=await call(scriptPath+"/settings"),bindings=before.bindings||[];
if(!bindings.some(b=>b.name==="DB"&&b.type==="d1"&&b.id===database))throw Error("Existing DB binding differs; aborting.");
if(!bindings.some(b=>b.name==="ADMIN_PASSWORD"&&b.type==="secret_text"))throw Error("Existing admin secret not found; aborting.");
if(!bindings.some(b=>b.name==="ASSETS"&&b.type==="assets"))throw Error("Existing ASSETS binding not found; aborting.");
if(bindings.some(b=>!["DB","ASSETS"].includes(b.name)&&!config.keep_bindings.includes(b.type)))throw Error("Unexpected Worker binding; review deployment metadata.");
for(const statement of sql){
 const result=await call("/d1/database/"+database+"/query","POST",{sql:statement});
 if(!Array.isArray(result)||result.some(r=>r.success!==true))throw Error("D1 migration did not succeed");
}
console.log("Additive D1 schema applied.");
await call(scriptPath,"PUT",form);
console.log("Worker code uploaded with keep_assets; existing secrets retained.");
for(const [path,type,marker] of [["/","text/html","rd-mirror/scores.js"],["/admin","text/html","Custom Dive"],["/rd-mirror/runtime.js","javascript",""],["/api/dives","application/json",""]]){
 let good=false;
 for(let i=0;i<6;i++){
  try{const r=await fetch("https://customkrillion.pages.dev"+path,{cache:"no-store",signal:AbortSignal.timeout(15000)});if(r.ok&&(r.headers.get("content-type")||"").includes(type)){const body=await r.text();if(!marker||body.includes(marker)){good=true;break}}}catch{}
  await new Promise(resolve=>setTimeout(resolve,3000));
 }
 if(!good)throw Error("Deployment uploaded, but live smoke check failed: "+path+"; review Cloudflare deployment or roll back.");
}
console.log("Live homepage, admin, runtime asset and archive API smoke checks passed.");
