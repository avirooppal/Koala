# T1 — [BE] Catalog: Indian Startups + Founders + Provenance
- **Type:** BE | **Blockers:** T0
- **Read:** `AGENTS.md`, `src/db/schema.ts`
- **Files:** `src/modules/catalog/seed-data.ts`, `src/modules/catalog/index.ts`, `workers/ingest.ts`
- **Contract:** `ensureSeeded()` idempotently populates `startups`, `founders`, `founder_facts`, and `email_candidates` with `provenance`.
- **Acceptance:** `pnpm seed` populates DB with curated Indian startups & founders; every row has non-empty `provenance`.
