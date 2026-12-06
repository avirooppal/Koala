# KOALA — Agent State Ledger

**One-liner:** 100% free, open-source, draft-only cold-emailing tool for job seekers targeting Indian startups.  
**Deadline:** Mon 7 Dec 2026, 6 PM IST.

## 5 Non-Negotiable Rules
1. Free + open-source only. No paid APIs or secrets.
2. Never send email to real founders; test send goes to user's own inbox only.
3. Every fact in a generated email must trace to a `fact_id`.
4. Never scrape against site rules; record provenance/license.
5. Small interfaces, deep modules, no cross-module reach-ins.

## How to Start a Session
1. Read `state.md` (this file).
2. Read your assigned ticket in `tickets/Txx-*.md`.
3. Read listed `spec/` files.
4. Claim ticket (set `in-progress`), work, run `pnpm test && pnpm build`.
5. Update status + handoff notes, commit.

## Ticket Table
| ID | Title | Type | Blockers | Status | Owner | Branch | Updated | Spec |
|---|---|---|---|---|---|---|---|---|
| T0 | Scaffold + contracts + DB + AGENTS.md + state.md | Infra | None | done | agent | main | 2026-12-06 | [T0](tickets/T0-scaffold.md) |
| T1 | Catalog: Indian startups + founders + provenance | BE | T0 | done | agent | main | 2026-12-06 | [T1](tickets/T1-catalog.md) |
| T2 | Emailfinder: pattern gen + MX verify + cost report | BE | T0, T1 | done | agent | main | 2026-12-06 | [T2](tickets/T2-emailfinder.md) |
| T3 | Profile: CV/DOCX/form -> facts with sources | BE | T0 | done | agent | main | 2026-12-06 | [T3](tickets/T3-profile.md) |
| T4 | Matcher: deterministic score + reason chips | BE | T1, T3 | done | agent | main | 2026-12-06 | [T4](tickets/T4-matcher.md) |
| T5 | Composer + Outreach: draft + validator + Mailpit | BE | T2, T3, T4 | done | agent | main | 2026-12-06 | [T5](tickets/T5-composer-outreach.md) |
| T6 | FE: Neo-brutalist shell + Background + People | FE | T0, T3, T4 | done | agent | main | 2026-12-06 | [T6](tickets/T6-fe-background-people.md) |
| T7 | FE: Email review/send + Tracker + Settings | FE | T5, T6 | done | agent | main | 2026-12-06 | [T7](tickets/T7-fe-emails-track.md) |
| T8 | Docs: README + 9-heading Methodology Doc | Docs | T1..T7 | done | agent | main | 2026-12-06 | [T8](tickets/T8-docs.md) |
| T9 | QA: Independent test pass | QA | T0..T8 | done | qa-subagent | main | 2026-12-06 | [T9](tickets/T9-qa.md) |

## Decisions Log (Append-Only)
- 2026-12-06: Use SQLite + Drizzle ORM (`better-sqlite3`), Next.js App Router, Zod contracts in `src/lib/schemas.ts`, and `web/design-tokens.css` for neo-brutalist UI.
- 2026-12-07: Pivoted to 100% in-browser static export (`output: "export"`), offline `pipeline/` (Wikipedia CC BY-SA 4.0 + Wikidata CC0 + Greenhouse/Lever/Ashby ATS adapters -> `public/data/koala-db.json`: 37 Indian startups, 76 founders, 5 ATS boards, 115 open roles), browser PDF/DOCX auto-fill, open-role matching & citation, and strict CSP.

## Open Questions / Known Issues
- `unpdf` + `mammoth` handle text PDFs and DOCX; scanned-image PDFs (OCR) are out of scope for v1.
- Mailpit must be running (`docker compose up -d`) for live SMTP test-send.

## Handoff Notes
- **T0–T8**: Implemented, `pnpm test` (5/5) and `pnpm build` passing.
- **T9**: QA pass complete (`pnpm test` 10/10 passed, `pnpm seed` passed, `pnpm build` passed).
