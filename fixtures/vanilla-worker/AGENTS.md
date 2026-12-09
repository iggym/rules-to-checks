# Guardrails

These rules are non-negotiable for anyone editing this repo.

## Architecture

- **NO** `package.json`, `package-lock.json`, `node_modules`, or TypeScript.
- Entire frontend lives in a single self-contained file: `public/index.html`.
- The worker uses fetch — no `@supabase/supabase-js` SDK.
- Must remain directly editable and deployable without Node build tooling.

## Privacy

- **NEVER** send user config payloads or raw secrets to a third-party API.
- Scanning MUST execute client-side in the browser.

## Runtime

- Keep the worker under `< 10 ms` CPU per invocation.
- Cache responses with `max-age=900`.

## Verification

Run the verification suite after every edit:

```bash
node scripts/verify.mjs
```
