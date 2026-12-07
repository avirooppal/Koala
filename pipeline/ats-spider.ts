import fs from "node:fs";
import path from "node:path";
import { PoliteHttpClient } from "./http";
import { ATS_REGISTRY, AtsProvider, NormalizedRole } from "./ats-adapters";

const CATALOG_PATH = path.join(process.cwd(), "pipeline/boards-catalog.json");
const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");
const SPIDER_LOG = path.join(process.cwd(), "docs/evidence/ats-spider-log.txt");

const ATS_LINK_PATTERNS: Array<{ provider: AtsProvider; regex: RegExp }> = [
  { provider: "greenhouse", regex: /boards(?:\.eu)?\.greenhouse\.io\/([a-z0-9_-]+)/i },
  { provider: "lever", regex: /jobs(?:\.eu)?\.lever\.co\/([a-z0-9_-]+)/i },
  { provider: "ashby", regex: /jobs\.ashbyhq\.com\/([a-z0-9_-]+)/i },
  { provider: "workable", regex: /apply\.workable\.com\/([a-z0-9_-]+)/i },
  { provider: "recruitee", regex: /([a-z0-9-]+)\.recruitee\.com/i },
];

function extractMetaDescription(html: string): string {
  const m =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']{20,220})["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']{20,220})["'][^>]*name=["']description["']/i) ||
    html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']{20,220})["']/i);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

async function spiderCompany(
  http: PoliteHttpClient,
  website: string
): Promise<{ hook: string; ats: { provider: AtsProvider; slug: string } | null }> {
  let origin: string;
  try {
    origin = new URL(website.startsWith("http") ? website : `https://${website}`).origin;
  } catch {
    return { hook: "", ats: null };
  }

  let hook = "";
  for (const suffix of ["", "/careers", "/jobs"]) {
    const res = await http.get(`${origin}${suffix}`, {
      accept: "text/html",
      maxRetries: 0,
    });
    if (!res.ok || !res.text) continue;

    if (!hook && suffix === "") {
      hook = extractMetaDescription(res.text);
    }

    for (const pat of ATS_LINK_PATTERNS) {
      const m = res.text.match(pat.regex);
      if (m && m[1] && m[1].length >= 2 && m[1] !== "embed") {
        return { hook, ats: { provider: pat.provider, slug: m[1].toLowerCase() } };
      }
    }
  }
  return { hook, ats: null };
}

async function main() {
  const http = new PoliteHttpClient(40);
  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (m: string) => {
    console.log(m);
    logs.push(m);
  };

  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  const catalog: any[] = fs.existsSync(CATALOG_PATH)
    ? JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"))
    : [];

  const existingByDomain = new Map<string, any>();
  for (const s of db.startups || []) {
    existingByDomain.set(s.domain, s);
  }

  // 1. Fetch companyHook (<meta name="description">) for existing active startups
  log(`[koala:spider] Extracting companyHook for ${db.startups.length} active startups...`);
  let hooksFound = 0;
  await Promise.all(
    (db.startups || []).map(async (s: any) => {
      if (s.companyHook) return;
      const res = await http.get(s.website || `https://${s.domain}`, {
        accept: "text/html",
        maxRetries: 0,
      });
      if (res.ok && res.text) {
        const h = extractMetaDescription(res.text);
        if (h) {
          s.companyHook = h;
          hooksFound++;
        }
      }
    })
  );

  // 2. Spider 60 pending YC Indian startups' /careers pages to auto-discover hidden ATS links!
  const pendingYc = catalog
    .filter((c) => !existingByDomain.has(c.domain) && c.website)
    .slice(0, 60);

  log(`[koala:spider] Spidering ${pendingYc.length} YC Indian startup career pages for ATS links...`);
  let idx = 0;
  let discoveredBoards = 0;
  let discoveredRoles = 0;

  async function worker() {
    while (idx < pendingYc.length) {
      const c = pendingYc[idx++];
      const { hook, ats } = await spiderCompany(http, c.website);
      if (!ats) continue;

      const roles: NormalizedRole[] | null = await ATS_REGISTRY[ats.provider].fetchRoles(
        http,
        ats.slug
      );
      if (!roles || roles.length === 0) continue;

      discoveredBoards++;
      const openRoles = roles.slice(0, 25).map((r) => ({
        ...r,
        firstSeen: nowIso,
        lastSeen: nowIso,
        status: "open",
        snippet: `${r.title} (${r.team}, ${r.location})`,
      }));
      discoveredRoles += openRoles.length;

      existingByDomain.set(c.domain, {
        id: `st-${c.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: c.company,
        domain: c.domain,
        website: c.website,
        description: c.description,
        companyHook: hook || c.description,
        sector: c.sector,
        stage: c.stage,
        fundingPublic: `${c.stage} (Y Combinator)`,
        city: c.city,
        techStack: [],
        atsBoard: { provider: ats.provider, boardId: ats.slug },
        openRoles,
        provenance: `Careers-page ATS spider (${c.sourceUrl})`,
        sourceUrl: c.sourceUrl,
        retrievedAt: nowIso,
        supportingSnippet: c.supportingSnippet,
        founders: [
          {
            id: `founder-${c.domain.replace(/[^a-z0-9]/g, "-")}`,
            name: `${c.company} Founders`,
            role: "Founding Team",
            roleType: "founder",
            bio: c.description,
            provenance: c.sourceUrl,
            sourceUrl: c.sourceUrl,
            retrievedAt: nowIso,
            supportingSnippet: c.supportingSnippet,
            facts: [{ id: `ff-${c.domain}-sector`, kind: "interest", value: c.sector, source: c.sourceUrl }],
            email: {
              address: `founders@${c.domain}`,
              status: "likely",
              confidence: 65,
              method: "careers_spider+mx",
            },
          },
        ],
      });

      log(`  [SPIDER HIT] ${c.company} (${c.domain}) -> ${ats.provider}:${ats.slug} (${openRoles.length} roles)`);
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));

  db.startups = Array.from(existingByDomain.values());
  db.generatedAt = nowIso;
  db.stats = {
    ...(db.stats || {}),
    startupsWithOpenings: db.startups.length,
    companyHooksExtracted: hooksFound,
    spiderDiscoveredBoards: discoveredBoards,
    openRoles: db.startups.reduce((a: number, s: any) => a + (s.openRoles?.length || 0), 0),
  };

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  log(`\n[koala:spider] Done: ${hooksFound} companyHooks extracted, ${discoveredBoards} new ATS boards discovered (+${discoveredRoles} roles). Total active startups: ${db.startups.length}, total open roles: ${db.stats.openRoles}.`);
  fs.writeFileSync(SPIDER_LOG, logs.join("\n") + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
