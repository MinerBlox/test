# Public entry and custom dive archive

All current and past published dives open directly, without a player login, access cookie or invite code. Old invite URLs still work; the obsolete fragment is removed locally. Only /admin requires a password. The old invite_only database column is retained for migration compatibility but no longer controls access. All published questions and answers are publicly accessible; review data and ensure your frontend hosting permission covers public hosting before deploying. Noindex is not access control.

## Upgrade existing deployment

Copy the updated src folder and schema.sql into your existing local project. Preserve wrangler.toml, mirror-assets, generated runtime.js, the HAR and .dev.vars. Run:

    npx wrangler d1 execute roseland-dive --remote --file=schema.sql
    npx wrangler deploy

The migration is additive and safe to rerun. No Pages redeployment needed. PLAYER_CODE is no longer needed; the existing secret may remain configured. Admin authentication is unchanged.

Publish today's JSON in /admin to establish the current date, then use Past dives to import the first edition dated 2026-12-11 if you intend that data to be publicly accessible. Same-day updates replace that day's snapshot; new dates create separate editions. The Archive menu and Past Dives shortcut select previous editions. Original gameplay and local frontend assets are unchanged.
