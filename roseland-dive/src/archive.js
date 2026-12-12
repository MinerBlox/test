import { displayTitle } from "./logic.js";
// All dates represent UK publication dates. Existing game row stays the source of the current dive.
export function todayUK(now=new Date()){const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const get=k=>p.find(x=>x.type===k).value;return get("year")+"-"+get("month")+"-"+get("day");}
export function validDate(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;}
// Scheduled data is never served by public routes before its UK publication date.
// Promote all due editions in one atomic D1 batch on the first relevant request.
export async function activateDue(db,date=todayUK()){
 const due=await db.prepare("SELECT dive_date FROM scheduled_dives WHERE dive_date<=? LIMIT 1").bind(date).first();
 if(!due)return;
 await db.batch([
  db.prepare("INSERT INTO dives(dive_date,data,invite_only) SELECT s.dive_date,g.data,0 FROM game g JOIN dive_state s ON s.id=1 WHERE g.id=1 AND EXISTS (SELECT 1 FROM scheduled_dives q WHERE q.dive_date<=? AND q.dive_date>s.dive_date) ON CONFLICT(dive_date) DO NOTHING").bind(date),
  db.prepare("INSERT INTO dives(dive_date,data,invite_only) SELECT dive_date,data,0 FROM scheduled_dives WHERE dive_date<=? ON CONFLICT(dive_date) DO NOTHING").bind(date),
  db.prepare("INSERT INTO game(id,data) SELECT 1,data FROM scheduled_dives WHERE dive_date<=? AND dive_date>COALESCE((SELECT dive_date FROM dive_state WHERE id=1),'') ORDER BY dive_date DESC LIMIT 1 ON CONFLICT(id) DO UPDATE SET data=excluded.data").bind(date),
  db.prepare("INSERT INTO dive_state(id,dive_date) SELECT 1,dive_date FROM scheduled_dives WHERE dive_date<=? AND dive_date>COALESCE((SELECT dive_date FROM dive_state WHERE id=1),'') ORDER BY dive_date DESC LIMIT 1 ON CONFLICT(id) DO UPDATE SET dive_date=excluded.dive_date").bind(date),
  db.prepare("DELETE FROM scheduled_dives WHERE dive_date<=?").bind(date)
 ]);
}
export async function current(db,now=new Date()){const day=todayUK(now);await activateDue(db,day);const row=await db.prepare("SELECT g.data, s.dive_date FROM game g LEFT JOIN dive_state s ON s.id=1 WHERE g.id=1").first();if(!row)return null;const game=JSON.parse(row.data);game.title=displayTitle(game.title);return {game,date:row.dive_date||day};}
export async function findDive(db,date){if(date&&date>todayUK())return null;const c=await current(db);if(!date||c?.date===date)return c;const r=await db.prepare("SELECT dive_date,data,invite_only FROM dives WHERE dive_date=?").bind(date).first();if(!r)return null;const game=JSON.parse(r.data);game.title=displayTitle(game.title);return {game,date:r.dive_date};}
export async function listDives(db,includeScheduled=false){const c=await current(db),r=await db.prepare("SELECT dive_date,data,invite_only FROM dives ORDER BY dive_date DESC").all();const rows=(r.results||[]).filter(x=>x.dive_date!==c?.date&&x.dive_date<=todayUK()).map(x=>{const game=JSON.parse(x.data);return {date:x.dive_date,title:displayTitle(game.title),current:false};});if(c)rows.unshift({date:c.date,title:c.game.title,current:true});if(includeScheduled){const upcoming=await db.prepare("SELECT dive_date,data FROM scheduled_dives WHERE dive_date>? ORDER BY dive_date ASC").bind(todayUK()).all();rows.unshift(...(upcoming.results||[]).map(x=>({date:x.dive_date,title:displayTitle(JSON.parse(x.data).title),current:false,scheduled:true})));}return rows;}
export async function publish(db,game,date=todayUK()){if(!validDate(date))throw Error("Invalid dive date");const old=await current(db),raw=JSON.stringify(game);const statements=[];if(old&&old.date!==date)statements.push(db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO NOTHING").bind(old.date,JSON.stringify(old.game),0));statements.push(db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO UPDATE SET data=excluded.data,invite_only=excluded.invite_only").bind(date,raw,0),db.prepare("INSERT INTO game(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").bind(raw),db.prepare("INSERT INTO dive_state(id,dive_date) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET dive_date=excluded.dive_date").bind(date));await db.batch(statements);}
export async function saveArchive(db,date,game){if(!validDate(date)||date>todayUK())throw Error("Choose a valid date no later than today");const c=await current(db);if(c?.date===date)throw Error("This is the current dive date. Publish changes from the main editor instead.");await db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO UPDATE SET data=excluded.data,invite_only=excluded.invite_only").bind(date,JSON.stringify(game),0).run();}

/** Only authenticated admin routes should call this. */
export async function findAdminDive(db,date){
 if(date<=todayUK())return findDive(db,date);
 const r=await db.prepare("SELECT dive_date,data FROM scheduled_dives WHERE dive_date=?").bind(date).first();
 if(!r)return null;
 const game=JSON.parse(r.data);game.title=displayTitle(game.title);
 return {date:r.dive_date,game,scheduled:true};
}
/** Edit a specific edition without making a historical or future edition current. */
export async function editDive(db,date,game){
 if(!validDate(date))throw Error("Invalid dive date");
 if(date>todayUK()){const result=await db.prepare("UPDATE scheduled_dives SET data=? WHERE dive_date=?").bind(JSON.stringify(game),date).run();if(!result.meta.changes)throw Error("Scheduled dive not found");return;}
 const entry=await findDive(db,date);if(!entry)throw Error("Dive not found");
 const active=await current(db);
 if(active?.date===date)await publish(db,game,date);
 else await saveArchive(db,date,game);
}
/** New editions cannot overwrite a previously published date. */
export async function createDive(db,date,game){
 if(!validDate(date))throw Error("Choose a valid date");
 if(date>todayUK()){const result=await db.prepare("INSERT INTO scheduled_dives(dive_date,data) VALUES(?,?) ON CONFLICT(dive_date) DO NOTHING").bind(date,JSON.stringify(game)).run();if(!result.meta.changes)throw Error("A dive already exists for that date. Select it to edit.");return;}
 if(await findDive(db,date))throw Error("A dive already exists for that date. Select it to edit.");
 if(date===todayUK())await publish(db,game,date);
 else await saveArchive(db,date,game);
}
