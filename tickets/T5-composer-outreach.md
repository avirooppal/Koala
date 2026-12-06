# T5 — [BE] Composer + Outreach: Draft + Validator + Mailpit
- **Type:** BE | **Blockers:** T2, T3, T4
- **Read:** `AGENTS.md`, `src/lib/schemas.ts`
- **Files:** `src/modules/composer/index.ts`, `src/modules/outreach/index.ts`, `src/app/api/drafts/route.ts`, `src/app/api/outreach/route.ts`
- **Contract:** `DraftGenerateSchema`, `DraftSaveSchema`, `TestSendSchema`, `OutreachUpdateSchema`.
- **Acceptance:** Draft ≤120 words; `validateDraftClaims()` flags unbacked claims; `POST /api/outreach` sends only to user's test inbox.
