import { judge, tiers, norm, validateGame } from "./logic.js";
import { todayUK } from "./archive.js";
const native={p:"plankton",c:"tooclever",s:"schooler",r:"rare",d:"deepcut",k:"krillion"};
export function validBrowser(v){return typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);}
export function validRun(v){return typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);}
// Recalculate all points from the edition's answer list, not supplied totals.
export function normalizeResults(game,results){
 if(!Array.isArray(results)||results.length!==7||game.qs.length!==7)throw Error("Seven completed rounds required");
 return game.qs.map((q,i)=>{
  const r=results[i];if(!r||r.promptId!=="p"+(i+1))throw Error("Invalid round order");
  const raw=typeof r.rawAnswer==="string"?r.rawAnswer.trim().slice(0,160):null;
  const typed=typeof r.answer==="string"?r.answer.trim().slice(0,160):"";
  const hit=typed?judge(q,typed):null;
  const a=hit?.type==="hit"?hit.answer:null;
  return {promptId:"p"+(i+1),promptText:q.q,rawAnswer:raw,answer:a?.t??null,displayAnswer:a?.t??null,tier:a?native[a.k]:null,score:a?tiers[a.k].pts:0,quip:a?.quip||""};
 });
}
const decode=r=>r?{runId:r.run_id,date:r.edition_date,playedAt:r.played_at,kind:r.kind,score:r.score,results:JSON.parse(r.results),visibility:r.visibility,name:r.name,adminTest:!!r.admin_test}:null;
export async function ownFirst(db,browser,date){return decode(await db.prepare("SELECT *, EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id) AS admin_test FROM dive_runs WHERE browser=? AND edition_date=? AND kind='first'").bind(browser,date).first());}
export async function ownRun(db,browser,id){return decode(await db.prepare("SELECT *, EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id) AS admin_test FROM dive_runs WHERE browser=? AND run_id=?").bind(browser,id).first());}
export async function finishRun(db,browser,runId,date,isCurrent,game,results){
 if(!validBrowser(browser)||!validRun(runId))throw Error("Invalid run ID");
 const existing=await ownRun(db,browser,runId);if(existing){if(existing.date!==date)throw Error("Run belongs to another dive");return existing;}
 const rounds=normalizeResults(game,results),score=rounds.reduce((n,r)=>n+r.score,0);
 // One statement classifies and inserts under the unique first-attempt index.
 await db.prepare("INSERT INTO dive_runs(browser,run_id,edition_date,played_at,kind,score,results,visibility) SELECT ?,?,?,?,CASE WHEN ?=0 THEN 'past' WHEN EXISTS(SELECT 1 FROM dive_runs WHERE browser=? AND edition_date=? AND kind='first') THEN 'replay' ELSE 'first' END,?,?,CASE WHEN ?=1 AND NOT EXISTS(SELECT 1 FROM dive_runs WHERE browser=? AND edition_date=? AND kind='first') THEN 'pending' ELSE 'private' END ON CONFLICT(browser,run_id) DO NOTHING").bind(browser,runId,date,new Date().toISOString(),isCurrent?1:0,browser,date,score,JSON.stringify(rounds),isCurrent?1:0,browser,date).run();
 return ownRun(db,browser,runId);
}
// A player can change their own previous choice, but only a first run qualifies.
export async function decide(db,browser,id,name,publish){
 if(!validBrowser(browser)||!validRun(id))throw Error("Invalid run");
 const run=await ownRun(db,browser,id);if(!run||run.kind!=="first")throw Error("This dive cannot be added to the leaderboard");
 if(publish&&run.adminTest)throw Error("Admin test runs are excluded from the leaderboard");
 const label=publish&&typeof name==="string"?name.trim():"";
 if(publish&&(!label||label.length>32||/[\u0000-\u001f\u007f]/.test(label)))throw Error("Enter a display name of 1–32 characters");
 const write=await db.prepare("UPDATE dive_runs SET visibility=?,name=? WHERE browser=? AND run_id=? AND kind='first' AND visibility=? AND (?=0 OR NOT EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id))").bind(publish?"public":"private",publish?label:null,browser,id,run.visibility,publish?1:0).run();
 if(write.meta?.changes!==1)throw Error("This result changed. Refresh and try again.");
 return ownRun(db,browser,id);
}
// Admin may record the player's explicit agreement outside the game.
export async function publishRun(db,browser,id,name,consentConfirmed){
 if(consentConfirmed!==true)throw Error("Confirm that the player has agreed to publish their name, score and answers");
 const run=await ownRun(db,browser,id);
 if(!run||run.kind!=="first")throw Error("Only an original first attempt can be published");
 if(run.visibility==="public")throw Error("This run is already public; use Save name instead");
 return decide(db,browser,id,typeof name==="string"&&name.trim()?name:"Anonymous",true);
}
export function summarize(rows,score,browser){
 const others=rows.filter(r=>r.browser!==browser),dist=Array(15).fill(0);
 for(const r of rows)dist[Math.min(14,Math.floor(r.score/50))]++;
 const mean=rows.length?rows.reduce((n,r)=>n+r.score,0)/rows.length:0;const spread=rows.length?Math.sqrt(rows.reduce((n,r)=>n+(r.score-mean)**2,0)/rows.length):0;
 return {mean,spread,sampleSize:rows.length,players:others.length,betterThan:others.length?Math.round(100*others.filter(r=>r.score<score).length/others.length):null,dist};
}
export async function comparison(db,date,browser,score){
 const data=await db.prepare("SELECT browser,score FROM dive_runs WHERE edition_date=? AND kind='first' AND NOT EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id)").bind(date).all();
 return summarize(data.results||[],score,browser);
}
export async function leaderboard(db,date){
 const data=await db.prepare("SELECT run_id,name,score,results FROM dive_runs WHERE edition_date=? AND kind='first' AND visibility='public' AND NOT EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id) ORDER BY score DESC,played_at ASC,run_id ASC").bind(date).all();
 let rank=0,last=null,i=0;return (data.results||[]).map(r=>{i++;if(r.score!==last)rank=i;last=r.score;
 // Only opted-in records are public; never expose browser identifiers.
 return {rank,name:r.name,score:r.score,results:JSON.parse(r.results).map(x=>({promptText:x.promptText,answer:x.displayAnswer||x.answer||x.rawAnswer||null,tier:x.tier,score:x.score}))};
 });
}
export async function playHistory(db,date,kind,offset=0){
 const where=[kind==="test"?"EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id)":"NOT EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id)"],args=[];if(date){where.push("edition_date=?");args.push(date)}if(["first","replay","past"].includes(kind)){where.push("kind=?");args.push(kind)}
 const filter=where.join(" AND "), count=await db.prepare("SELECT COUNT(*) AS total FROM dive_runs WHERE "+filter).bind(...args).first();
 const rows=await db.prepare("SELECT *, EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id) AS admin_test FROM dive_runs WHERE "+filter+" ORDER BY played_at DESC LIMIT 50 OFFSET ?").bind(...args,offset).all();
 return {total:count?.total||0,runs:(rows.results||[]).map(r=>({...decode(r),browser:r.browser}))};
}

// Administrative corrections preserve what the player originally submitted.
export function correctRound(results,index,patch){
 if(!Array.isArray(results)||results.length!==7||!Number.isInteger(index)||index<0||index>=7)throw Error("Invalid round");
 const old=results[index], k=patch?.rarity;
 if(k!=="miss"&&!Object.hasOwn(tiers,k))throw Error("Invalid rarity");
 const answer=typeof patch.answer==="string"?patch.answer.trim():"";
 if(k!=="miss"&&(!answer||answer.length>160))throw Error("Enter a corrected answer (1–160 characters)");
 const reason=typeof patch.reason==="string"?patch.reason.trim().slice(0,300):"";
 const original=old.adminCorrection?.original||{answer:old.answer,displayAnswer:old.displayAnswer,tier:old.tier,score:old.score,quip:old.quip};
 const next={...old,answer:k==="miss"?null:answer,displayAnswer:k==="miss"?null:answer,tier:k==="miss"?null:native[k],score:k==="miss"?0:tiers[k].pts,quip:old.answer===answer?old.quip||"":"",adminCorrection:{original,reason,at:new Date().toISOString()}};
 const rounds=results.map((r,i)=>i===index?next:r);
 return {rounds,score:rounds.reduce((n,r)=>n+r.score,0)};
}
// Locate the original question by its text, not by its old position after reordering.
export function addCorrectionAnswer(game,round,index,patch){
 const k=patch.rarity;
 if(k==="miss")return {added:false,game};
 const t=patch.answer.trim(),key=norm(t);
 if(!key)throw Error("Enter an answer containing letters or numbers");
 const matches=game.qs.map((q,i)=>({q,i})).filter(({q})=>norm(q.q)===norm(round.promptText));
 const match=matches.length===1?matches[0]:matches.find(x=>x.i===index);
 if(!match)throw Error("The original question has changed. Restore its text in the dive editor before adding a correction.");
 const existing=match.q.a.find(a=>norm(a.t)===key);
 if(existing)return {added:false,game,canonical:existing.t};
 const next=JSON.parse(JSON.stringify(game));
 next.qs[match.i].a.push({t,k,al:[],suggest:[],quip:""});
 return {added:true,game:validateGame(next),canonical:t};
}
export async function editRun(db,browser,id,index,patch){
 if(!validBrowser(browser)||!validRun(id))throw Error("Invalid run");
 const row=await db.prepare("SELECT *, EXISTS (SELECT 1 FROM dive_test_runs t WHERE t.browser=dive_runs.browser AND t.run_id=dive_runs.run_id) AS admin_test FROM dive_runs WHERE browser=? AND run_id=?").bind(browser,id).first();
 if(!row)throw Error("Run not found");
 const before=JSON.parse(row.results);
 let {rounds,score}=correctRound(before,index,patch);
 let added=false;
 if(patch.rarity!=="miss"){
  const fallback=todayUK(),active=await db.prepare("SELECT g.data, s.dive_date FROM game g LEFT JOIN dive_state s ON s.id=1 WHERE g.id=1").first();
  const isCurrent=!!active&&(active.dive_date||fallback)===row.edition_date;
  const edition=isCurrent?active:await db.prepare("SELECT data FROM dives WHERE dive_date=?").bind(row.edition_date).first();
  if(!edition)throw Error("The original dive no longer exists");
  const change=addCorrectionAnswer(JSON.parse(edition.data),before[index],index,patch);
  if(change.canonical&&change.canonical!==rounds[index].answer){
   ({rounds,score}=correctRound(before,index,{...patch,answer:change.canonical}));
  }
  added=change.added;
  if(added){
   const data=JSON.stringify(change.game),after=JSON.stringify(rounds),date=row.edition_date;
   if(data.length>400000)throw Error("Dive is too large");
   // The batch is transactional. Compare the original game/run snapshots to
   // avoid overwriting edits made in another admin tab.
   const currentDate="COALESCE((SELECT dive_date FROM dive_state WHERE id=1),?)";
   const editionGuard=isCurrent?
    "EXISTS(SELECT 1 FROM game WHERE id=1 AND data=?) AND "+currentDate+"=?":
    "EXISTS(SELECT 1 FROM dives WHERE dive_date=? AND data=?) AND "+currentDate+"<>?";
   const guardArgs=isCurrent?[edition.data,fallback,date]:[date,edition.data,fallback,date];
   const runGuard="EXISTS(SELECT 1 FROM dive_runs WHERE browser=? AND run_id=? AND results=?)";
   const steps=[db.prepare("UPDATE dive_runs SET score=?,results=? WHERE browser=? AND run_id=? AND results=? AND "+editionGuard).bind(score,after,browser,id,row.results,...guardArgs)];
   if(isCurrent){
    steps.push(db.prepare("UPDATE game SET data=? WHERE id=1 AND data=? AND "+runGuard).bind(data,edition.data,browser,id,after));
    steps.push(db.prepare("INSERT INTO dives(dive_date,data,invite_only) SELECT ?,?,0 WHERE "+runGuard+" AND EXISTS(SELECT 1 FROM game WHERE id=1 AND data=?) ON CONFLICT(dive_date) DO UPDATE SET data=excluded.data").bind(date,data,browser,id,after,data));
   }else{
    steps.push(db.prepare("UPDATE dives SET data=? WHERE dive_date=? AND data=? AND "+runGuard).bind(data,date,edition.data,browser,id,after));
   }
   const writes=await db.batch(steps);
   if(writes.some(w=>w.meta?.changes!==1))throw Error("The dive or result changed. Refresh and retry.");
   return {...await ownRun(db,browser,id),answerAdded:true};
  }
 }
 const write=await db.prepare("UPDATE dive_runs SET score=?,results=? WHERE browser=? AND run_id=? AND results=?").bind(score,JSON.stringify(rounds),browser,id,row.results).run();
 if(write.meta?.changes!==1)throw Error("This result changed. Refresh and retry.");
 return {...await ownRun(db,browser,id),answerAdded:false};
}

// Name changes are independent of the player's original public-sharing decision.
export async function renameRun(db,browser,id,name){
 if(!validBrowser(browser)||!validRun(id))throw Error("Invalid run");
 if(typeof name!=="string")throw Error("Invalid display name");
 const label=name.trim();
 if(label.length>32||/[\u0000-\u001f\u007f]/.test(label))throw Error("Display name must be at most 32 characters, without control characters");
 const run=await ownRun(db,browser,id);if(!run)throw Error("Run not found");
 if(run.visibility==="public"&&!label)throw Error("Enter a public display name (e.g. Anonymous)");
 const result=await db.prepare("UPDATE dive_runs SET name=? WHERE browser=? AND run_id=?").bind(label||null,browser,id).run();
 if(result.meta?.changes!==1)throw Error("Run not found");
 return ownRun(db,browser,id);
}
export async function deleteRun(db,browser,id){
 if(!validBrowser(browser)||!validRun(id))throw Error("Invalid run");
 const result=await db.prepare("DELETE FROM dive_runs WHERE browser=? AND run_id=?").bind(browser,id).run();
 if(result.meta?.changes!==1)throw Error("Run not found");
 return {ok:true};
}

export async function tagTestRun(db,browser,id,enabled){
 if(!validBrowser(browser)||!validRun(id)||typeof enabled!=="boolean")throw Error("Invalid test tag");
 if(!await ownRun(db,browser,id))throw Error("Run not found");
 if(enabled)await db.prepare("INSERT INTO dive_test_runs(browser,run_id) VALUES(?,?) ON CONFLICT(browser,run_id) DO NOTHING").bind(browser,id).run();
 else await db.prepare("DELETE FROM dive_test_runs WHERE browser=? AND run_id=?").bind(browser,id).run();
 return ownRun(db,browser,id);
}
