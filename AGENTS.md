# AGENTS.md — Koala Router & Rules

## Hard Rules (Non-Negotiable)
1. **Free + open-source only.** No paid APIs. No secrets in the repo (`.env.example` only).
2. **Never send email to real founders.** Test send goes to the user's own address only (Mailpit `localhost:1025` by default).
3. **Every fact in a generated email must trace to a `fact_id`.** Never fabricate.
4. **Never scrape against a site's rules.** Record source and license for each data source in `docs/methodology/`.
5. **Small interfaces, deep modules, no cross-module reach-ins.** UI talks only via typed API (`src/lib/schemas.ts`).

## Module Map
- `src/modules/profile` — CV (PDF/DOCX/text) + form → structured facts with `source` pointers
- `src/modules/catalog` — curated Indian startups & founders + `provenance`
- `src/modules/emailfinder` — pattern generation + MX lookup + honest status (`verified`/`likely`/`guessed`/`unknown`)
- `src/modules/matcher` — deterministic weighted scoring + `reasons[]` chips
- `src/modules/composer` — ≤120-word email + Ollama/template fallback + `validateDraftClaims()`
- `src/modules/outreach` — Mailpit test-send + append-only `outreach_events` ledger

## Commands
- `pnpm dev` — start Next.js app
- `pnpm seed` — seed SQLite DB
- `pnpm worker:verify-emails` — run DNS MX verification
- `pnpm test` — run Vitest suite
- `pnpm build` — production build + TypeScript check

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
