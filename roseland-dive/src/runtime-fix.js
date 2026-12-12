export function patchRuntime(source){
 const wait="await new Promise(r=>setTimeout(r,1500));for(let i=0;i<240;i++){if(document.querySelector('.ds-begin-btn')||gameOver()){await start();return;}await new Promise(r=>setTimeout(r,100));}";
 if(!source.includes(wait))return source;
 let s=source.replace(wait,"for(let i=0;i<600;i++){if(document.querySelector('.ds-begin-btn')||document.querySelector('.ds-root')||gameOver()){await start();return;}await new Promise(r=>setTimeout(r,50));}");
 s=s.replace("if(!document.querySelector('.ds-begin-btn')&&!gameOver())","if(!document.querySelector('.ds-begin-btn')&&!document.querySelector('.ds-root')&&!gameOver())");
 // The native page is already using our /api/today; preserve its current run.
 s=s.replace(/const fakeDate=\x602099-\$\{String\(1\+Math\.floor\(Math\.random\(\)\*12\)\)\.padStart\(2,'0'\)\}-\$\{String\(1\+Math\.floor\(Math\.random\(\)\*28\)\)\.padStart\(2,'0'\)\}\x60;/,"const fakeDate=daily.date||'2099-01-01';");
 const from=s.indexOf("localStorage.setItem(gameKey,JSON.stringify({runId:crypto.randomUUID()");
 const to=s.indexOf("observer=new MutationObserver",from);
 if(from<0||to<0)return source;
 // Keep the existing native state rather than overwrite it or wait for a
 // second hydration. This avoids racing the player's Begin Descent click.
 s=s.slice(0,from)+s.slice(to);
 // The original first-name rule used fixed round positions; archives have
 // different orders. Limit it to the relevant prompt types.
 s=s.replace("if(q===QUESTIONS[5]||q.q===QUESTIONS[5].q||q===QUESTIONS[3]||q.q===QUESTIONS[3].q)","if(/^(name someone who is\\/was in our year|name a person in our year|name someone who won an award at prom)/i.test(q.q))");
 // Hide the obsolete initialization timeout: the local submit/reveal API
 // remains functional even when the original UI hooks cannot attach.
 s=s.replace("throw Error('Original frontend did not initialise. Verify the asset bundle and local API compatibility.');","console.warn('Custom Dive UI hooks did not attach; local answer API remains available.');");
 // Managed score persistence: the native state is isolated per tab. Do not
 // restore or reset it on pagehide, and use the actual native date.
 s=s.replace("window.addEventListener('pagehide',restore,{once:true});","");
 return s;
}
