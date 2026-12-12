# Automatic updates
The workflow deploys only the roseland-dive branch. It runs tests, applies additive schema changes, and uses Cloudflare's documented keep_assets upload to reuse the existing static assets. It does not upload mirror-assets, .dev.vars, or player data.
1. Create a Cloudflare API token scoped to your account, with Workers Scripts Edit and D1 Edit permissions. Do not paste the token in chat or commit it.
2. In MinerBlox/test → Settings → Secrets and variables → Actions, create repository secret CUSTOM_DIVE_CF_TOKEN.
3. Re-run the initial workflow if it failed because the secret was missing, or push a new change to roseland-dive. Manual dispatch may require the workflow on the default branch.
4. Check the Actions logs for smoke checks. If preflight fails, no Worker upload was attempted. If smoke checks fail after upload, review the Cloudflare deployment and roll back if needed.
No PC required. Keep the original asset backup locally. Changes to the static asset bundle still require an authorized asset upload. Non-additive migrations require manual review.
