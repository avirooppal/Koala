# T2 — [BE] Emailfinder: Pattern Gen + MX Verify + Cost Report
- **Type:** BE | **Blockers:** T0, T1
- **Read:** `AGENTS.md`, `src/lib/schemas.ts`
- **Files:** `src/modules/emailfinder/index.ts`, `workers/verify-emails.ts`
- **Contract:** `findFounderEmail({ name, domain, publicEmail?, skipDns? })` returns `EmailCandidateResult[]` with `status` (`verified` | `likely` | `guessed` | `unknown`), `confidence`, `method`, `mxValid`.
- **Acceptance:** Unit tests pass for pattern generation and status assignment; `pnpm worker:verify-emails` runs live DNS MX checks.
