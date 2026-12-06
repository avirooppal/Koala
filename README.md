# KOALA

100% free, open-source, **in-browser static** cold-emailing tool for job seekers targeting Indian startups. Zero backend, zero login, zero API keys — your CV, facts, and drafts never leave your device.

## Run Locally (Clean Clone)
```bash
pnpm install
pnpm dev          # open http://localhost:3000
```

## Build Static Site (`out/`) & Tests
```bash
pnpm test         # 12/12 Vitest unit tests
pnpm build        # static export to ./out/
```

## Refresh Startup + Founder + ATS Dataset (Offline Builder Pipeline)
```bash
pnpm exec tsx pipeline/run.ts          # Wikipedia + Wikidata + Greenhouse/Lever/Ashby + DNS MX -> public/data/koala-db.json
pnpm exec tsx pipeline/verify-proof.ts # Re-fetches 15 random source URLs -> docs/evidence/source-recheck-15.txt
```

## Deploy Static Bundle (`out/`)
- **GitHub Pages**: Push to GitHub and enable Pages → Source: **GitHub Actions** (`.github/workflows/deploy-pages.yml` is preconfigured).
- **Cloudflare Pages**: Run `npx wrangler pages deploy out --project-name koala` (uses `public/_headers` for strict CSP).

## Safety & Privacy
- **100% In-Browser**: Strict CSP (`connect-src 'self'`), `localStorage` persistence, one-click Export JSON and Clear All Data.
- **Draft-Only**: Never sends emails to real founders. `Open in my mail app` (`mailto:`) and `.eml` download are addressed only to your own email; founder email is displayed as plain text only.

## Documentation & Evidence
- [Methodology Document (9 Proofr headings)](docs/methodology/methodology.md)
- [Data Sources & Terms Compliance](docs/methodology/sources.md)
- [Reference Learnings (`freehire` & `career-ops`)](docs/methodology/reference-learnings.md)
- [Email-Finding Method & Cost Report](docs/methodology/email-finding.md)
- [Agent State Ledger](state.md)
