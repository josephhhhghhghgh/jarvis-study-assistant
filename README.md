# J.A.R.V.I.S. Study Assistant

The static website is published with GitHub Pages. AI answers use Cloudflare Workers AI through a Worker, so no Anthropic API key is needed.

## Enable AI chat and voice answers

1. Create a Cloudflare API token with **Workers Scripts: Edit** permission and **Workers AI: Read** permission; copy your Cloudflare account ID.
2. In this GitHub repository, open **Settings → Secrets and variables → Actions** and add:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. Open **Actions → Deploy AI backend → Run workflow** and run it from `main`.

The workflow deploys `worker/index.js` with a Workers AI binding and writes the public Worker URL to `api-config.json`. GitHub Pages then republishes the site with chat connected. Workers AI currently includes a free allocation of 10,000 Neurons per day; usage above that requires a Workers Paid plan. The Worker limits message size and answer length and applies best-effort per-isolate request throttling.

Talk uses your browser's speech recognition and speech synthesis. The named voice profiles adjust built-in voice selection, pitch, and speed; they are not actor recordings or voice clones. Microphone permission and installed voices (including Arabic voices) depend on the browser and device. Arabic is used for recognition and AI replies when selected; the interface labels remain in English.
