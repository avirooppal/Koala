# T4 — [BE] Matcher: Deterministic Score + Reason Chips
- **Type:** BE | **Blockers:** T1, T3
- **Read:** `AGENTS.md`, `src/lib/schemas.ts`
- **Files:** `src/modules/matcher/index.ts`, `src/app/api/people/route.ts`
- **Contract:** `GET /api/people?sector=&stage=&city=&emailStatus=&q=` returns ranked founders with `score` (0..100) and `ReasonChip[]`.
- **Acceptance:** Shared college + sector + skills rank higher than unshared; filters narrow results accurately.
