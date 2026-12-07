# J.A.R.V.I.S. Study Assistant

The static website is published with GitHub Pages. AI answers use a Cloudflare Worker so the Anthropic API key is never placed in the public HTML.

## Enable AI chat and voice answers

1. Create an Anthropic API key in the [Anthropic Console](https://console.anthropic.com/settings/keys).
2. Create a Cloudflare API token with **Workers Scripts: Edit** permission, and copy your Cloudflare account ID.
3. In this GitHub repository, open **Settings → Secrets and variables → Actions** and add these repository secrets:
   - `ANTHROPIC_API_KEY`
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. Open **Actions → Deploy AI backend → Run workflow** and run it from `main`.

The workflow deploys `worker/index.js`, stores the Anthropic key as a Worker secret, and writes the public Worker URL to `api-config.json`. GitHub Pages then republishes the site with chat connected. API usage is billed by Anthropic; set a spending limit in the Anthropic Console. The Worker limits message size and answer length and applies best-effort per-isolate request throttling.

Talk uses your browser's speech recognition and speech synthesis. The named voice profiles adjust built-in voice selection, pitch, and speed; they are not actor recordings or voice clones. Microphone permission and installed voices (including Arabic voices) depend on the browser and device. Arabic is used for recognition and AI replies when selected; the interface labels remain in English.
