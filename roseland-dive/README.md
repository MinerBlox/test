# Roseland Dive — hosted custom edition

Cloudflare Worker + D1 with private invite access and an admin editor. Original-style gameplay is independently implemented with original canvas animations and synthesized effects; it is not pixel-identical to Krillion. No proprietary frontend, graphics, audio, account sessions or paid content is copied or proxied.

## Deploy

From the roseland-dive folder, with Node.js installed:

    npm install
    npm test
    npx wrangler login
    npx wrangler d1 create roseland-dive

Copy the database ID into wrangler.toml. Then:

    npx wrangler d1 execute roseland-dive --remote --file=schema.sql
    npx wrangler secret put ADMIN_PASSWORD
    npx wrangler secret put PLAYER_CODE
    npx wrangler deploy

Choose distinct random secrets (admin 16+ characters, player 12+). Do not commit either. Open the deployed URL followed by /admin. Log in, import the separate v2.8 game JSON, publish, and generate the one-click invite link. The URL fragment is exchanged for an HttpOnly session cookie. Anyone with the link can access the answers, so keep it within the intended group. For stronger protection enable Cloudflare Access or rate limiting; there is no built-in brute-force throttle. Rotate secrets to invalidate sessions.

Questions, aliases, captions and rarity are editable from /admin. New visits and replays fetch current published data. No classmate data is stored in this repository. Import the seed privately.

For a pixel-identical one-link experience, obtain the original developer's permission and a licensed frontend or supported custom-game integration. The existing v2.8 bookmarklet remains the option using the live original site.

Run npm test for matching and validation checks. Remote deployment and browser behavior still need testing.
