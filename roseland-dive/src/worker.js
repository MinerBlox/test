import { adminPage } from "./admin.js";
import { isMirrorAsset, serveMirror, daily, reveals } from "./mirror.js";
import { validateGame, displayTitle, submitAnswer } from "./logic.js";
import { todayUK, current, validDate, findDive, listDives, publish, saveArchive, editDive, createDive, findAdminDive } from "./archive.js";
import { archiveClient } from "./archive-ui.js";
import { patchRuntime } from "./runtime-fix.js";
import { scoreClient, historyAdmin } from "./score-ui.js";
import { validBrowser, validRun, ownFirst, ownRun, finishRun, decide, comparison, leaderboard, playHistory, editRun, renameRun, deleteRun, publishRun, tagTestRun } from "./scores.js";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8",...extra}});
const html=(data)=>new Response(data,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
// Update only the old product name in the locally generated frontend.
const brand=s=>s.replace(/ROSELAND DIVE/g,"CUSTOM DIVE").replace(/Roseland Dive/g,"Custom Dive").replace(/Roseland dive/g,"Custom dive").replace(/roseland dive/g,"custom dive");
const digest=async(s)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;}
async function token(secret,role,exp){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(role+"."+exp))),x=>x.toString(16).padStart(2,"0")).join("");}
function cookie(req,name){return (req.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";}
async function authenticated(req,env,role){if(role!=="admin")return false;const secret=env.ADMIN_PASSWORD;if(!secret)return false;const [exp,sig]=cookie(req,"rd_"+role).split(".");if(!/^\d+$/.test(exp||"")||Number(exp)<Date.now()/1000)return false;return equal(sig,await token(secret,role,exp));}
async function login(req,env,role){if(role!=="admin")return json({error:"Not found"},404);const secret=env.ADMIN_PASSWORD;const body=await req.json();if(!secret||typeof body.code!=="string"||body.code.length>512||!equal(await digest(body.code),await digest(secret)))return json({error:"Incorrect access code"},401);const seconds=3600;const exp=String(Math.floor(Date.now()/1000)+seconds);const sig=await token(secret,role,exp);return json({ok:true},200,{"Set-Cookie":"rd_"+role+"="+exp+"."+sig+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+seconds});}
export default {async fetch(req,env){try{
 const u=new URL(req.url), p=u.pathname, method=req.method;
 if(p==="/robots.txt")return new Response("User-agent: *\nDisallow: /\n",{headers});
 if(!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<16)return json({error:"Configure ADMIN_PASSWORD (16+ characters) first."},503);
 if(method!=="GET"&&method!=="HEAD"&&req.headers.get("Origin")!==u.origin)return json({error:"Invalid origin"},403);
 const date=u.searchParams.get("dive");if(date&&!validDate(date))return json({error:"Invalid dive date"},400);

 if((method==="GET"||method==="HEAD")&&p==="/archive"){return new Response(null,{status:302,headers:{...headers,Location:"/?archive=1"}});}
 if((method==="GET"||method==="HEAD")&&p==="/"){
  const entry=await findDive(env.DB,date);if(!entry)return json({error:"Dive not found"},404);

  const result=await serveMirror(req,env,p);if(!result.ok||method==="HEAD")return result;
  const original=brand(await result.text());const changed=original.replace(/<head(?:\s[^>]*)?>/i,m=>m+'<script src="/rd-mirror/archive.js"></script><script src="/rd-mirror/scores.js"></script>');
  const h=new Headers(result.headers);h.delete("Content-Length");h.delete("Content-Encoding");return new Response(changed,{status:result.status,headers:h});
 }
 if(method==="GET"&&p==="/rd-mirror/scores.js")return new Response(scoreClient,{headers:{...headers,"Content-Type":"application/javascript; charset=utf-8"}});
 if(p.startsWith("/api/scores/")){
  let browser=cookie(req,"rd_browser");const extra={};
  if(!validBrowser(browser)){browser=crypto.randomUUID().replaceAll("-","");extra["Set-Cookie"]="rd_browser="+browser+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000";}
  const entry=await findDive(env.DB,date);if(!entry)return json({error:"Dive not found"},404,extra);
  const active=await current(env.DB),isCurrent=active?.date===entry.date&&entry.date===todayUK();
  if(method==="GET"&&p==="/api/scores/context"){
   return json({date:entry.date,current:isCurrent,first:await ownFirst(env.DB,browser,entry.date)},200,extra);
  }
  if(method==="GET"&&p==="/api/scores/board"){
   const id=u.searchParams.get("run"),run=validRun(id)?await ownRun(env.DB,browser,id):null;
   const score=run?.date===entry.date?run.score:0;
   return json({date:entry.date,run:run?.date===entry.date?run:null,comparison:await comparison(env.DB,entry.date,browser,score),leaderboard:await leaderboard(env.DB,entry.date)},200,extra);
  }
  if(method==="POST"&&(p==="/api/scores/finish"||p==="/api/scores/decision")){
   const raw=await req.text();if(raw.length>24000)return json({error:"Request too large"},413,extra);
   try{const body=JSON.parse(raw);let run;
    if(p.endsWith("/finish"))run=await finishRun(env.DB,browser,body.runId,entry.date,isCurrent,entry.game,body.results);
    else{if(!isCurrent)throw Error("Only today's first dive can join the leaderboard");const own=await ownRun(env.DB,browser,body.runId);if(own?.date!==entry.date)throw Error("Invalid dive");run=await decide(env.DB,browser,body.runId,body.name,body.publish===true);}
    return json({run},200,extra);
   }catch(e){return json({error:e.message},400,extra);}
  }
  return json({error:"Not found"},404,extra);
 }
 if(p==="/api/admin/plays"&&method==="PATCH"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  try{const raw=await req.text();if(raw.length>8192)return json({error:"Request too large"},413);const b=JSON.parse(raw);if(b.action==="rename")return json({run:await renameRun(env.DB,b.browser,b.runId,b.name)});if(b.action==="publish")return json({run:await publishRun(env.DB,b.browser,b.runId,b.name,b.consentConfirmed)});if(b.action==="test")return json({run:await tagTestRun(env.DB,b.browser,b.runId,b.enabled)});return json({run:await editRun(env.DB,b.browser,b.runId,b.index,b)});}
  catch(e){return json({error:e.message},400);}
 }
 if(p==="/api/admin/plays"&&method==="DELETE"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  try{const raw=await req.text();if(raw.length>8192)return json({error:"Request too large"},413);const b=JSON.parse(raw);return json(await deleteRun(env.DB,b.browser,b.runId));}
  catch(e){return json({error:e.message},400);}
 }
 if(p==="/api/admin/plays"&&method==="GET"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  const offset=Math.max(0,Math.min(100000,Number.parseInt(u.searchParams.get("offset")||"0",10)||0));
  return json(await playHistory(env.DB,date,u.searchParams.get("kind"),offset));
 }
 if(method==="GET"&&p==="/rd-mirror/archive.js")return new Response(archiveClient,{headers:{...headers,"Content-Type":"application/javascript; charset=utf-8"}});
 if(method==="GET"&&p==="/api/dives")return json({dives:await listDives(env.DB)});
 if(method==="GET"&&(p==="/admin"||p==="/admin/"))return html(adminPage.replace("</body>","<script>"+historyAdmin+"</script></body>"));
 // Backwards compatibility for old player clients; no access code needed.
 if(method==="POST"&&p==="/api/access")return json({ok:true});
 if(method==="POST"&&p==="/api/admin/login")return login(req,env,"admin");
 if(method==="POST"&&p==="/api/admin/logout")return json({ok:true},200,{"Set-Cookie":"rd_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"});
 if(p==="/api/game"&&method==="GET"){
  const entry=await findDive(env.DB,date);if(!entry)return json({error:"No game published yet"},404);return json(entry.game);
 }
 // Authenticated dated editor: reads and writes target the chosen edition.
 if(p==="/api/admin/dives"&&method==="GET"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  return json({today:todayUK(),dives:await listDives(env.DB,true)});
 }
 if(p==="/api/admin/dive"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  if(!date)return json({error:"Choose a dive date"},400);
  if(method==="GET"){
   const entry=await findAdminDive(env.DB,date);if(!entry)return json({error:"Dive not found"},404);
   return json({...entry,current:(await current(env.DB))?.date===date});
  }
  if(method==="POST"||method==="PUT"){
   const raw=await req.text();if(raw.length>400000)return json({error:"Game is too large"},413);
   try{const game=validateGame(JSON.parse(raw));if(method==="POST")await createDive(env.DB,date,game);else await editDive(env.DB,date,game);return json({ok:true,date,current:(await current(env.DB))?.date===date,scheduled:date>todayUK()});}
   catch(e){return json({error:e.message},400);}
  }
 }
 if(p==="/api/admin/game"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  if(method==="GET"){const entry=await current(env.DB);const game=entry?entry.game:{title:"Custom Dive",secs:25,qs:[]};game.title=displayTitle(game.title);return json(game);}
  if(method==="PUT"){const raw=await req.text();if(raw.length>400000)return json({error:"Game is too large"},413);let game;try{game=validateGame(JSON.parse(raw));}catch(e){return json({error:e.message},400);}await publish(env.DB,game);return json({ok:true});}
 }
 if(p==="/api/admin/archive"&&method==="PUT"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  const raw=await req.text();if(raw.length>400000)return json({error:"Game is too large"},413);
  try{const body=JSON.parse(raw);await saveArchive(env.DB,body.date,validateGame(body.game));return json({ok:true});}catch(e){return json({error:e.message},400);}
 }
 // Native local game fallback: no upstream requests or account/score recording.
 if(p==="/api/submit"&&method==="POST"){
  const raw=await req.text();if(raw.length>8192)return json({error:"Submission too large"},413);
  let body;try{body=JSON.parse(raw);}catch{return json({accepted:false});}
  const entry=await findDive(env.DB,date);if(!entry)return json({error:"No game published yet"},404);
  return json(submitAnswer(entry.game,body));
 }
 if(method==="POST"&&p==="/api/today/complete")return json({ok:true});
 // Original game API compatibility: custom data only, never proxy upstream.
 if(p.startsWith("/api/")||isMirrorAsset(p)){
  if(method==="GET"&&(p==="/api/today"||p==="/api/reveal"||p.startsWith("/api/reveal/")||/^\/api\/(?:today|daily)(?:\/[^/]+)?\/reveal(?:\/|$)/.test(p))){
   const entry=await findDive(env.DB,date);if(!entry)return json({error:"No game published yet"},404);return json(p==="/api/today"?daily(entry.game):reveals(entry.game));
  }
  if(method==="GET"&&p==="/api/announcements/current")return json({announcement:null,expiresAt:"2099-12-31T00:00:00Z"});
  if((method==="GET"||method==="HEAD")&&isMirrorAsset(p)){
   const result=await serveMirror(req,env,p);
   if(p!=="/rd-mirror/runtime.js"||method==="HEAD"||!result.ok)return result;
   const h=new Headers(result.headers);h.delete("Content-Length");h.delete("Content-Encoding");return new Response(patchRuntime(brand(await result.text())),{status:result.status,headers:h});
  }
 }
 return json({error:"Not found"},404);
}catch(e){console.error("Roseland request failed",e);return json({error:"Server unavailable or database not configured"},500);}}};
