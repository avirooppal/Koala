import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { KOALA_USER_AGENT } from "./http";

export type PatternTemplate =
  | "{first}"
  | "{first}.{last}"
  | "{first}{last}"
  | "{f}{last}"
  | "{f}.{last}"
  | "{first}.{l}"
  | "{first}_{last}"
  | "{last}.{first}";

const TEMPLATES: PatternTemplate[] = [
  "{first}.{last}",
  "{first}_{last}",
  "{first}{last}",
  "{last}.{first}",
  "{f}.{last}",
  "{f}{last}",
  "{first}.{l}",
  "{first}",
];

export function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return {
    first: parts[0] || "",
    last: parts.length > 1 ? parts[parts.length - 1] : "",
  };
}

export function renderTemplate(tmpl: PatternTemplate, first: string, last: string): string | null {
  if (!first) return null;
  if (tmpl.includes("{last}") && !last) return null;
  if (tmpl.includes("{l}") && !last) return null;
  return tmpl
    .replace("{first}", first)
    .replace("{last}", last)
    .replace("{f}", first[0] || "")
    .replace("{l}", last[0] || "");
}

/**
 * Pure pattern derivation inspired by openleads/emails/patterns.py:
 * Given an observed real email and person's name, infer the company's email template.
 */
export function deriveEmailPattern(email: string, fullName: string): PatternTemplate | null {
  const local = (email.split("@")[0] || "").toLowerCase().trim();
  if (!local) return null;
  const { first, last } = splitName(fullName);
  if (!first) return null;

  const matches: Array<{ tmpl: PatternTemplate; len: number }> = [];
  for (const tmpl of TEMPLATES) {
    const rendered = renderTemplate(tmpl, first, last);
    if (rendered && rendered === local) {
      matches.push({ tmpl, len: rendered.length });
    }
  }
  if (matches.length === 0) return null;
  // Prefer most informative (longest rendered) template
  matches.sort((a, b) => b.len - a.len);
  return matches[0].tmpl;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local[0]}***@${domain}`;
}

async function checkGravatar(email: string): Promise<boolean> {
  try {
    const hash = crypto.createHash("md5").update(email.trim().toLowerCase()).digest("hex");
    const res = await fetch(`https://www.gravatar.com/avatar/${hash}?d=404`, {
      method: "HEAD",
      headers: { "User-Agent": KOALA_USER_AGENT },
      signal: AbortSignal.timeout(3000),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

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

async function main() {
  const csvPath = [
    path.join(process.cwd(), "private/hr-sheet.csv"),
    path.join(process.cwd(), "pipeline/hr-sheet.csv"),
  ].find((p) => fs.existsSync(p));

  if (!csvPath) {
    throw new Error("HR sheet CSV not found for pattern learning.");
  }

  // 1. Learn per-domain email patterns from all observed real emails in the sheet
  const raw = fs.readFileSync(csvPath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const hdr = parseCsvLine(lines[0]);
  const iEmail = hdr.indexOf("Email");
  const iFull = hdr.indexOf("Full Name");
  const iFirst = hdr.indexOf("First Name");
  const iLast = hdr.indexOf("Last Name");

  // domain -> template -> count
  const domainCounts = new Map<string, Map<PatternTemplate, number>>();
  let observedTotal = 0;
  let derivedTotal = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const email = (cols[iEmail] || "").toLowerCase().trim();
    const fullName = (cols[iFull] || `${cols[iFirst] || ""} ${cols[iLast] || ""}`).trim();
    if (!email.includes("@") || !fullName) continue;
    observedTotal++;
    const domain = email.split("@")[1];
    const tmpl = deriveEmailPattern(email, fullName);
    if (!tmpl) continue;
    derivedTotal++;
    if (!domainCounts.has(domain)) domainCounts.set(domain, new Map());
    const m = domainCounts.get(domain)!;
    m.set(tmpl, (m.get(tmpl) || 0) + 1);
  }

  const learnedByDomain: Record<string, { pattern: PatternTemplate; observations: number }> = {};
  for (const [domain, counts] of domainCounts.entries()) {
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    learnedByDomain[domain] = { pattern: sorted[0][0], observations: sorted[0][1] };
  }

  // 2. Attach learned domain pattern to every startup in public/data/koala-db.json (masked, zero PII)
  const dbPath = path.join(process.cwd(), "public/data/koala-db.json");
  const db = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
  let upgradedStartups = 0;

  for (const s of db.startups || []) {
    const learned = learnedByDomain[s.domain];
    if (!learned) continue;
    upgradedStartups++;
    for (const f of s.founders || []) {
      if (f.email?.trace) {
        f.email.trace.observedPattern = `Learned domain pattern: ${learned.pattern} (${learned.observations} observed contacts)`;
        f.email.confidence = Math.max(f.email.confidence || 0, learned.observations >= 3 ? 88 : 80);
        f.email.method = "openleads_pattern_flywheel+mx";
      }
    }
  }

  db.stats = {
    ...(db.stats || {}),
    domainsWithLearnedPattern: Object.keys(learnedByDomain).length,
    patternObservationsUsed: derivedTotal,
    startupsUpgradedByFlywheel: upgradedStartups,
  };
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));

  // 3. Write non-PII pattern report (only domain + template + count, zero personal emails!)
  const topPatterns = Object.entries(learnedByDomain)
    .sort((a, b) => b[1].observations - a[1].observations)
    .slice(0, 30);

  const report = [
    `# Per-Domain Email Pattern Flywheel Report (OpenLeads-Inspired)`,
    `Generated: ${new Date().toISOString()}`,
    `Observed real emails scanned: ${observedTotal}`,
    `Emails matched to a template: ${derivedTotal}`,
    `Unique Indian company domains with learned pattern: ${Object.keys(learnedByDomain).length}`,
    `Active startups in koala-db.json upgraded: ${upgradedStartups}`,
    ``,
    `## Top 30 Learned Domain Patterns (Zero PII — Templates Only)`,
    `| Domain | Learned Pattern | Observations |`,
    `|---|---|---|`,
    ...topPatterns.map(([d, info]) => `| \`${d}\` | \`${info.pattern}\` | ${info.observations} |`),
    ``,
  ].join("\n");

  const outPath = path.join(process.cwd(), "docs/evidence/learned-domain-patterns.txt");
  fs.writeFileSync(outPath, report);
  console.log(
    `[koala:flywheel] Learned patterns for ${Object.keys(learnedByDomain).length} Indian domains from ${derivedTotal} observed emails (upgraded ${upgradedStartups} startups).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
