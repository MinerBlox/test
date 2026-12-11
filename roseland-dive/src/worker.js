import { adminPage } from "./pages.js";
import { gatePage, missingMirror, isMirrorAsset, serveMirror, daily, reveals } from "./mirror.js";
import { validateGame } from "./logic.js";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8",...extra}});
const html=(data)=>new Response(data,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
const digest=async(s)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;}
async function token(secret,role,exp){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(role+"."+exp))),x=>x.toString(16).padStart(2,"0")).join("");}
function cookie(req,name){return (req.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";}
async function authenticated(req,env,role){const secret=role==="admin"?env.ADMIN_PASSWORD:env.PLAYER_CODE;if(!secret)return false;const [exp,sig]=cookie(req,"rd_"+role).split(".");if(!/^\d+$/.test(exp||"")||Number(exp)<Date.now()/1000)return false;return equal(sig,await token(secret,role,exp));}
async function login(req,env,role){const secret=role==="admin"?env.ADMIN_PASSWORD:env.PLAYER_CODE;const body=await req.json();if(!secret||typeof body.code!=="string"||body.code.length>512||!equal(await digest(body.code),await digest(secret)))return json({error:"Incorrect access code"},401);const seconds=role==="admin"?3600:604800;const exp=String(Math.floor(Date.now()/1000)+seconds);const sig=await token(secret,role,exp);return json({ok:true},200,{"Set-Cookie":"rd_"+role+"="+exp+"."+sig+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+seconds});}
export default {async fetch(req,env){try{
 const u=new URL(req.url), p=u.pathname, method=req.method;
 if(p==="/robots.txt")return new Response("User-agent: *\nDisallow: /\n",{headers});
 if(!env.ADMIN_PASSWORD||!env.PLAYER_CODE||env.ADMIN_PASSWORD===env.PLAYER_CODE||env.ADMIN_PASSWORD.length<16||env.PLAYER_CODE.length<12)return json({error:"Configure distinct ADMIN_PASSWORD (16+ characters) and PLAYER_CODE (12+ characters) secrets first."},503);
 if(method!=="GET"&&method!=="HEAD"&&req.headers.get("Origin")!==u.origin)return json({error:"Invalid origin"},403);
 if((method==="GET"||method==="HEAD")&&p==="/"){
  if(!await authenticated(req,env,"player")&&!await authenticated(req,env,"admin"))return gatePage();
  return serveMirror(req,env,p);
 }
 if(method==="GET"&&(p==="/admin"||p==="/admin/"))return html(adminPage);
 if(method==="POST"&&p==="/api/access")return login(req,env,"player");
 if(method==="POST"&&p==="/api/admin/login")return login(req,env,"admin");
 if(method==="POST"&&p==="/api/admin/logout")return json({ok:true},200,{"Set-Cookie":"rd_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"});
 if(p==="/api/game"&&method==="GET"){
  if(!await authenticated(req,env,"player")&&!await authenticated(req,env,"admin"))return json({error:"Invite required"},401);
  const row=await env.DB.prepare("SELECT data FROM game WHERE id=1").first();return row?json(JSON.parse(row.data)):json({error:"No game published yet"},404);
 }
 if(p==="/api/admin/game"){
  if(!await authenticated(req,env,"admin"))return json({error:"Admin login required"},401);
  if(method==="GET"){const row=await env.DB.prepare("SELECT data FROM game WHERE id=1").first();return json(row?JSON.parse(row.data):{title:"Roseland Dive",secs:25,qs:[]});}
  if(method==="PUT"){const raw=await req.text();if(raw.length>400000)return json({error:"Game is too large"},413);let game;try{game=validateGame(JSON.parse(raw));}catch(e){return json({error:e.message},400);}await env.DB.prepare("INSERT INTO game (id,data) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").bind(JSON.stringify(game)).run();return json({ok:true});}
 }
 // Original game API compatibility: custom data only, never proxy upstream.
 if(p.startsWith("/api/")||isMirrorAsset(p)){
  if(!await authenticated(req,env,"player")&&!await authenticated(req,env,"admin"))return json({error:"Invite required"},401);
  if(method==="GET"&&(p==="/api/today"||p==="/api/reveal"||p.startsWith("/api/reveal/")||/^\/api\/(?:today|daily)(?:\/[^/]+)?\/reveal(?:\/|$)/.test(p))){
   const row=await env.DB.prepare("SELECT data FROM game WHERE id=1").first();if(!row)return json({error:"No game published yet"},404);
   const game=JSON.parse(row.data);return json(p==="/api/today"?daily(game):reveals(game));
  }
  if(method==="GET"&&p==="/api/announcements/current")return json({announcement:null,expiresAt:"2099-12-31T00:00:00Z"});
  if((method==="GET"||method==="HEAD")&&isMirrorAsset(p))return serveMirror(req,env,p);
 }
 return json({error:"Not found"},404);
}catch(e){console.error("Roseland request failed",e);return json({error:"Server unavailable or database not configured"},500);}}};
