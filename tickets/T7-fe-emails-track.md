# T7 — [FE] Email Review/Send + Tracker + Settings
- **Type:** FE | **Blockers:** T5, T6
- **Read:** `spec/06-ui-design.md`, `web/design-tokens.css`
- **Files:** `src/components/koala-app.tsx` (Steps 3, 4 & Settings), `src/app/api/settings/route.ts`
- **Contract:** Calls `/api/drafts`, `/api/outreach`, `/api/settings`.
- **Acceptance:** Split-view editor shows word count, evidence facts, and unsupported-claim warnings; Tracker toggles Table/Board; Settings toggles LLM.
