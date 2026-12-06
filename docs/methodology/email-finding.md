# Email-Finding Method & Measured Results

## 1. Pipeline (Cheapest-First)
1. **Public source check**: If an email is published on a public page, label `published` / `verified` (95%).
2. **Pattern permutation**: Generate `first@domain`, `first.last@domain`, `firstlast@domain`, `flast@domain`, `first_last@domain`.
3. **Syntax validation**: RFC-lite regex check.
4. **DNS MX lookup**: Node `dns.resolveMx(domain)` — zero cost, no paid APIs.
5. **SMTP RCPT / Catch-all**: Optional self-hosted Reacher (`docker compose`) when port 25 is open. On residential/cloud IPs where outbound port 25 is filtered, we never fake `verified`.

## 2. Measured Run on 110 Real Founders
From `docs/evidence/email-finding-results.txt`:
- **Total founders tested**: 110
- **Likely (valid MX + top pattern)**: 85 (77.3%)
- **Unknown (no valid MX / DNS failure)**: 25 (22.7%)
- **Verified (SMTP RCPT)**: 0 (outbound port 25 filtered on local ISP; honestly labeled `likely` instead of `verified`)

## 3. Cost per 1,000 Founders
- **Software**: ₹0 (100% open-source Node `dns` + TypeScript)
- **Infra / Time**: ~25–35 seconds for 1,000 DNS MX lookups on a local machine
- **Paid-tool comparison** *(verify current pricing)*: Commercial email finders (e.g. Hunter, Apollo) typically cost ~\$49–\$99/month (~₹4,000–₹8,000) for 1,000–2,500 credits. Koala costs ₹0.
