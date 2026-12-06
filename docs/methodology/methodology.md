# KOALA — Methodology Document

## 1. Approach
Koala is a 100% free, open-source, in-browser static cold-emailing tool for job seekers targeting Indian startups. It guides users through a 6-step wizard (**Background → Confirm facts → People → Profile → Email → Track**) with zero backend, zero login, and zero data leaving the device.

## 2. Data sourcing
- **Offline `pipeline/`** (inspired by `freehire`'s curated board catalog + adapter registry and `career-ops`'s ATS discovery, written from scratch in TypeScript):
  - Fetches live Wikipedia REST summaries (CC BY-SA 4.0) + Wikidata EntityData (CC0 1.0) for Indian startups and verifies human founders (`P112` / `P31=Q5`) or Wikipedia Infobox founders. Drops any startup without verified founders.
  - Resolves public ATS boards across **Greenhouse**, **Lever**, and **Ashby** (`pipeline/ats-adapters.ts`) using `PoliteHttpClient` (`pipeline/http.ts`: identifiable `User-Agent`, per-host rate limiting, `robots.txt` enforcement, `ETag` caching, exponential backoff, board cooldown).
  - Deduplicates postings on `(source, external_id)`, tracks `first_seen` and `last_seen`, and soft-closes postings unseen for >48 hours.
- **Measured output (`public/data/koala-db.json` v2.0.0)**: **37 active Indian startups**, **76 verified founders**, **5 resolved public ATS boards** (`lever:paytm`, `lever:meesho`, `greenhouse:druva`, `greenhouse:inmobi`, `ashby:sarvam`), **115 open roles**, **21 dropped** (incomplete/unverified).

## 3. Email-finding method
- Offline pattern permutation (`first@domain`, `first.last@domain`, etc.) + syntax check + live Node `dns.resolveMx`.
- Measured on all 76 verified founders: **76 `likely`** (valid MX + top pattern, 68% confidence), **0 `verified`** (outbound port 25 filtered on local ISP; never faked).
- **Cost per 1,000 founders**: ₹0 in software (~25–35s local DNS time).

## 4. Matching and personalisation
- **Deterministic weighted scoring** (`src/core/engine.ts`): shared education (+30), sector/interest (+25), matching open role hiring signal (+18, e.g. `Hiring: Backend Engineer - API Team (matches backend)`), active hiring (+6), city (+12). Every match returns plain-English reason chips.
- **Fact-grounded composer**: Template-first, cites verified `fact_id`s (including `role:<source>:<externalId>` when mentioning an open role), flags unbacked claims and banned generic openers via `validateDraftInBrowser()`.

## 5. Tools and AI used
- **Zero-dependency default**: Runs 100% deterministically in the browser with no model download or API keys.
- **CV parsing**: In-browser `unpdf` (PDF) and `mammoth` (DOCX) + curated non-guessing dictionaries (`parseCvProfileFields`).

## 6. Tech stack and architecture
- **Static app**: Next.js (`output: "export"`), React, TypeScript, Tailwind CSS v4 (`web/design-tokens.css`), `localStorage` persistence, strict CSP (`public/_headers` + `<meta>`).
- **Offline pipeline**: Node + `tsx` (`pipeline/run.ts`) outputting one static file `public/data/koala-db.json`.
- **Self-only outreach**: `mailto:` addressed only to the user's own email, `.eml` download, and Copy. Founder email is shown as plain text only.

## 7. Costs
- **Software, APIs & Hosting**: ₹0 (static files deployable to GitHub Pages or Cloudflare Pages for free).

## 8. Limitations and trade-offs
- **Indian coverage of public ATS boards**: Many Indian startups use private/custom career portals or regional ATSs (Keka, Darwinbox, Zoho Recruit) rather than public Greenhouse/Lever/Ashby JSON endpoints (5/37 resolved public boards).
- **Precomputed verification & postings**: Browsers cannot perform DNS/SMTP or bypass CORS, so MX checks and ATS crawls run offline; the UI displays `"Data as of {date}"`.
- **No OCR / no real send**: Scanned image-only PDFs are not OCR'd in v1; Koala never sends email to real founders.

## 9. Beyond the product
- Add adapters for regional Indian ATSs (Keka, Darwinbox, Freshteam) where public endpoints allow.
- Optional lazy-loaded WebGPU/Transformers.js prose polish on top of the deterministic template.
