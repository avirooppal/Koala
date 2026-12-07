# KOALA — Methodology Document

**Live App:** https://avirooppal.github.io/Koala/  
**GitHub Repo:** https://github.com/avirooppal/Koala  

---

## 1. Approach

### The Problem as I Understood It
Cold-emailing founders at Indian startups is one of the highest-leverage ways for a student or early-career engineer to bypass ATS black holes, yet most job seekers fail at three bottlenecks:
1. **Discovery**: Knowing *which* Indian startups are actually hiring for their specific stack and city right now.
2. **Contact Credibility**: Finding a real founder or hiring contact email without paying ₹4,000–₹8,000/month for Apollo/Hunter—and without guessing blindly.
3. **Personalisation Without Hallucination**: Writing a short, specific, truthful cold email grounded in real shared context rather than generic AI fluff.

### What I Built
**Koala** is a 100% free, 100% open-source, **in-browser static** cold-emailing tool for Indian startups. Inspired by Mapped (`mpped.com`), it guides the user through a focused 6-step workflow:
1. **Background**: Upload a CV (`.pdf`, `.docx`, `.txt`) via a neo-brutalist dropzone or fill quick-pick role/city/experience controls. Everything parses locally in the browser.
2. **Confirm Facts**: Review and edit extracted facts (`education`, `company`, `skill`, `project`, `interest`, `location`), each tied to an exact `source` pointer (`CV line N` or `form:<field>`).
3. **Matches** (2 dedicated tabs):
   - **Jobs & Founders**: Ranked **India & Remote** live open roles from public ATS boards, paired with the company's **Founder name + Founder email** resolved via our OpenLeads-inspired pattern flywheel.
   - **HR Contacts**: Matches the user's CV against **330 Indian companies** and displays each matching company's HR contact list.
4. **Contact & Role**: Inspect matching open roles, direct **Apply ↗** links, email confidence, and 1-click LinkedIn Search fallback.
5. **Email**: Split-view fact-grounded email editor with word count, **Subject A/B swap**, **Day-4 Bump** generator, **360px Mobile Preview**, anti-hallucination claim validator, **Open in Gmail**, **Test to Myself**, **Download `.eml`**, and **Copy**.
6. **Track**: Simple response tracker (`Not yet`, `Yes, replied`, `No reply`, `Meeting booked`), conversion funnel analytics, and JSON/CSV export—persisted locally in **IndexedDB**.

### From Minimal Brief to Product (Key Pivots)
- **Pivot 1 (Server → 100% Static In-Browser)**: Early builds used Next.js API routes + SQLite + local Ollama. Moving heavy scraping, ATS polling, and DNS/email verification into an offline `pipeline/` while keeping CV parsing, matching, drafting, and IndexedDB storage 100% client-side eliminated hosting costs (₹0 on GitHub Pages), removed privacy liability (user CVs never leave the browser), and guaranteed instant load times.
- **Pivot 2 (Demo Data → Live Sourced Data)**: Replaced all initial seed fixtures with live fetches from Wikipedia/Wikidata, YC OSS directory, a user-provided Indian HR sheet, and live public ATS JSON endpoints.
- **Pivot 3 (Company-Level → Role-First Matching)**: Fixed false positives (e.g., `"Audio Engineer"` matching `"AI Engineer"` on the stop-word `"engineer"`) by introducing role families, seniority guardrails, IDF skill weighting, and India/Remote location filtering.

---

## 2. Data Sourcing

### Selection Criteria ("Startups Worth Working At")
Every company in Koala's database meets four criteria (`docs/methodology/selection.md`):
1. **India-headquartered / India-hiring**: Primary HQ or active engineering hub in Bengaluru, Mumbai, Delhi NCR (Gurugram/Noida), Hyderabad, Pune, or Chennai.
2. **Product company**: Software, AI/ML, Fintech, DevTools, SaaS, Consumer, HealthTech, EdTech, or Climate product startups (excluding generic IT staffing agencies).
3. **Verifiable public footprint**: Active official domain, verifiable description, and public ATS board or verified contact provenance.
4. **Live hiring signal**: For the `Jobs & Founders` tab, only startups with **active, live open roles** on public ATS endpoints are surfaced.

### Sources & Terms Compliance (`docs/methodology/sources.md`)
All crawling runs offline in `pipeline/` using `PoliteHttpClient` (`pipeline/http.ts`) with an identifiable User-Agent (`KoalaOSS/1.0`), per-host rate limiting, `robots.txt` enforcement, `ETag` conditional caching, and exponential backoff:

| Source | License / Terms | What We Extract |
|---|---|---|
| **Wikipedia REST & Action API** (`en.wikipedia.org`) | CC BY-SA 4.0 | Company summaries and Infobox founder verification |
| **Wikidata EntityData API** (`wikidata.org`) | CC0 1.0 Public Domain | Human founder (`P112` / `P31=Q5`) and education (`P69`) claims |
| **YC OSS Public Directory** (`yc-oss.github.io/api/companies/all.json`) | Public / MIT | 163 Active Indian YC startups (`pipeline/boards-catalog.json`) |
| **Public ATS JSON APIs** (Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee) | Keyless public read-only JSON | Live open roles (`title`, `team`, `location`, `url`, `postedAt`) deduped on `(source, external_id)` with 48h soft-close |
| **User-Provided Indian HR Sheet** (`gid=47994240`) | User-supplied CSV | 2,047 cleaned HR contacts across 330 unique Indian company domains (Personal Email, Phone, LinkedIn, Socials excluded) |
| **LinkedIn** | Prohibits scraping | **Never scraped or fetched** |

### Measured Dataset Counts (`public/data/koala-db.json`)
- **Jobs & Founders Tab**: **25 active hiring Indian startups** (Razorpay, Sarvam AI, Paytm, Meesho, Druva, InMobi, Clear, Weekday, Bolna AI, Cardboard, Pocket FM, Glance, Scaler, Leap, Pilgrim, Light, Zeno Health, Bloom, Zolo, STAGE, Fi, FPL Technologies/OneScore, AngelList India, SeekOut) with **355 enriched open roles** (including non-obvious slugs like `greenhouse:razorpaysoftwareprivatelimited` and `workable:weekday-1` auto-discovered via our careers-page ATS spider) and OpenLeads-inspired Founder emails.
- **HR Contacts Tab**: **330 unique Indian companies** with **1,284 HR contacts** matched against user CV facts.
- **Verification**: 15 random rows (5 startups, 5 founders, 5 open roles) were re-fetched live and passed `15/15` HTTP 200 (`docs/evidence/source-recheck-15.txt`).

---

## 3. Email-Finding Method

### The Core Problem
Founder emails are rarely published on listing pages, and residential/cloud networks block outbound SMTP port 25—meaning naive SMTP verification fails or forces builders to pay for commercial APIs.

### Koala's 6-Layer ₹0 Discovery & Verification Pipeline
Inspired by `openleads` (`patterns.py` + `groundtruth.py` + `resolve.py`), implemented from scratch in TypeScript (`pipeline/pattern-flywheel.ts`, `pipeline/verify-emails-deep.ts`, `pipeline/build-dual-db.ts`):
1. **Per-Domain Pattern Flywheel (Ground-Truth Learning)**: We run `deriveEmailPattern(email, fullName)` across 1,935 real observed employee emails from our Indian company dataset, learning the exact corporate naming convention (`{first}.{last}`, `{first}`, `{first}.{l}`, `{f}.{last}`, etc.) for **363 Indian company domains**. For example:
   - `clear.in` → `{first}.{last}` (7 observations) → `archit.gupta@clear.in`
   - `zolostays.com` → `{first}.{l}` (3 observations) → `nikhil.s@zolostays.com`
   - `fplabs.tech` → `{first}` (5 observations) → `anurag@fplabs.tech`
2. **Public Footprint Check**: Probes `/.well-known/security.txt` for published corporate contact conventions.
3. **DNS MX + Mail Provider Fingerprinting**: `dns.resolveMx(domain)` confirms active mail routing and identifies Google Workspace, Microsoft 365, or Zoho Mail.
4. **DNS Auth Verification (SPF + DMARC)**: `dns.resolveTxt` verifies active corporate sending infrastructure (`42/44` SPF, `44/44` DMARC on our measured sample).
5. **Gravatar HTTPS MD5 Verification (Port 443)**: Computes `md5(email.toLowerCase())` and sends `HEAD https://www.gravatar.com/avatar/{hash}?d=404`. Works over standard HTTPS even when port 25 is blocked. An HTTP 200 cryptographically proves a real person registered that exact email (`status: "verified"`, 92–94% confidence). On our 83-founder run (`docs/evidence/email-deep-verification.txt`), this verified `nithin@zerodha.com`, `deepinder@zomato.com`, `swapnil@atherenergy.com`, and `abhinav.shashank@innovaccer.com` (automatically discovering and promoting `first.last@domain`!).
6. **Honest SMTP Port-25 Check**: Tests port 25 reachability without sending `DATA`. When blocked by the local ISP, Koala records `port_25_blocked` and labels MX + learned-pattern addresses honestly as `likely` (72–88%)—never faking `verified`.

### Cost per 1,000 Founders
| Component | Koala Cost (per 1,000 founders) | Commercial Equivalent *(verify current pricing)* |
|---|---|---|
| Software & APIs | **₹0** (Node `dns`, `crypto`, `fetch`, `net`) | Hunter / Apollo / RocketReach: ~\$49–\$99/mo (~₹4,000–₹8,000) |
| Compute / Time | ~3 minutes on a laptop or GitHub Actions free tier | Instant API call |
| **Total** | **₹0** | **~₹4,000–₹8,000** |

---

## 4. Matching and Personalisation

### Deterministic 4-Signal Role-First Matcher (`src/core/engine.ts`)
Instead of black-box LLM ranking (which is slow, non-deterministic, and expensive), Koala ranks **individual open roles** in `<5ms` in the browser using a transparent formula:

$$\text{Score} = 0.45 \times \text{Skill IDF} + 0.30 \times \text{Semantic Cosine} + 0.15 \times \text{Role Family Fit} + 0.10 \times \text{Location/Remote Fit}$$

- **Role Taxonomy + Adjacency Matrix**: Maps target roles and job titles into 7 families (`ai-ml`, `backend`, `fullstack`, `frontend`, `data`, `mobile`, `product`) with partial adjacency credit (e.g., `fullstack ↔ backend = 0.75`, `fullstack ↔ mobile = 0.40`). Generic stop-words (`engineer`, `manager`, `lead`, `director`) are stripped so `"Audio Engineer"` never falsely matches `"AI Engineer"`.
- **Seniority Guardrail**: Applies a `-50` penalty to `Staff`, `Principal`, `Director`, `VP`, and `Head of` roles when the user's CV indicates entry/early-career experience.
- **Skill IDF Weighting**: Rare skills (`Kafka`, `RAG`, `Rust`) carry higher weight than generic skills via offline Inverse Document Frequency (`skillWeights` in `koala-db.json`).
- **In-Browser Semantic Cosine**: Zero-dependency character-trigram + word-vector cosine similarity catches implicit wording overlap without external CDN downloads or CSP violations.
- **India-Only Filter**: `isIndiaOrRemoteRole()` filters out US/EU/Japan/LATAM postings from global ATS boards.
- **HR Contacts Tab**: `scoreHrCompanyMatch()` matches CV interests, city, skills, and target role against all 330 Indian companies.

### Keeping Emails True & Personal (Anti-Hallucination Guardrail)
- Every extracted CV fact carries an immutable `fact_id` and `source` (`CV line N`).
- `composeTemplateInBrowser()` constructs a concise cold email (Context: specific open role + URL → Proof: verified CV skills/project → One low-friction Ask), plus **Subject A/B Swap** and **Day-4 Bump** follow-up.
- `validateDraftInBrowser()` checks every sentence in real time:
  1. Flags any sentence making a factual claim (`worked`, `built`, `scaled`, `%`, `million`, `studied`) that does not match a verified `fact_id` (`10/10` adversarial hallucinations flagged in `docs/evidence/adversarial-evals.txt`).
  2. Flags banned generic openers (`"I hope this email finds you well"`, `"My name is"`, `"I am writing to"`).
  3. Tracks word count and highlights every cited fact in green in the right-hand Evidence panel.

---

## 5. Tools and AI Used

- **Runtime App (Zero AI API Cost)**: Runs 100% deterministically in the browser with zero external LLM API calls, zero API keys, and zero model downloads required.
- **Browser Libraries (100% OSS)**: `unpdf` (in-browser PDF text extraction), `mammoth` (in-browser DOCX extraction), `lucide-react` (icons), `zod` (schemas), `vitest` (12 unit & contract tests).
- **Development & Reference Study**:
  - Studied `strelov1/freehire`, `career-ops-hq/career-ops`, and `Samyrrrrrr990/openleads` (read-only clones outside the repo) for architectural inspiration (curated board catalog, ATS adapter registry, 48h soft-close, provenance checks, per-domain pattern flywheel). All Koala code is original TypeScript (`docs/methodology/reference-learnings.md`).
  - Used AI coding assistance (Google Antigravity / Gemini) to scaffold, iterate on the UI, debug CSS/matcher edge cases, and run independent audit passes.

---

## 6. Tech Stack and Architecture

```
[Offline Builder Pipeline (Node + tsx, GitHub Actions Weekly Cron)]
  Wikipedia/Wikidata + YC OSS + HR Sheet + Public ATS APIs (GH/Lever/Ashby/SR/Workable/Recruitee)
        │
        ▼  (PoliteHttpClient: robots.txt, rate-limit, ETag, 48h soft-close, OpenLeads pattern flywheel, MX/Gravatar)
  public/data/koala-db.json  (Single static versioned dataset)
        │
        ▼  (Static CDN / GitHub Pages, CSP: connect-src 'self')
[100% In-Browser Static App (Next.js App Router `output: "export"`, TypeScript, Tailwind CSS v4)]
  ├── CV Parser (unpdf + mammoth + curated dictionaries)
  ├── Core Engine (src/core/engine.ts: 4-signal matcher, composer, anti-hallucination validator)
  ├── Local Persistence (src/core/storage.ts: IndexedDB + JSON/CSV export + Gmail/.eml/mailto)
  └── 6-Step Neo-Brutalist UI (src/components/koala-app.tsx + KoalaCompanion)
```

### Why This Architecture
- **Zero Backend = Zero Privacy Risk & Zero Cost**: A job seeker's CV contains PII. Keeping parsing, matching, drafting, and tracking strictly inside the browser (enforced by `Content-Security-Policy: connect-src 'self'`) means Koala never sees or stores user data.
- **Clean Module Boundaries**: Offline crawling (`pipeline/`) is completely decoupled from pure browser domain logic (`src/core/`), which is decoupled from the UI (`src/components/`).

---

## 7. Costs

| Environment | Current Cost | At 10,000 Monthly Active Users | At 100,000 Monthly Active Users |
|---|---|---|---|
| **Static Hosting** (GitHub Pages / Cloudflare Pages) | **₹0/mo** | **₹0/mo** (Cloudflare Pages unlimited bandwidth) | **₹0/mo** |
| **Database & Storage** (Static JSON + User IndexedDB) | **₹0/mo** | **₹0/mo** | **₹0/mo** |
| **Weekly ATS & Email Pipeline** (GitHub Actions Cron) | **₹0/mo** (~3 min/week) | **₹0/mo** (well within 2,000 free min/mo) | **₹0–₹500/mo** (small VPS if probing 5,000+ boards daily) |
| **LLM / Email APIs** | **₹0/mo** | **₹0/mo** | **₹0/mo** |
| **Total** | **₹0/mo** | **₹0/mo** | **₹0–₹500/mo** |

---

## 8. Limitations and Trade-Offs

1. **Public ATS Coverage in India**: Only ~16–25 of 330+ Indian startups in our HR sheet expose unauthenticated Greenhouse/Lever/Ashby/SmartRecruiters JSON boards; many Indian companies use Keka, Darwinbox, Zoho Recruit, or custom portals without public JSON feeds. That is why we built the second **HR Contacts** tab covering all 330 companies.
2. **Precomputed Verification & Role Freshness**: Browsers cannot run DNS/SMTP or bypass CORS, so ATS crawls and MX/Gravatar checks run offline (automated weekly via `.github/workflows/refresh-db.yml`). The UI displays `"as of {date}"` and a `Last 7/14/30 days` filter to avoid stale postings.
3. **Port 25 Filtering**: Outbound SMTP port 25 is blocked on residential/GitHub Actions IPs, so only Gravatar HTTPS hits reach `verified`; remaining MX + learned-pattern addresses are honestly marked `likely`.
4. **No Scanned-PDF OCR in v1**: `unpdf` extracts text from standard digital PDFs cleanly, but image-only scanned PDFs require OCR (deferred to keep bundle size small; users can paste raw text via the accordion).
5. **No Automated Sending**: Koala intentionally hands off to Gmail Web / `mailto:` / `.eml` so the user stays in control and never spams founders.

---

## 9. Beyond the Product

If I were the founder or product owner taking Koala beyond Mapped (`mpped.com`):
1. **Scale Supply 100x (21 → 2,500+ Indian Startups)**: Build a careers-page link spider that auto-discovers ATS tokens (`boards.greenhouse.io/(\w+)`, `jobs.lever.co/([\w-]+)`, `*.keka.com`, `*.darwinbox.in`) across YC India, Sequoia/Peak XV/Accel/Blume portfolio directories, and Inc42/Entrackr funding feeds, refreshed daily via GitHub Actions.
2. **Warm-Intro & Alumni Graph**: Most cold emails to Indian founders get 5x higher reply rates with a shared college (IIT/BITS/NIT/IIIT) or ex-company link. Enriching founder education/work history from public bios and GitHub orgs would make "shared context" the #1 ranking signal.
3. **Optional On-Device WebGPU Polish + Quantized Embeddings**: Ship a lazy-loaded, opt-in `all-MiniLM-L6-v2` (Int8 quantized, ~115 KB for 300 roles) for true neural semantic matching and an opt-in WebLLM (Qwen-2.5-3B) prose polisher—still 100% local in the browser, still gated by `validateDraftInBrowser()` so it can never hallucinate.
4. **Community-Maintained Open Board Catalog**: Adopt `freehire`'s PR-friendly board catalog (`boards-catalog.json`) where students and founders can submit or verify their startup's careers board in a 1-line PR, creating a self-updating public good for the Indian startup ecosystem.
5. **Outcome-Driven Feedback Loop (Opt-In)**: Let users anonymously share aggregate reply rates by email pattern and company (never personal data) to surface which startups actually respond to cold outreach—turning Koala into the Glassdoor of founder responsiveness.
