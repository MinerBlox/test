// Static mirror adapter. No requests are forwarded to the original site.
const policy="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
const safety={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":policy};
export function missingMirror(){return new Response("Original frontend bundle is not installed. The admin editor remains available at /admin. See MIRROR.md for setup.",{status:503,headers:{...safety,"Content-Type":"text/plain; charset=utf-8"}});}
export function isMirrorAsset(path){return /^\/(?:_next\/static\/|gen\/|tiers\/|sounds\/|audio\/|fonts\/|images\/|assets\/|sprites\/|sfx\/|music\/|rd-mirror\/)/.test(path)||/^\/[^/]+\.(?:webp|png|jpg|jpeg|svg|ico|gif|avif|mp3|wav|ogg|m4a|aac|woff2?|ttf|otf|css|js|wasm|webmanifest)$/i.test(path);}
export async function serveMirror(req,env,path){
 if(!env.ASSETS)return missingMirror();
 const url=new URL(req.url);url.pathname=path==="/"?"/index.html":path;
 const asset=await env.ASSETS.fetch(new Request(url,{method:req.method==="HEAD"?"HEAD":"GET"}));
 if(!asset.ok)return new Response("Mirror asset not found",{status:asset.status,headers:safety});
 const h=new Headers(asset.headers);for(const [k,v] of Object.entries(safety))h.set(k,v);
 h.delete("Set-Cookie");return new Response(asset.body,{status:asset.status,headers:h});
}
export function daily(game){return {date:"2099-01-01",dayNumber:1,resetsAt:"2099-12-31T05:00:00.000Z",prompts:game.qs.map((q,i)=>({id:"p"+(i+1),text:q.q}))};}
export function reveals(game){const names={p:"plankton",c:"tooclever",s:"schooler",r:"rare",d:"deepcut",k:"krillion"},pts={p:10,c:15,s:30,r:60,d:85,k:100};return {date:"2099-01-01",rounds:game.qs.map((q,i)=>({id:"p"+(i+1),promptId:"p"+(i+1),round:"p"+(i+1),text:q.q,promptText:q.q,answers:[...q.a].sort((a,b)=>pts[b.k]-pts[a.k]).map(a=>({answer:a.t,displayAnswer:a.t,tier:names[a.k],score:pts[a.k],quip:a.quip}))}))};}
