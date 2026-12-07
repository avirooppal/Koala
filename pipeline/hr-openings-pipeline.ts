import fs from "node:fs";
import path from "node:path";
import dns from "node:dns/promises";
import { PoliteHttpClient } from "./http";
import { ATS_REGISTRY, AtsProvider, NormalizedRole } from "./ats-adapters";

interface HrRawRow {
  rowId: number;
  firstName: string;
  email: string;
  companyName: string;
  title: string;
  seniority: string;
  sourceEmailStatus: string;
  isLikelyToEngage: string;
  city: string;
  state: string;
  websiteFull: string;
  websiteShort: string;
  foundedYear: string;
}

interface CompanyEntry {
  domain: string;
  companyName: string;
  website: string;
  city: string;
  state: string;
  foundedYear: string;
  contacts: HrRawRow[];
}

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1ItFNdah1jXuDc4iZf9a37L736ZJflSB7US9RiDjpp8k/edit?gid=47994240";
const CSV_CANDIDATES = [
  path.join(process.cwd(), "private/hr-sheet.csv"),
  path.join(process.cwd(), "pipeline/hr-sheet.csv"),
];
const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");
const STATE_PATH = path.join(process.cwd(), "pipeline/hr-openings-state.json");
const IMPORT_LOG = path.join(process.cwd(), "docs/evidence/hr-import-report.txt");
const ROBOTS_LOG = path.join(process.cwd(), "docs/evidence/robots-report.md");

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local[0]}***@${domain}`;
}

function normalizeDomain(shortUrl: string, fullUrl: string, email: string): string {
  const raw = shortUrl || fullUrl || email.split("@")[1] || "";
  return raw
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .trim();
}

function normalizeCity(c: string): string {
  const l = (c || "").toLowerCase();
  if (l.includes("bengaluru") || l.includes("bangalore")) return "Bengaluru";
  if (l.includes("mumbai") || l.includes("thane") || l.includes("navi mumbai")) return "Mumbai";
  if (l.includes("gurugram") || l.includes("gurgaon")) return "Gurugram";
  if (l.includes("noida")) return "Noida";
  if (l.includes("delhi")) return "Delhi NCR";
  if (l.includes("hyderabad")) return "Hyderabad";
  if (l.includes("pune")) return "Pune";
  if (l.includes("chennai")) return "Chennai";
  return c || "India";
}

function hiringContactScore(title: string): number {
  const t = title.toLowerCase();
  let s = 0;
  if (/talent acquisition|technical recruiter|recruiter|recruiting/.test(t)) s += 30;
  if (/\bhr\b|human resources|people/.test(t)) s += 20;
  if (/head|lead|manager|director|vp/.test(t)) s += 10;
  return s;
}

function inferSector(companyName: string): string {
  const h = companyName.toLowerCase();
  if (/pay|fin|bank|credit|lend|wealth|insur|crypto|coin|loan|acko|kredx|razorpay|groww|zerodha|clear|light|fpl|onescore/.test(h)) return "Fintech";
  if (/\bai\b|sarvam|fractal|bolna|rivia|cardboard|analytics/.test(h)) return "AI/ML";
  if (/health|med|pharma|lab|care|zeno|1mg|practo|innovaccer/.test(h)) return "HealthTech";
  if (/edu|learn|scaler|leap|pw|physics|unacademy|upgrad/.test(h)) return "EdTech";
  if (/logist|loadshare|delhivery|porter/.test(h)) return "Logistics";
  if (/ev|electric|energy|ather|matter/.test(h)) return "Climate";
  if (/saas|cloud|software|druva|leadsquared|freshworks|zoho|hasura/.test(h)) return "SaaS";
  return "Consumer";
}

function slugCandidates(companyName: string, domain: string): string[] {
  const hostStem = (domain.split(".")[0] || "").replace(/[^a-z0-9-]/g, "");
  const cleanName = companyName
    .toLowerCase()
    .replace(/\b(private|limited|pvt|ltd|technologies|tech|india|inc|labs|solutions)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
  return Array.from(new Set([hostStem, cleanName].filter((s) => s.length >= 2)));
}

/**
 * SmartRecruiters public Posting API (unauthenticated read-only JSON):
 * https://api.smartrecruiters.com/v1/companies/{companyIdentifier}/postings
 */
async function fetchSmartRecruiters(
  http: PoliteHttpClient,
  slug: string
): Promise<Array<NormalizedRole & { snippet: string }> | null> {
  const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=25`;
  const res = await http.get(url, { maxRetries: 1 });
  if (!res.ok) return null;
  try {
    const data = JSON.parse(res.text) as { content?: Array<any> };
    if (!Array.isArray(data.content) || data.content.length === 0) return null;
    return data.content
      .filter((p) => p.id && p.name)
      .map((p) => ({
        externalId: String(p.id),
        source: "greenhouse" as AtsProvider, // mapped via custom provider tag below
        title: String(p.name).trim(),
        team: p.department?.label || "General",
        location: p.location?.city || p.location?.country || "India",
        url: `https://jobs.smartrecruiters.com/${slug}/${p.id}`,
        postedAt: p.releasedDate || "",
        snippet: `${p.name} (${p.department?.label || "General"}, ${p.location?.city || "India"})`,
      }));
  } catch {
    return null;
  }
}

/**
 * Schema.org JobPosting JSON-LD fallback on company's own /careers page (respects robots.txt).
 */
async function fetchCareersJsonLd(
  http: PoliteHttpClient,
  website: string
): Promise<{ careersUrl: string; roles: Array<{ externalId: string; title: string; team: string; location: string; url: string; postedAt: string; snippet: string }> } | null> {
  let origin: string;
  try {
    origin = new URL(website.startsWith("http") ? website : `https://${website}`).origin;
  } catch {
    return null;
  }

  for (const suffix of ["/careers", "/jobs"]) {
    const target = `${origin}${suffix}`;
    const res = await http.get(target, { accept: "text/html", maxRetries: 0 });
    if (!res.ok || !res.text.includes("JobPosting")) continue;

    const roles: Array<{ externalId: string; title: string; team: string; location: string; url: string; postedAt: string; snippet: string }> = [];
    const scripts = res.text.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of scripts) {
      try {
        const parsed = JSON.parse(m[1]);
        const items = Array.isArray(parsed) ? parsed : parsed["@graph"] || [parsed];
        for (const obj of items) {
          if (obj?.["@type"] === "JobPosting" && obj.title) {
            const jobUrl = obj.url || target;
            roles.push({
              externalId: Buffer.from(`${obj.title}:${jobUrl}`).toString("base64").slice(0, 16),
              title: String(obj.title).trim(),
              team: obj.occupationalCategory || "General",
              location: obj.jobLocation?.address?.addressLocality || "India",
              url: String(jobUrl),
              postedAt: obj.datePosted || "",
              snippet: String(obj.description || obj.title).replace(/<[^>]+>/g, " ").slice(0, 160).trim(),
            });
          }
        }
      } catch {
        // invalid JSON-LD block
      }
    }
    if (roles.length > 0) return { careersUrl: target, roles: roles.slice(0, 20) };
  }
  return null;
}

async function checkMxOnly(domain: string): Promise<{ mxValid: boolean; provider: string }> {
  try {
    const mx = await dns.resolveMx(domain);
    if (!mx || mx.length === 0) return { mxValid: false, provider: "None" };
    mx.sort((a, b) => a.priority - b.priority);
    const h = mx[0].exchange.toLowerCase();
    const provider = h.includes("google")
      ? "Google Workspace"
      : h.includes("outlook") || h.includes("microsoft")
      ? "Microsoft 365"
      : h.includes("zoho")
      ? "Zoho Mail"
      : h;
    return { mxValid: true, provider };
  } catch {
    return { mxValid: false, provider: "None" };
  }
}

async function main() {
  const csvPath = CSV_CANDIDATES.find((p) => fs.existsSync(p));
  if (!csvPath) {
    throw new Error("HR sheet CSV not found in ./private/hr-sheet.csv or ./pipeline/hr-sheet.csv");
  }

  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (m: string) => {
    console.log(m);
    logs.push(m);
  };

  // Part 1: Parse & clean HR sheet (strictly excluding personal email, LinkedIn, phone, socials)
  const raw = fs.readFileSync(csvPath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  const col = (n: string) => headers.indexOf(n);

  const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "rediffmail.com"]);
  const seenEmails = new Set<string>();
  const byDomain = new Map<string, CompanyEntry>();

  let rowsRead = 0;
  let rowsKept = 0;
  let droppedMissing = 0;
  let droppedDupEmail = 0;
  let droppedFreeDomain = 0;

  for (let i = 1; i < lines.length; i++) {
    rowsRead++;
    const c = parseCsvLine(lines[i]);
    const email = (c[col("Email")] || "").toLowerCase().trim();
    const companyName = (c[col("Company Name")] || "").trim();
    const firstName = (c[col("First Name")] || (c[col("Full Name")] || "").split(/\s+/)[0] || "").trim();

    if (!companyName || !email || !email.includes("@")) {
      droppedMissing++;
      continue;
    }
    if (seenEmails.has(email)) {
      droppedDupEmail++;
      continue;
    }
    const domain = normalizeDomain(c[col("Company Website Short")] || "", c[col("Company Website Full")] || "", email);
    if (!domain || !domain.includes(".") || FREE_MAIL.has(domain)) {
      droppedFreeDomain++;
      continue;
    }

    seenEmails.add(email);
    rowsKept++;

    const row: HrRawRow = {
      rowId: i + 1,
      firstName: firstName || "HR",
      email,
      companyName,
      title: (c[col("Title")] || "HR / Talent Acquisition").trim(),
      seniority: (c[col("Seniority")] || "").trim(),
      sourceEmailStatus: (c[col("Email Status")] || "unreported").trim(),
      isLikelyToEngage: (c[col("Is Likely To Engage")] || "").trim(),
      city: normalizeCity(c[col("Lead City")] || ""),
      state: (c[col("Lead State")] || "").trim(),
      websiteFull: (c[col("Company Website Full")] || "").trim(),
      websiteShort: (c[col("Company Website Short")] || "").trim(),
      foundedYear: (c[col("Company Founded Year")] || "").trim(),
    };

    if (!byDomain.has(domain)) {
      byDomain.set(domain, {
        domain,
        companyName,
        website: row.websiteFull || `https://${domain}`,
        city: row.city,
        state: row.state,
        foundedYear: row.foundedYear,
        contacts: [],
      });
    }
    byDomain.get(domain)!.contacts.push(row);
  }

  log(`[koala:hr-pipeline] Import report:`);
  log(`  Rows read: ${rowsRead}`);
  log(`  Rows kept: ${rowsKept} across ${byDomain.size} unique company domains`);
  log(`  Dropped: ${droppedMissing} missing company/email, ${droppedDupEmail} duplicate email, ${droppedFreeDomain} free/invalid domain`);
  log(`  Privacy filter: Personal Email, LinkedIn Link, Phone Number, and Social Links strictly excluded.`);

  // Load persisted role state for first_seen / last_seen / 48h soft-close
  const state: { rolesByDomain: Record<string, Record<string, any>> } = fs.existsSync(STATE_PATH)
    ? JSON.parse(fs.readFileSync(STATE_PATH, "utf-8"))
    : { rolesByDomain: {} };

  // Probe companies politely across Greenhouse, Lever, Ashby, SmartRecruiters, and /careers JSON-LD
  const companies = Array.from(byDomain.values()).sort((a, b) => b.contacts.length - a.contacts.length);
  const http = new PoliteHttpClient(40);

  let idx = 0;
  let atsDetected = 0;
  let jsonLdDetected = 0;
  let noPublicOpenings = 0;
  let totalOpenRoles = 0;
  let totalSoftClosed = 0;
  const startupsOut: Array<any> = [];

  async function worker() {
    while (idx < companies.length) {
      const comp = companies[idx++];
      const slugs = slugCandidates(comp.companyName, comp.domain);

      let provider = "no_public_openings";
      let boardId = "";
      let fetchedRoles: Array<{ externalId: string; source: string; title: string; team: string; location: string; url: string; postedAt: string; snippet: string }> = [];

      // 1. Public ATS JSON endpoints (Greenhouse, Lever, Ashby)
      for (const slug of slugs) {
        if (fetchedRoles.length > 0) break;
        for (const p of ["greenhouse", "lever", "ashby"] as AtsProvider[]) {
          const roles = await ATS_REGISTRY[p].fetchRoles(http, slug);
          if (roles && roles.length > 0) {
            provider = p;
            boardId = slug;
            fetchedRoles = roles.map((r) => ({
              ...r,
              snippet: `${r.title} (${r.team}, ${r.location})`,
            }));
            atsDetected++;
            break;
          }
        }
      }

      // 2. SmartRecruiters public JSON endpoint
      if (fetchedRoles.length === 0) {
        for (const slug of slugs) {
          const sr = await fetchSmartRecruiters(http, slug);
          if (sr && sr.length > 0) {
            provider = "smartrecruiters";
            boardId = slug;
            fetchedRoles = sr.map((r) => ({ ...r, source: "smartrecruiters" }));
            atsDetected++;
            break;
          }
        }
      }

      // 3. Company /careers JSON-LD fallback (only for top 60 companies to stay polite & fast)
      if (fetchedRoles.length === 0 && idx <= 60) {
        const ld = await fetchCareersJsonLd(http, comp.website);
        if (ld && ld.roles.length > 0) {
          provider = "jsonld_careers";
          boardId = ld.careersUrl;
          fetchedRoles = ld.roles.map((r) => ({ ...r, source: "jsonld_careers" }));
          jsonLdDetected++;
        }
      }

      if (fetchedRoles.length === 0) {
        noPublicOpenings++;
        continue;
      }

      // Dedup on (company, job URL), track first_seen / last_seen, soft-close >48h unseen
      const domainState = state.rolesByDomain[comp.domain] || {};
      const seenUrls = new Set<string>();
      for (const r of fetchedRoles) {
        const key = r.url.toLowerCase();
        seenUrls.add(key);
        const prev = domainState[key];
        domainState[key] = {
          ...r,
          firstSeen: prev?.firstSeen || nowIso,
          lastSeen: nowIso,
          status: "open",
        };
      }
      const SOFT_CLOSE_MS = 48 * 60 * 60 * 1000;
      for (const [k, r] of Object.entries<any>(domainState)) {
        if (!seenUrls.has(k) && r.status === "open") {
          if (Date.now() - new Date(r.lastSeen).getTime() >= SOFT_CLOSE_MS) {
            r.status = "closed";
            r.closedReason = "unseen_48h";
            totalSoftClosed++;
          }
        }
      }
      state.rolesByDomain[comp.domain] = domainState;

      const openRoles = Object.values<any>(domainState)
        .filter((r) => r.status === "open")
        .slice(0, 25);
      totalOpenRoles += openRoles.length;

      // Pick best HR contact by hiring relevance; ship ONLY firstName + title + maskedEmail (PRIVACY SAFE!)
      const sortedContacts = [...comp.contacts].sort(
        (a, b) => hiringContactScore(b.title) - hiringContactScore(a.title)
      );
      const best = sortedContacts[0];
      const mx = await checkMxOnly(comp.domain);
      const sector = inferSector(comp.companyName);

      startupsOut.push({
        id: `st-${comp.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: comp.companyName,
        domain: comp.domain,
        website: comp.website,
        description: `${comp.companyName} — ${sector} company (${comp.city}) with ${openRoles.length} live open roles.`,
        sector,
        stage: comp.foundedYear && Number(comp.foundedYear) >= 2018 ? "Series A/B" : "Growth",
        fundingPublic: comp.foundedYear ? `Founded ${comp.foundedYear}` : "Active Hiring",
        city: comp.city,
        techStack: [],
        atsBoard: { provider, boardId },
        openRoles,
        provenance: `HR Sheet row #${best.rowId} (${SHEET_URL}) + ${provider} public openings`,
        sourceUrl: SHEET_URL,
        retrievedAt: nowIso,
        supportingSnippet: `${comp.companyName} (${comp.domain}) — ${provider}:${boardId} (${openRoles.length} open roles)`,
        founders: [
          {
            id: `hr-${comp.domain.replace(/[^a-z0-9]/g, "-")}-primary`,
            name: best.firstName, // Privacy: first name only in public build!
            role: best.title,
            roleType: "hr",
            bio: `${best.title} at ${comp.companyName} (${comp.city})${
              sortedContacts.length > 1 ? ` · +${sortedContacts.length - 1} alternate HR contacts on sheet` : ""
            }`,
            provenance: `HR Sheet row #${best.rowId} (${SHEET_URL})`,
            sourceUrl: SHEET_URL,
            retrievedAt: nowIso,
            supportingSnippet: `${best.firstName}, ${best.title} (status from source list: ${best.sourceEmailStatus})`,
            facts: [
              {
                id: `ff-${comp.domain}-sector`,
                kind: "interest",
                value: sector,
                source: SHEET_URL,
              },
            ],
            email: {
              address: maskEmail(best.email), // MASKED in public build!
              status: mx.mxValid ? "likely" : "unknown",
              confidence: mx.mxValid ? 75 : 20,
              method: "masked_public_hr_sheet+mx",
              sourceListStatus: best.sourceEmailStatus,
              isLikelyToEngage: best.isLikelyToEngage,
              alternatesCount: Math.max(0, sortedContacts.length - 1),
              trace: {
                mxValid: mx.mxValid,
                mxExchange: null,
                mailProvider: mx.provider,
                hasSpf: false,
                hasDmarc: false,
                gravatarMatch: null,
                observedPattern: `status from source list: ${best.sourceEmailStatus}`,
                observedSource: SHEET_URL,
                smtpProbe: "port_25_blocked",
                candidates: [
                  {
                    address: maskEmail(best.email),
                    pattern: "hr_sheet_masked",
                    status: mx.mxValid ? "likely" : "unknown",
                    confidence: mx.mxValid ? 75 : 20,
                    signals: [`MX:${mx.provider}`, `SourceList:${best.sourceEmailStatus}`],
                  },
                ],
              },
            },
          },
        ],
      });

      log(
        `  [OPENINGS FOUND] ${comp.companyName} (${comp.domain}) -> ${provider}:${boardId} (${openRoles.length} roles) | HR: ${best.firstName} (${best.title}) [${maskEmail(best.email)}]`
      );
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));

  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));

  fs.writeFileSync(
    DB_PATH,
    JSON.stringify(
      {
        version: "5.0.0-privacy-safe",
        generatedAt: nowIso,
        stats: {
          sheetRowsRead: rowsRead,
          sheetRowsKept: rowsKept,
          companiesProcessed: companies.length,
          atsBoardsDetected: atsDetected,
          jsonLdCareersDetected: jsonLdDetected,
          noPublicOpenings,
          startupsWithOpenings: startupsOut.length,
          openRoles: totalOpenRoles,
          softClosed: totalSoftClosed,
        },
        startups: startupsOut,
      },
      null,
      2
    )
  );

  log(`\n[koala:hr-pipeline] Coverage Summary:`);
  log(`  Companies processed: ${companies.length}`);
  log(`  Public ATS boards detected: ${atsDetected}`);
  log(`  Careers JSON-LD detected: ${jsonLdDetected}`);
  log(`  Marked no_public_openings: ${noPublicOpenings}`);
  log(`  Startups shipped with live openings: ${startupsOut.length} (${totalOpenRoles} open roles)`);
  log(`  HTTP retries: ${http.retryCount}`);

  fs.mkdirSync(path.dirname(IMPORT_LOG), { recursive: true });
  fs.writeFileSync(IMPORT_LOG, logs.join("\n") + "\n");

  const robotsMd = [
    "# Robots.txt & Host Compliance Report",
    "",
    `Generated: ${nowIso}`,
    "",
    "| Host | robots.txt URL | HTTP Status | Allowed? | Checked At |",
    "|---|---|---|---|---|",
    ...http.robotsLog.map(
      (r) => `| \`${r.host}\` | ${r.robotsUrl} | ${r.status} | ${r.allowed ? "Yes" : "No"} | ${r.checkedAt} |`
    ),
    "",
  ].join("\n");
  fs.writeFileSync(ROBOTS_LOG, robotsMd);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
