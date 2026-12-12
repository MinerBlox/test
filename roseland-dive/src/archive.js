import { displayTitle } from "./logic.js";
// All dates represent UK publication dates. Existing game row stays the source of the current dive.
export function todayUK(now=new Date()){const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const get=k=>p.find(x=>x.type===k).value;return get("year")+"-"+get("month")+"-"+get("day");}
export function validDate(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;}
export async function current(db){const row=await db.prepare("SELECT g.data, s.dive_date FROM game g LEFT JOIN dive_state s ON s.id=1 WHERE g.id=1").first();if(!row)return null;const game=JSON.parse(row.data);game.title=displayTitle(game.title);return {game,date:row.dive_date||todayUK()};}
export async function findDive(db,date){const c=await current(db);if(!date||c?.date===date)return c;const r=await db.prepare("SELECT dive_date,data,invite_only FROM dives WHERE dive_date=?").bind(date).first();if(!r)return null;const game=JSON.parse(r.data);game.title=displayTitle(game.title);return {game,date:r.dive_date};}
export async function listDives(db){const c=await current(db),r=await db.prepare("SELECT dive_date,data,invite_only FROM dives ORDER BY dive_date DESC").all();const rows=(r.results||[]).filter(x=>x.dive_date!==c?.date).map(x=>{const game=JSON.parse(x.data);return {date:x.dive_date,title:displayTitle(game.title),current:false};});if(c)rows.unshift({date:c.date,title:c.game.title,current:true});return rows;}
export async function publish(db,game,date=todayUK()){if(!validDate(date))throw Error("Invalid dive date");const old=await current(db),raw=JSON.stringify(game);const statements=[];if(old&&old.date!==date)statements.push(db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO NOTHING").bind(old.date,JSON.stringify(old.game),0));statements.push(db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO UPDATE SET data=excluded.data,invite_only=excluded.invite_only").bind(date,raw,0),db.prepare("INSERT INTO game(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").bind(raw),db.prepare("INSERT INTO dive_state(id,dive_date) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET dive_date=excluded.dive_date").bind(date));await db.batch(statements);}
export async function saveArchive(db,date,game){if(!validDate(date)||date>todayUK())throw Error("Choose a valid date no later than today");const c=await current(db);if(c?.date===date)throw Error("This is the current dive date. Publish changes from the main editor instead.");await db.prepare("INSERT INTO dives(dive_date,data,invite_only) VALUES(?,?,?) ON CONFLICT(dive_date) DO UPDATE SET data=excluded.data,invite_only=excluded.invite_only").bind(date,JSON.stringify(game),0).run();}

/** Edit a specific published edition without making a historical edition current. */
export async function editDive(db,date,game){
 if(!validDate(date))throw Error("Invalid dive date");
 const entry=await findDive(db,date);if(!entry)throw Error("Dive not found");
 const active=await current(db);
 if(active?.date===date)await publish(db,game,date);
 else await saveArchive(db,date,game);
}
/** New editions cannot overwrite a previously published date. */
export async function createDive(db,date,game){
 if(!validDate(date)||date>todayUK())throw Error("Choose a valid date no later than today");
 if(await findDive(db,date))throw Error("A dive already exists for that date. Select it to edit.");
 if(date===todayUK())await publish(db,game,date);
 else await saveArchive(db,date,game);
}
