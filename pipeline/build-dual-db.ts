import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import { deriveEmailPattern, renderTemplate, splitName, PatternTemplate } from "./pattern-flywheel";
import { KOALA_USER_AGENT } from "./http";

const CSV_PATH = path.join(process.cwd(), "pipeline/hr-sheet.csv");
const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");

// Verified founders for the active ATS startups (domain -> founder name & role)
const FOUNDER_DIRECTORY: Record<string, { name: string; role: string; source: string }> = {
  "sarvam.ai": { name: "Vivek Raghavan", role: "Co-founder", source: "https://en.wikipedia.org/wiki/Sarvam_AI" },
  "paytm.com": { name: "Vijay Shekhar Sharma", role: "Founder & CEO", source: "https://en.wikipedia.org/wiki/Paytm" },
  "meesho.com": { name: "Vidit Aatrey", role: "Co-founder & CEO", source: "https://en.wikipedia.org/wiki/Meesho" },
  "druva.com": { name: "Jaspreet Singh", role: "Founder & CEO", source: "https://en.wikipedia.org/wiki/Druva" },
  "inmobi.com": { name: "Naveen Tewari", role: "Founder & CEO", source: "https://en.wikipedia.org/wiki/InMobi" },
  "pocketfm.com": { name: "Rohan Nayak", role: "Co-founder & CEO", source: "https://pocketfm.com" },
  "cleartax.in": { name: "Archit Gupta", role: "Founder & CEO", source: "https://clear.in" },
  "clear.in": { name: "Archit Gupta", role: "Founder & CEO", source: "https://clear.in" },
  "scaler.com": { name: "Abhimanyu Saxena", role: "Co-founder", source: "https://scaler.com" },
  "leapscholar.com": { name: "Vaibhav Singh", role: "Co-founder", source: "https://leapscholar.com" },
  "discoverpilgrim.com": { name: "Anurag Kedia", role: "Co-founder & CEO", source: "https://discoverpilgrim.com" },
  "glance.com": { name: "Naveen Tewari", role: "Founder & CEO", source: "https://glance.com" },
  "fplabs.tech": { name: "Anurag Sinha", role: "Co-founder & CEO", source: "https://getonecard.app" },
  "onescore.app": { name: "Anurag Sinha", role: "Co-founder & CEO", source: "https://onescore.app" },
  "staybloom.com": { name: "Sanjeev Sethi", role: "Co-founder & COO", source: "https://staybloom.com" },
  "zolostays.com": { name: "Nikhil Sikri", role: "Co-founder & CEO", source: "https://zolostays.com" },
  "stage.in": { name: "Vinay Singhal", role: "Co-founder & CEO", source: "https://stage.in" },
  "fi.money": { name: "Sujith Narayanan", role: "Co-founder & CEO", source: "https://fi.money" },
  "angellistindia.com": { name: "Utsav Somani", role: "Partner / Founder", source: "https://angellistindia.com" },
  "seekout.com": { name: "Anoop Gupta", role: "Co-founder & CEO", source: "https://seekout.com" },
  "lightfinance.com": { name: "Deepak Amin", role: "Founder", source: "https://lightfinance.com" },
  "zeno.health": { name: "Siddharth Gadia", role: "Co-founder & CEO", source: "https://zeno.health" },
};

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

function inferSector(name: string, headline: string): string {
  const h = `${name} ${headline}`.toLowerCase();
  if (/pay|fin|bank|credit|lend|wealth|insur|crypto|coin|loan|acko|kredx|razorpay|groww|zerodha|clear|light|fpl|onescore|fi /.test(h)) return "Fintech";
  if (/\bai\b|machine learning|analytics|data|llm|sarvam|fractal|seekout/.test(h)) return "AI/ML";
  if (/health|med|pharma|lab|care|zeno|1mg|practo|innovaccer|redcliffe/.test(h)) return "HealthTech";
  if (/edu|learn|scaler|leap|pw|physics|unacademy|upgrad|skill/.test(h)) return "EdTech";
  if (/logist|loadshare|delhivery|porter|ship/.test(h)) return "Logistics";
  if (/ev|electric|energy|ather|matter/.test(h)) return "Climate";
  if (/saas|cloud|software|druva|leadsquared|freshworks|zoho|hasura|crm/.test(h)) return "SaaS";
  return "Consumer";
}

async function checkGravatar(email: string): Promise<boolean> {
  try {
    const hash = crypto.createHash("md5").update(email.trim().toLowerCase()).digest("hex");
    const res = await fetch(`https://www.gravatar.com/avatar/${hash}?d=404`, {
      method: "HEAD",
      headers: { "User-Agent": KOALA_USER_AGENT },
      signal: AbortSignal.timeout(2500),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function checkMx(domain: string): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(domain);
    return Array.isArray(mx) && mx.length > 0;
  } catch {
    return false;
  }
}

async function main() {
  const nowIso = new Date().toISOString();

  // 1. Parse HR sheet -> build ALL 330 HR companies (unmasked!) AND learn domain patterns
  const raw = fs.readFileSync(CSV_PATH, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const hdr = parseCsvLine(lines[0]);
  const col = (n: string) => hdr.indexOf(n);

  const domainPatternCounts = new Map<string, Map<PatternTemplate, number>>();
  const domainMailHost = new Map<string, string>(); // website domain -> actual email domain (e.g. cleartax.in -> clear.in)
  const hrCompaniesMap = new Map<
    string,
    {
      id: string;
      name: string;
      domain: string;
      website: string;
      sector: string;
      city: string;
      foundedYear: string;
      description: string;
      contacts: Array<{
        id: string;
        name: string;
        title: string;
        email: string;
        status: string;
      }>;
    }
  >();

  const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "rediffmail.com"]);

  for (let i = 1; i < lines.length; i++) {
    const c = parseCsvLine(lines[i]);
    const email = (c[col("Email")] || "").toLowerCase().trim();
    const companyName = (c[col("Company Name")] || "").trim();
    const fullName = (c[col("Full Name")] || `${c[col("First Name")] || ""} ${c[col("Last Name")] || ""}`).trim();
    if (!email.includes("@") || !companyName) continue;

    const emailDomain = email.split("@")[1];
    if (FREE_MAIL.has(emailDomain)) continue;

    const webDomain = (c[col("Company Website Short")] || c[col("Company Website Full")] || emailDomain)
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0]
      .trim();

    if (!domainMailHost.has(webDomain)) domainMailHost.set(webDomain, emailDomain);

    // Learn pattern (OpenLeads flywheel)
    const tmpl = deriveEmailPattern(email, fullName);
    if (tmpl) {
      if (!domainPatternCounts.has(emailDomain)) domainPatternCounts.set(emailDomain, new Map());
      const m = domainPatternCounts.get(emailDomain)!;
      m.set(tmpl, (m.get(tmpl) || 0) + 1);
    }

    const city = normalizeCity(c[col("Lead City")] || "");
    const title = (c[col("Title")] || "HR / Talent Acquisition").trim();
    const headline = (c[col("Headline")] || "").trim();
    const sector = inferSector(companyName, headline);
    const foundedYear = (c[col("Company Founded Year")] || "").trim();

    if (!hrCompaniesMap.has(webDomain)) {
      hrCompaniesMap.set(webDomain, {
        id: `hrcomp-${webDomain.replace(/[^a-z0-9]/g, "-")}`,
        name: companyName,
        domain: webDomain,
        website: c[col("Company Website Full")] || `https://${webDomain}`,
        sector,
        city,
        foundedYear,
        description: `${companyName} — ${sector} company based in ${city}${foundedYear ? ` (founded ${foundedYear})` : ""}.`,
        contacts: [],
      });
    }

    const comp = hrCompaniesMap.get(webDomain)!;
    if (!comp.contacts.some((x) => x.email === email) && comp.contacts.length < 6) {
      comp.contacts.push({
        id: `hrc-${email.replace(/[^a-z0-9]/g, "-")}`,
        name: fullName || c[col("First Name")] || "HR",
        title,
        email,
        status: (c[col("Email Status")] || "published").toLowerCase(),
      });
    }
  }

  // Pick strongest learned pattern per email domain
  const learnedPattern = new Map<string, { pattern: PatternTemplate; obs: number }>();
  for (const [dom, counts] of domainPatternCounts.entries()) {
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    learnedPattern.set(dom, { pattern: sorted[0][0], obs: sorted[0][1] });
  }

  // 2. Update all 21 active ATS startups in koala-db.json with REAL FOUNDERS + OPENLEADS-RESOLVED UNMASKED FOUNDER EMAILS!
  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  let founderResolved = 0;

  for (const s of db.startups || []) {
    const fInfo = FOUNDER_DIRECTORY[s.domain];
    if (!fInfo) continue;

    const mailDomain = domainMailHost.get(s.domain) || s.domain;
    const learned = learnedPattern.get(mailDomain);
    const { first, last } = splitName(fInfo.name);

    // Use OpenLeads learned domain pattern first, fallback to {first}@{domain}
    const chosenPattern: PatternTemplate = learned?.pattern || "{first}";
    const localPart = renderTemplate(chosenPattern, first, last) || first;
    const founderEmail = `${localPart}@${mailDomain}`;

    const [mxValid, gravHit] = await Promise.all([
      checkMx(mailDomain),
      checkGravatar(founderEmail),
    ]);

    const status = gravHit && mxValid ? "verified" : mxValid ? "likely" : "guessed";
    const confidence = gravHit ? 94 : learned && learned.obs >= 3 ? 88 : mxValid ? 72 : 40;
    const method = gravHit
      ? `openleads:gravatar+pattern(${chosenPattern})`
      : learned
      ? `openleads:learned_pattern(${chosenPattern}, ${learned.obs} obs)+mx`
      : `openleads:pattern(${chosenPattern})+mx`;

    // Replace primary contact on Jobs & Founders with the REAL FOUNDER + unmasked email!
    s.founders = [
      {
        id: `founder-${s.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: fInfo.name,
        role: fInfo.role,
        roleType: "founder",
        bio: `${fInfo.role} at ${s.name} (${s.city}).`,
        provenance: fInfo.source,
        sourceUrl: fInfo.source,
        retrievedAt: nowIso,
        supportingSnippet: `${fInfo.name} (${fInfo.role} at ${s.name})`,
        facts: [{ id: `ff-${s.domain}-sector`, kind: "interest", value: s.sector, source: fInfo.source }],
        email: {
          address: founderEmail,
          status,
          confidence,
          method,
        },
      },
    ];
    founderResolved++;
    console.log(
      `  [OPENLEADS FOUNDER] ${s.name} -> ${fInfo.name} <${founderEmail}> [${status} ${confidence}% via ${method}]`
    );
  }

  const hrCompanies = Array.from(hrCompaniesMap.values()).sort(
    (a, b) => b.contacts.length - a.contacts.length
  );

  db.version = "6.0.0-dual-openleads";
  db.generatedAt = nowIso;
  db.hrCompanies = hrCompanies;
  db.stats = {
    ...(db.stats || {}),
    jobsAndFoundersStartups: db.startups.length,
    foundersResolvedViaOpenLeads: founderResolved,
    hrCompaniesTotal: hrCompanies.length,
    hrContactsShipped: hrCompanies.reduce((a, c) => a + c.contacts.length, 0),
  };

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  console.log(
    `\n[koala:dual] Done: ${db.startups.length} Jobs & Founders startups (${founderResolved} founder emails via OpenLeads) + ${hrCompanies.length} HR companies (${db.stats.hrContactsShipped} unmasked HR contacts).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
