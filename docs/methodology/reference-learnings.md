# Reference Learnings: `freehire` & `career-ops`

> Read-only study of `strelov1/freehire` and `career-ops-hq/career-ops` (cloned outside Koala in `../reference-repos/`). No code, prompts, dictionaries, or scripts were copied or executed.

## 1. How They Obtain Their Company Database (and What It Means for Koala)
- **`freehire`** (`docs/architecture.md`, `internal/ingest/pipeline/AGENT-REFERENCE.md`): Does **not** discover companies by open-web crawling. It maintains a curated `boards` catalog (`(provider, board, region) -> company`) with lifecycle statuses `pending` (contributed via form, proven on first crawl) → `active` (curator-verified via `cmd/add-board`) → `retired` (soft-retired, never deleted). **No founders.**
- **`career-ops`** (`modes/discover.md`, `docs/KEEPING_PORTALS_LIVE.md`, `company-funded.mjs`): Starts from a user-maintained `portals.yml`. `discover-ats.mjs` resolves company names/slugs to public ATS boards (Greenhouse, Ashby, Lever, Workday, etc.) in preview-first mode (`--write` opt-in). `company-funded.mjs` discovers recently funded companies from public RSS/API feeds (TechCrunch, PRNewswire, Guardian, HN Algolia) without probing arbitrary sites. **No founders.**
- **What this means for Koala**: Since neither repo has founders or an Indian startup directory, Koala builds its own offline `pipeline/` combining: (a) a curated + Wikidata-verified Indian startup catalog (`pending`/`active`/`retired` with `source_url`, `retrieved_at`, `snippet`), (b) founder sourcing strictly from Wikidata/Wikipedia & public company pages, and (c) ATS board resolution + crawling for open roles as a hiring signal.

## 2. How They Crawl & Ingest Postings End-to-End
| Aspect | `freehire` | `career-ops` |
|---|---|---|
| **Input** | `boards` table (`pending` + `active` per provider) | `portals.yml` (`tracked_companies`) |
| **Public ATS Endpoints (JSON)** | Greenhouse: `boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true&pay_transparency=true`<br>Lever: `api.lever.co/v0/postings/{board}?mode=json`<br>Ashby: `api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true` | Same public Greenhouse, Ashby, Lever JSON endpoints + Level 0 local parsers (`jobs-json-v1`) |
| **Normalized Schema** | `kit.Job` (`ExternalID`, `Company`, title, location, URL, description) | `{ title, url, location, postedAt, company }` |
| **Dedup Key** | `UNIQUE (source, external_id)` + `content_hash` fast-path (`RefreshUnchangedJob`) | Canonical company name + URL/history dedup |
| **Politeness & Failure Handling** | One provider per run; per-board isolation; `board_health` cooldown after 3 failures (`6h * 2^(f-3)`, max 24h); unreadable != gone (`maxUnreadablePercent = 5%` withholds sweep) | Preview-first discovery; `audit-portals.mjs` flags `empty`/`error`/`smallBoard`; skips Playwright if Level 0 parser succeeded |
| **Liveness & Closing** | Soft-close (`closed_at`) after 48h unseen (`CloseUnseenJobs`), stream self-close, or liveness probe (2 consecutive expired reads) | `check-liveness.mjs` & `close-stale.mjs` |
| **Draft-Only Discipline** | N/A (job board) | `modes/email.md`: "Never submit. Never send email. Never click send." |

## 3. Mapping to Koala Modules
| Idea | Koala Module | Decision | Why |
|---|---|---|---|
| Curated `catalog` with `pending`/`active`/`retired` + provenance | `pipeline/catalog.ts` | **Adopt** | Avoids noisy open-web crawling; guarantees every Indian startup is real and sourced. |
| Public ATS board resolution (`discover`) | `pipeline/discover.ts` | **Adopt** | Politely resolves Greenhouse, Lever, and Ashby slugs via public JSON APIs + careers page links. |
| Per-ATS adapters behind `Source` interface + registry | `pipeline/ats-adapters.ts` | **Adopt** | Clean, extensible, keyless JSON adapters for Greenhouse, Lever, Ashby. |
| `(source, external_id)` dedup + `first_seen`/`last_seen` + 48h soft-close | `pipeline/run.ts` | **Adopt** | Re-running the offline pipeline updates `last_seen`, soft-closes vanished roles, and never duplicates. |
| Per-host rate limit, identifiable UA, conditional caching (`ETag`), backoff & cooldown | `pipeline/http.ts` | **Adopt** | Polite crawling and resilient failure handling. |
| Full job descriptions + Meilisearch + Postgres | — | **Skip** | Koala is a 100% static browser app; only title, team, location, URL, posted date are needed as a hiring signal. |
| Ghost-job crowd outcome reports | — | **Skip** | Requires multi-user backend; Koala has zero backend. |
| `career-ops` draft-only & provenance rules | `src/core/engine.ts` | **Adopt** | Every claim in an email maps to a `fact_id`; validator flags unbacked claims; never emails real founders. |
