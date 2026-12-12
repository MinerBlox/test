# Public entry and custom dive archive

The original frontend and existing local mirror-assets remain unchanged. The homepage now serves the current dive without a login when it contains no pupil-name question; the original invite fragment still works. Dives containing pupil-name questions (year-group and prom questions) remain invite-only, and the archive displays them as locked until the existing invite is used. The admin password and player code remain configured. Keep the creator's permission within scope before opening any edition to public access. Noindex is not access control.

## Upgrade your existing deployed project

Replace the changed source files with this branch's versions (src/worker.js, src/mirror.js, src/archive.js, src/archive-ui.js) and schema.sql. Do not replace wrangler.toml, mirror-assets, runtime.js, .dev.vars, the HAR or the original frontend. From the existing working folder:

    npx wrangler d1 execute roseland-dive --remote --file=schema.sql
    npx wrangler deploy

The Pages service binding automatically uses the new Worker. No Pages redeploy needed. The migration is additive, does not delete game data, and can be rerun.

Open /admin, publish today's JSON again to establish the current edition's date, then use Past dives → original date → import yesterday's JSON → Save past dive to recover the first edition if it was overwritten before this upgrade. Use 2026-12-11 for the first edition. Existing legacy current game data has no publication timestamp, so it is provisionally shown as today until the first publish. Same-day edits replace that day's archived snapshot; a new UK date creates a separate edition. Dates can be explicitly assigned to past JSON imports. New dives with pupil names are automatically invite-only. /admin remains protected.

Players can open the native Archive menu or the Past Dives shortcut on the start/finish screens. The query parameter selects a saved edition per tab. Actual gameplay remains the v2.8 runtime; there is no substitute player frontend.
