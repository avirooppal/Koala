import fs from "node:fs";
import path from "node:path";
import { PoliteHttpClient } from "./http";
import { ATS_REGISTRY, AtsProvider, NormalizedRole } from "./ats-adapters";

interface HrRow {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  companyName: string;
  title: string;
  headline: string;
  emailStatus: string;
  city: string;
  websiteFull: string;
  websiteShort: string;
  foundedYear: string;
}

interface CompanyBucket {
  domain: string;
  companyName: string;
  website: string;
  city: string;
  foundedYear: string;
  contacts: HrRow[];
}

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1ItFNdah1jXuDc4iZf9a37L736ZJflSB7US9RiDjpp8k/edit?gid=47994240";
const CSV_PATH = path.join(process.cwd(), "pipeline/hr-sheet.csv");
const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");
const LOG_PATH = path.join(process.cwd(), "docs/evidence/hr-sheet-ats-crawl.txt");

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

function parseCsvFile(filePath: string): HrRow[] {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  const idx = (name: string) => headers.indexOf(name);

  const iFirst = idx("First Name");
  const iLast = idx("Last Name");
  const iFull = idx("Full Name");
  const iEmail = idx("Email");
  const iComp = idx("Company Name");
  const iTitle = idx("Title");
  const iHead = idx("Headline");
  const iStatus = idx("Email Status");
  const iCity = idx("Lead City");
  const iWebFull = idx("Company Website Full");
  const iWebShort = idx("Company Website Short");
  const iYear = idx("Company Founded Year");

  const rows: HrRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const email = (cols[iEmail] || "").toLowerCase().trim();
    const companyName = (cols[iComp] || "").trim();
    if (!email || !email.includes("@") || !companyName) continue;
    rows.push({
      firstName: cols[iFirst] || "",
      lastName: cols[iLast] || "",
      fullName: cols[iFull] || `${cols[iFirst] || ""} ${cols[iLast] || ""}`.trim(),
      email,
      companyName,
      title: cols[iTitle] || "HR / Talent Acquisition",
      headline: cols[iHead] || "",
      emailStatus: cols[iStatus] || "",
      city: cols[iCity] || "India",
      websiteFull: cols[iWebFull] || "",
      websiteShort: cols[iWebShort] || "",
      foundedYear: cols[iYear] || "",
    });
  }
  return rows;
}

function normalizeDomain(row: HrRow): string {
  const raw = row.websiteShort || row.websiteFull || row.email.split("@")[1] || "";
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

function inferSector(companyName: string, headline: string): string {
  const hay = `${companyName} ${headline}`.toLowerCase();
  if (/pay|fin|bank|credit|lend|wealth|insur|crypto|coin|loan|acko|kredx|razorpay|groww|zerodha/.test(hay)) return "Fintech";
  if (/\bai\b|machine learning|analytics|data|llm|sarvam|fractal/.test(hay)) return "AI/ML";
  if (/health|med|pharma|lab|care|clinic|diagnost|1mg|practo/.test(hay)) return "HealthTech";
  if (/edu|learn|school|academy|physics|pw|upgrad|skill/.test(hay)) return "EdTech";
  if (/logist|supply|deliver|freight|loadshare|porter|ship/.test(hay)) return "Logistics";
  if (/ev|electric|energy|solar|climate|ather|ola electric|matter/.test(hay)) return "Climate";
  if (/dev|cloud|api|software|saas|crm|leadsquared|postman|hasura|freshworks|zoho|druva|clevertap|moengage/.test(hay)) return "SaaS";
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

async function probeCompanyAts(
  http: PoliteHttpClient,
  bucket: CompanyBucket
): Promise<{ provider: AtsProvider; boardId: string; roles: NormalizedRole[] } | null> {
  const slugs = slugCandidates(bucket.companyName, bucket.domain);
  const providers: AtsProvider[] = ["greenhouse", "lever", "ashby"];

  for (const slug of slugs) {
    for (const provider of providers) {
      const roles = await ATS_REGISTRY[provider].fetchRoles(http, slug);
      if (roles && roles.length > 0) {
        return { provider, boardId: slug, roles };
      }
    }
  }
  return null;
}

async function main() {
  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (m: string) => {
    console.log(m);
    logs.push(m);
  };

  const rows = parseCsvFile(CSV_PATH);
  log(`[koala:hr-sheet] Parsed ${rows.length} valid HR contact rows from Google Sheet.`);

  // Group by company domain
  const byDomain = new Map<string, CompanyBucket>();
  const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "rediffmail.com"]);

  for (const row of rows) {
    const domain = normalizeDomain(row);
    if (!domain || !domain.includes(".") || FREE_MAIL.has(domain)) continue;
    if (!byDomain.has(domain)) {
      byDomain.set(domain, {
        domain,
        companyName: row.companyName,
        website: row.websiteFull || `https://${domain}`,
        city: normalizeCity(row.city),
        foundedYear: row.foundedYear,
        contacts: [],
      });
    }
    const bucket = byDomain.get(domain)!;
    if (!bucket.contacts.some((c) => c.email === row.email)) {
      bucket.contacts.push(row);
    }
  }

  log(`[koala:hr-sheet] Deduplicated into ${byDomain.size} unique company domains.`);

  // Load existing koala-db.json
  const existingDb = fs.existsSync(DB_PATH)
    ? JSON.parse(fs.readFileSync(DB_PATH, "utf-8"))
    : { startups: [] };
  const startupMap = new Map<string, any>();
  for (const s of existingDb.startups || []) {
    startupMap.set(s.domain, s);
  }

  // 1. Attach HR contacts from sheet to any already-existing startup in koala-db.json
  let enrichedExisting = 0;
  for (const [domain, startup] of startupMap.entries()) {
    const hrBucket = byDomain.get(domain);
    if (!hrBucket) continue;
    enrichedExisting++;
    for (const contact of hrBucket.contacts.slice(0, 2)) {
      const fId = `hr-${contact.email.replace(/[^a-z0-9]/g, "-")}`;
      if (!startup.founders.some((f: any) => f.id === fId)) {
        startup.founders.unshift({
          id: fId,
          name: contact.fullName,
          role: contact.title,
          roleType: "hr",
          bio: contact.headline || `${contact.title} at ${startup.name}`,
          provenance: `HR Contact Sheet (${SHEET_URL})`,
          sourceUrl: SHEET_URL,
          retrievedAt: nowIso,
          supportingSnippet: `${contact.fullName} — ${contact.title} (${contact.email})`,
          facts: [
            {
              id: `ff-${fId}-sector`,
              kind: "interest",
              value: startup.sector,
              source: SHEET_URL,
            },
          ],
          email: {
            address: contact.email,
            status: "published",
            confidence: 95,
            method: "hr_contact_sheet",
          },
        });
      }
    }
  }
  log(`[koala:hr-sheet] Enriched ${enrichedExisting} existing startups with direct HR emails from sheet.`);

  // 2. Crawl public ATS boards (Greenhouse, Lever, Ashby) for up to 220 HR-sheet startups (concurrent workers)
  const candidatesToProbe = Array.from(byDomain.values())
    .filter((b) => !startupMap.has(b.domain))
    .sort((a, b) => b.contacts.length - a.contacts.length)
    .slice(0, 220);

  log(`[koala:hr-sheet] Probing public ATS boards (Greenhouse/Lever/Ashby) for ${candidatesToProbe.length} HR-sheet companies...`);

  const http = new PoliteHttpClient(40);
  const CONCURRENCY = 8;
  let idx = 0;
  let atsHits = 0;
  let newRolesAdded = 0;

  async function worker() {
    while (idx < candidatesToProbe.length) {
      const cur = candidatesToProbe[idx++];
      const hit = await probeCompanyAts(http, cur);
      if (!hit) continue;

      atsHits++;
      const openRoles = hit.roles.slice(0, 25).map((r) => ({
        ...r,
        firstSeen: nowIso,
        lastSeen: nowIso,
        status: "open",
      }));
      newRolesAdded += openRoles.length;

      const sector = inferSector(cur.companyName, cur.contacts[0]?.headline || "");
      const founders = cur.contacts.slice(0, 3).map((c) => {
        const fId = `hr-${c.email.replace(/[^a-z0-9]/g, "-")}`;
        return {
          id: fId,
          name: c.fullName,
          role: c.title,
          roleType: "hr",
          bio: c.headline || `${c.title} at ${cur.companyName}`,
          provenance: `HR Contact Sheet (${SHEET_URL})`,
          sourceUrl: SHEET_URL,
          retrievedAt: nowIso,
          supportingSnippet: `${c.fullName} — ${c.title} (${c.email})`,
          facts: [
            {
              id: `ff-${fId}-sector`,
              kind: "interest",
              value: sector,
              source: SHEET_URL,
            },
          ],
          email: {
            address: c.email,
            status: "published",
            confidence: 95,
            method: "hr_contact_sheet",
          },
        };
      });

      startupMap.set(cur.domain, {
        id: `st-${cur.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: cur.companyName,
        domain: cur.domain,
        website: cur.website,
        description: `${cur.companyName} — ${sector} company (${cur.city}) with ${openRoles.length} live open roles and verified HR contact(s).`,
        sector,
        stage: cur.foundedYear && Number(cur.foundedYear) >= 2018 ? "Series A/B" : "Growth",
        fundingPublic: cur.foundedYear ? `Founded ${cur.foundedYear}` : "Active Hiring",
        city: cur.city,
        techStack: [],
        catalogStatus: "active",
        atsBoard: { provider: hit.provider, boardId: hit.boardId },
        openRoles,
        provenance: `HR Contact Sheet (${SHEET_URL}) + ${hit.provider} public ATS`,
        sourceUrl: SHEET_URL,
        retrievedAt: nowIso,
        supportingSnippet: `${cur.companyName} (${cur.domain}) — ${hit.provider}:${hit.boardId} (${openRoles.length} open roles)`,
        founders,
      });

      log(
        `  [ATS + HR MATCH] ${cur.companyName} (${cur.domain}) -> ${hit.provider}:${hit.boardId} (${openRoles.length} roles) | HR: ${cur.contacts[0].fullName} <${cur.contacts[0].email}>`
      );
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const mergedStartups = Array.from(startupMap.values());
  const totalFounders = mergedStartups.reduce((acc, s) => acc + (s.founders?.length || 0), 0);
  const totalBoards = mergedStartups.filter(
    (s) => s.atsBoard && s.atsBoard.provider !== "no_public_board"
  ).length;
  const totalOpen = mergedStartups.reduce((acc, s) => acc + (s.openRoles?.length || 0), 0);
  const publishedEmails = mergedStartups.reduce(
    (acc, s) =>
      acc + (s.founders || []).filter((f: any) => f.email?.status === "published").length,
    0
  );

  fs.writeFileSync(
    DB_PATH,
    JSON.stringify(
      {
        version: "4.0.0",
        generatedAt: nowIso,
        stats: {
          hrSheetRows: rows.length,
          hrSheetDomains: byDomain.size,
          startups: mergedStartups.length,
          contacts: totalFounders,
          publishedHrEmails: publishedEmails,
          boardsResolved: totalBoards,
          openRoles: totalOpen,
          hrSheetAtsHits: atsHits,
        },
        startups: mergedStartups,
      },
      null,
      2
    )
  );

  log(`\n[koala:hr-sheet] Summary:`);
  log(`  HR Sheet rows: ${rows.length} across ${byDomain.size} domains`);
  log(`  Existing startups enriched with HR emails: ${enrichedExisting}`);
  log(`  New HR-sheet companies with live ATS open roles: ${atsHits} (+${newRolesAdded} roles)`);
  log(`  Total active startups in koala-db.json: ${mergedStartups.length}`);
  log(`  Total published HR emails: ${publishedEmails}`);
  log(`  Total resolved ATS boards: ${totalBoards} | Total open roles: ${totalOpen}`);

  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.writeFileSync(LOG_PATH, logs.join("\n") + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
