# MemoLedger

AI-powered personal finance ledger. Vue 3 + TypeScript + Capacitor Android client, Cloudflare Workers + D1 + R2 backend.

## Requirements
- Node.js 22+
- Android Studio + Android SDK (for APK builds)
- Cloudflare account (Workers, D1, R2, Pages)

## Local development

Install dependencies once:
```bash
npm install
```

Create a local Worker secret (run from `workers/api`):
```bash
node -e 'require("node:fs").writeFileSync(".dev.vars", "JWT_SECRET=" + require("node:crypto").randomBytes(48).toString("base64url") + "\n")'
```

Apply the D1 migrations locally, then start the API and web app in two terminals:
```bash
# Terminal 1
cd workers/api
npx wrangler d1 migrations apply memo-ledger-db --local
npm run dev

# Terminal 2 (from repository root)
npm run dev
```

The Vite development server proxies `/api` to `http://127.0.0.1:8787`. Local `.dev.vars` is ignored by Git.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Register and create default categories |
| POST | `/api/auth/login` | Login and issue a 7-day bearer token |
| GET | `/api/auth/me` | Get the current account |
| GET | `/api/entries` | List the current user's active entries |
| POST | `/api/entries` | Create an income or expense entry |
| PATCH | `/api/entries/:id` | Update an owned entry |
| DELETE | `/api/entries/:id` | Soft-delete an owned entry |

All entry endpoints require `Authorization: Bearer <token>`. Passwords are hashed with PBKDF2-SHA-256; ledger ownership is enforced in every query and mutation.

## Cloudflare setup
1. `npx wrangler login`
2. From `workers/api`, run `npx wrangler d1 create memo-ledger-db`.
3. Replace `database_id` in `workers/api/wrangler.toml` with the returned ID.
4. Run `npx wrangler r2 bucket create memo-ledger-receipts`.
5. Set `FRONTEND_ORIGIN` in `wrangler.toml` to the exact deployed web origin.
6. Run `npx wrangler secret put JWT_SECRET` and provide a cryptographically random value of at least 32 characters.
7. Run `npx wrangler d1 migrations apply memo-ledger-db --remote`.
8. From the repository root, run `npm run deploy:api`.

For the web build, set `VITE_API_BASE_URL` to the deployed Worker API origin plus `/api`.

Never commit API secrets. Configure them with `wrangler secret put`.

## Android
Install Android Studio and SDK, then from `apps/web` run:
```bash
npx cap add android
npm run build
npx cap sync android
npx cap open android
```

## Privacy and security
Ledger amounts are stored as integer minor units. Authentication and per-user ledger authorization are implemented. Before opening registration to the public, add rate limiting or Turnstile protection, account recovery, token revocation/refresh, audit events, and production security testing. AI provider keys must be stored as Worker secrets. AI output must be confirmed by the user before creating or changing ledger entries.
