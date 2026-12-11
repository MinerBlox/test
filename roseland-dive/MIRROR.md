# Original-frontend mirror (private custom edition)

The Worker now supports a **static frontend bundle**, rather than the previous imitation. Inspired by the architecture of [Krillion Zen](https://github.com/cmyksoda/Krillion-Zen), independently implemented without copying its AGPL code. Zen's license covers its modpack, not Krillion's proprietary assets; its README advises local/LAN/Tailscale hosting. Obtain permission for any frontend bundle you deploy, and keep the instance invite-gated.

## One-time setup

1. Obtain an authorised, complete original daily-game static frontend export (index.html and all required JavaScript chunks, styles, graphics, fonts and audio). Use a clean export, not a logged-in browser profile or HAR containing session credentials. Do not use an Unlimited page export.
2. Put the original Roseland v2.8 launcher HTML somewhere local. It is used solely as the source for the existing client modifications; the embedded classmates are stripped, and current D1 data is loaded instead.
3. In this project's roseland-dive directory, run:
   
       node scripts/prepare-mirror.mjs "/path/to/authorised/frontend" "/path/to/roseland-play-v2.8.html"
       npm test
       npx wrangler deploy

   Use your existing local wrangler.toml with the correct D1 ID (or restore that ID if downloading the repo again). The preparation command adds the Assets binding without overwriting the rest of the config. Your current Cloudflare secrets and D1 game should stay unchanged. Do not commit mirror-assets, the launcher, game data, or passwords.
4. Open /admin to confirm the game is published. Generate the same invite link as before and open it. The mirror authenticates the invite and serves the original frontend; v2.8 automatically loads after hydration, using the original Begin Descent control.
5. Test a full seven-round dive, correction, end-of-game answer sheets, and reload before sharing. If a JS chunk is missing or the original frontend's API contract changed, the mirror may fail to initialise. There is no replacement graphics fallback.

## Isolation

All game data stays in the existing D1 database. The Worker serves only local static assets and custom API responses, not any original account, entitlement, paid dive or purchase endpoint. No upstream requests are forwarded. The browser CSP restricts cross-origin connections and executable assets; third-party embeds may be blocked. The private admin UI is unchanged. The root returns a setup error if no authorised mirror bundle is installed.

The original engine is not included in this repository. A licensed export and deployment are prerequisites, and live compatibility is not yet verified.

## HAR importer (development only)

The preparation command also accepts a locally held, authorised Daily Dive HAR instead of a directory. It checks all modern script, stylesheet and font references in the page and excludes third-party traffic, request metadata and original API responses. Do not commit the HAR or extracted assets. The captured frontend is not distributed by this project. Browser and live deployment verification are still required.
