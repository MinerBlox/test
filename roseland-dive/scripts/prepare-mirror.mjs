import {readFile,mkdir,copyFile,readdir,writeFile,rm,stat} from "node:fs/promises";
import {resolve,join,relative,dirname,sep} from "node:path";
import {extractRuntime,injectRuntime,allowedFile} from "./mirror-core.mjs";
import {readDailyCapture} from "./har-import.mjs";
const [source,launcher]=process.argv.slice(2);
if(!source||!launcher){console.error("Usage: node scripts/prepare-mirror.mjs <authorised-frontend-directory-or-HAR> <roseland-play-v2.8.html>");process.exit(1);}
const src=resolve(source),dest=resolve("mirror-assets");
if(src===dest||src.startsWith(dest+sep)||dest.startsWith(src+sep))throw Error("Source and destination must be separate directories.");
const capture=src.toLowerCase().endsWith(".har")?readDailyCapture(JSON.parse(await readFile(src,"utf8")),allowedFile):null;
const index=capture?capture.html:await readFile(join(src,"index.html"),"utf8");
const script=extractRuntime(await readFile(resolve(launcher),"utf8"));
new Function(script);
const html=injectRuntime(index);
await rm(dest,{recursive:true,force:true});await mkdir(dest,{recursive:true});
let count=0;
async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isSymbolicLink())continue;if(entry.isDirectory()){await walk(path);continue;}if(!entry.isFile())continue;const rel=relative(src,path).split(sep).join("/").replace(/\?[^/]*$/,"");if(!allowedFile(rel))continue;const out=join(dest,rel);await mkdir(dirname(out),{recursive:true});await copyFile(path,out);count++;}}
if(capture){for(const [rel,bytes] of capture.assets){if(rel==="index.html")continue;const out=join(dest,rel);await mkdir(dirname(out),{recursive:true});await writeFile(out,bytes);count++;}console.log("Verified "+capture.required.length+" referenced modern assets.");}else await walk(src);
await mkdir(join(dest,"rd-mirror"),{recursive:true});await writeFile(join(dest,"rd-mirror","runtime.js"),script);
await writeFile(join(dest,"index.html"),html);
if(!count)throw Error("No static assets found. Supply a complete authorised frontend bundle, not just an HTML page.");
const config=await readFile("wrangler.toml","utf8");
if(!/^\s*\[assets\]/m.test(config))await writeFile("wrangler.toml",config+'\n[assets]\ndirectory = "./mirror-assets"\nbinding = "ASSETS"\nrun_worker_first = true\nhtml_handling = "none"\nnot_found_handling = "none"\n');
console.log("Prepared "+count+" static assets and the v2.8 auto-launch runtime. Classmate data remains in D1. Local verification only. Do not publish until browser compatibility and hosting rights are confirmed.");
