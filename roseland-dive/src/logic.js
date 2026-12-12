export const tiers={p:{name:"Plankton",pts:10,color:"#94a8c3"},c:{name:"Too Clever",pts:15,color:"#e5a7e9"},s:{name:"Schooler",pts:30,color:"#44d4e9"},r:{name:"Rare",pts:60,color:"#ff666a"},d:{name:"Deep Cut",pts:85,color:"#aa8aff"},k:{name:"Krillion",pts:100,color:"#ffd266"}};
export function displayTitle(title){return typeof title==="string"&&/^roseland dive$/i.test(title.trim())?"Custom Dive":title;}
export function validateGame(raw){
 const g=raw?.game??raw;
 if(!g||!Array.isArray(g.qs)||g.qs.length!==7)throw Error("Exactly seven questions are required.");
 const str=(s,max)=>{if(typeof s!=="string"||!s.trim()||s.length>max)throw Error("Invalid or empty text");return s.trim();};
 const aliases=(a)=>{if(a==null)return [];if(!Array.isArray(a)||a.length>100)throw Error("Invalid aliases");return a.map(x=>str(x,160));};
 return {title:str(displayTitle(g.title)||"Custom Dive",80),secs:25,qs:g.qs.map(q=>{
 if(!Array.isArray(q.a)||!q.a.length||q.a.length>2000)throw Error("Each question needs 1–2000 answers.");
 return {q:str(q.q,350),a:q.a.map(a=>{if(!Object.hasOwn(tiers,a.k))throw Error("Unknown rarity");return {t:str(a.t,160),k:a.k,al:aliases(a.al),suggest:aliases(a.suggest),quip:a.quip?str(a.quip,500):""};})};})};
}
export function norm(s){return String(s||"").toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]/gu,"");}
export function distance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}return d[a.length][b.length];}
export function judge(q,typed){const t=norm(typed);if(!t)return {type:"miss"};const rank=(a,b)=>tiers[a.k].pts-tiers[b.k].pts||a.t.localeCompare(b.t);const exact=q.a.filter(a=>norm(a.t)===t).sort(rank);if(exact.length)return {type:"hit",answer:exact[0]};
 const variants=a=>[...(a.al||[]),...(a.suggest||[]),...(/^(name someone who is\/was in our year|name a person in our year|name someone who won an award at prom)/i.test(q.q)?[a.t.split(/\s+/)[0]]:[]),...(/^room\s+\d/i.test(a.t)?[a.t.replace(/^room\s+/i,"")]:[])];
 const ali=q.a.filter(a=>variants(a).some(v=>norm(v)===t)).sort(rank);if(ali.length)return {type:"suggest",answer:ali[0]};
 if(t.length<3||/\d/.test(t))return {type:"miss"};
 const candidates=q.a.map(a=>({a,d:Math.min(...[a.t,...variants(a)].map(s=>distance(t,norm(s))))})).filter(x=>x.d<=(t.length>=8?2:1)).sort((x,y)=>x.d-y.d||rank(x.a,y.a));
 if(candidates.length&&(!candidates[1]||candidates[1].d>candidates[0].d))return {type:"suggest",answer:candidates[0].a};
 return {type:"miss"};
}

const nativeTier={p:"plankton",c:"tooclever",s:"schooler",r:"rare",d:"deepcut",k:"krillion"};
// Match the native UI's submit response. Corrections still require confirmation.
export function submitAnswer(game,body){
 const id=body?.promptId, answer=body?.answer;
 if(typeof id!=="string"||!/^p[1-7]$/.test(id)||typeof answer!=="string"||answer.length>500)return {accepted:false};
 const q=game.qs[Number(id.slice(1))-1];if(!q||!answer.trim())return {accepted:false};
 const result=judge(q,answer);
 if(result.type==="suggest")return {accepted:false,correction:result.answer.t};
 if(result.type!=="hit")return {accepted:false};
 const a=result.answer;return {accepted:true,tier:nativeTier[a.k],score:tiers[a.k].pts,answer:a.t,displayAnswer:a.t,quip:a.quip||""};
}
