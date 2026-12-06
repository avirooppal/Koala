# T3 — [BE] Profile: CV/DOCX/Form -> Structured Facts
- **Type:** BE | **Blockers:** T0
- **Read:** `AGENTS.md`, `src/lib/schemas.ts`
- **Files:** `src/modules/profile/index.ts`, `src/app/api/profile/route.ts`
- **Contract:** `ProfileInputSchema`, `FactPatchSchema` (`GET`/`POST`/`PATCH /api/profile`).
- **Acceptance:** Extracts `education`, `company`, `skill`, `project`, `interest`, `location` with `source` pointers; works with Ollama off.
