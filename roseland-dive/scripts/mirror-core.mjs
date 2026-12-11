// Transform the user's own v2.8 bookmarklet into a data-driven auto-launch script.
export function extractRuntime(html){
 const m=html.match(/href\s*=\s*["']javascript:([^"']+)["']/i);
 if(!m)throw Error("Cannot find the v2.8 bookmarklet. Use the original launcher HTML.");
 let js=decodeURIComponent(m[1].replace(/&amp;/g,"&"));
 // The original launcher may contain the whole classmate list. Never deploy that embedded copy.
 const lines=js.split(/\r?\n/),i=lines.findIndex(l=>l.startsWith("const QUESTIONS = "));
 if(i<0)throw Error("Cannot locate embedded question list");
 lines[i]="const QUESTIONS = game.qs;";
 js=lines.join("\n");
 const replace=(a,b)=>{if(!js.includes(a))throw Error("Unexpected v2.8 runtime; missing expected integration marker.");js=js.replace(a,b);};
 replace("(() => {","(async () => {");
 replace("'use strict';","'use strict';\nconst game = await fetch('/api/game',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Publish your game in /admin first.');return r.json();});\nif(!Array.isArray(game.qs)||game.qs.length!==7)throw Error('Expected seven custom prompts');");
 // The runtime runs on the authorised mirror origin, not the original domain.
 const hostLine=js.split("\n").find(l=>l.startsWith("if(!/(^|\\.)krillion"));
 if(!hostLine)throw Error("Cannot locate hostname guard");
 replace(hostLine,"if(location.protocol!=='https:'&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')throw Error('Use the private mirror over HTTPS');");
 replace("document.body.append(launcher);","document.body.append(launcher);launcher.hidden=true;");
 // Disable the original bookmarklet's immediate click. Wait for original UI hydration.
 const tail=/;\s*document\.getElementById\('rd-launch'\)\?\.click\(\);void 0;\s*$/;
 if(!tail.test(js))throw Error("Cannot locate bookmarklet launch marker");
 js=js.replace(tail,"");
 const end=js.lastIndexOf("})();");if(end<0)throw Error("Cannot locate runtime end");js=js.slice(0,end)+ "await new Promise(r=>setTimeout(r,1500));for(let i=0;i<240;i++){if(document.querySelector('.ds-begin-btn')||gameOver()){await start();return;}await new Promise(r=>setTimeout(r,100));}\nthrow Error('Original frontend did not initialise. Verify the asset bundle and local API compatibility.');\n})().catch(e=>{console.error('Roseland mirror',e);const p=document.createElement('div');p.setAttribute('role','alert');p.style.cssText='position:fixed;z-index:2147483647;top:10px;left:10px;right:10px;padding:12px;background:#ffd166;color:#102033;font:14px system-ui';p.textContent=e.message;document.body.append(p);});"+js.slice(end+5);
 // Use only local requests. The mirror Worker rejects unmapped upstream APIs.
 replace("if(target.origin!==location.origin)return realFetch(url,opts);","if(target.origin!==location.origin)return new Response('{}',{status:403});");
 return js;
}
export function injectRuntime(html){
 if(!/<\/head>/i.test(html)||!/<\/body>/i.test(html))throw Error("Expected a complete original frontend index.html.");
 if(/rd-mirror\/runtime\.js/.test(html))throw Error("Bundle already patched: use the unmodified original export.");
 // Clear only the custom mirror's old game progress; no real-site cookies/storage are involved.
 const bootstrap="<script>try{localStorage.removeItem('krillion:game:v1')}catch(e){}</script>";
 return html.replace(/<head(?:\s[^>]*)?>/i,m=>m+bootstrap).replace(/<\/body>/i,'<script defer src="/rd-mirror/runtime.js"></script></body>');
}
export function allowedFile(path){
 return /^(_next\/static\/|gen\/|tiers\/|sounds\/|audio\/|fonts\/|images\/|assets\/|sprites\/|sfx\/|music\/)/.test(path)&&/\.(?:js|css|json|webp|png|jpe?g|svg|ico|gif|avif|mp3|wav|ogg|m4a|aac|woff2?|ttf|otf|wasm|webmanifest)$/i.test(path)||/^[^/]+\.(?:webp|png|jpe?g|svg|ico|gif|avif|mp3|wav|ogg|m4a|aac|woff2?|ttf|otf|css|js|wasm|webmanifest)$/i.test(path);
}
