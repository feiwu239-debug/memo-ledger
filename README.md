# MemoLedger

AI-powered personal finance ledger. Vue 3 + TypeScript + Capacitor Android client, Cloudflare Workers + D1 + R2 backend.

## Requirements
- Node.js 22+
- Android Studio + Android SDK (for APK builds)
- Cloudflare account (Workers, D1, R2, Pages)

## Development
```bash
npm install
npm run dev
npm run dev:api
```

## Cloudflare setup
1. `npx wrangler login`
2. `npx wrangler d1 create memo-ledger-db`
3. Replace `database_id` in `workers/api/wrangler.toml` with the returned ID.
4. `npx wrangler r2 bucket create memo-ledger-receipts`
5. `npx wrangler d1 migrations apply memo-ledger-db --remote`
6. `npm run deploy:api`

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
Ledger amounts are stored as integer minor units. Authentication, authorization, rate limits, audit events and AI provider secrets must be implemented before production use. AI output must be confirmed by the user before creating or changing ledger entries.
