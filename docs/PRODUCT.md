# Product scope

## Goal
A personal AI-assisted ledger available on web and Android, with Cloudflare-hosted APIs and cross-device sync.

## MVP
- Expense, income and transfer records; categories and accounts.
- Searchable ledger and monthly income/expense summaries.
- Natural-language draft parsing; user confirmation required before save.
- Receipt image upload to private R2 bucket and AI-assisted extraction.
- User authentication and per-user data isolation.
- Web and Android clients sharing the same API.

## Implementation status
- [x] Email registration/login with signed bearer tokens.
- [x] D1 migrations for users, categories and ledger entries.
- [x] Per-user ledger list/create/update/soft-delete API.
- [x] Web dashboard connected to the API with account and ledger forms.
- [ ] Account recovery, token refresh/revocation and auth rate limiting.
- [ ] Production Cloudflare resources and deployment.
- [ ] AI parsing, receipt extraction, budgets and Android packaging.

## Architecture
Vue 3 + Vite + TypeScript + Element Plus + Pinia; Capacitor Android wrapper; Cloudflare Workers (Hono), D1 and private R2; GitHub Actions deployment.

## Non-functional requirements
- Store monetary values as integer minor units.
- Validate ownership on every data access; never trust user_id from client payloads.
- Keep model API keys in Worker secrets only.
- AI suggestions are drafts; user explicitly confirms all ledger mutations.
- Export and account deletion must be supported.
