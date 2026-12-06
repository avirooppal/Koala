import fs from "node:fs";
import path from "node:path";
import { PoliteHttpClient } from "./http";
import { ATS_REGISTRY, AtsProvider, NormalizedRole } from "./ats-adapters";

interface YcCompany {
  id: number;
  name: string;
  slug: string;
  website: string;
  all_locations: string;
  one_liner: string;
  long_description?: string;
  team_size?: number;
  industry: string;
  subindustry?: string;
  batch: string;
  status: string;
  isHiring?: boolean;
  url?: string;
}

interface CatalogBoardEntry {
  domain: string;
  company: string;
  slug: string;
  website: string;
  city: string;
  sector: string;
  stage: string;
  description: string;
  sourceUrl: string;
  retrievedAt: string;
  supportingSnippet: string;
  status: "pending" | "active" | "retired";
  provider: AtsProvider | "no_public_board";
  boardId: string;
  jobCount: number;
}

const YC_API_URL = "https://yc-oss.github.io/api/companies/all.json";
const INDIA_REGEX = /India|Bengaluru|Bangalore|Mumbai|Delhi|Gurugram|Gurgaon|Hyderabad|Pune|Chennai|Noida/i;
const CATALOG_PATH = path.join(process.cwd(), "pipeline/boards-catalog.json");
const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");
const LOG_PATH = path.join(process.cwd(), "docs/evidence/yc-ats-discovery-log.txt");

function extractDomain(website: string): string {
  try {
    const u = new URL(website.startsWith("http") ? website : `https://${website}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function normalizeCity(loc: string): string {
  if (/Bengaluru|Bangalore/i.test(loc)) return "Bengaluru";
  if (/Mumbai/i.test(loc)) return "Mumbai";
  if (/Gurugram|Gurgaon/i.test(loc)) return "Gurugram";
  if (/Noida/i.test(loc)) return "Noida";
  if (/Delhi/i.test(loc)) return "Delhi NCR";
  if (/Hyderabad/i.test(loc)) return "Hyderabad";
  if (/Pune/i.test(loc)) return "Pune";
  if (/Chennai/i.test(loc)) return "Chennai";
  return "India";
}

function normalizeSector(industry: string): string {
  const i = (industry || "").toLowerCase();
  if (i.includes("fintech") || i.includes("finance")) return "Fintech";
  if (i.includes("health")) return "HealthTech";
  if (i.includes("education")) return "EdTech";
  if (i.includes("consumer")) return "Consumer";
  if (i.includes("ai") || i.includes("machine")) return "AI/ML";
  if (i.includes("energy") || i.includes("climate")) return "Climate";
  if (i.includes("developer")) return "DevTools";
  return "SaaS";
}

function slugCandidatesFor(name: string, domain: string, ycSlug: string): string[] {
  const hostStem = domain.split(".")[0] || "";
  const nameCompact = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Array.from(new Set([ycSlug, hostStem, nameCompact].filter((s) => s.length >= 2)));
}

async function probeBoard(
  http: PoliteHttpClient,
  slugs: string[]
): Promise<{ provider: AtsProvider; boardId: string; roles: NormalizedRole[] } | null> {
  // career-ops priority order: gh -> ashby -> lever
  const providers: AtsProvider[] = ["greenhouse", "ashby", "lever"];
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
  const http = new PoliteHttpClient(80);
  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (m: string) => {
    console.log(m);
    logs.push(m);
  };

  log(`[koala:discover-indian] Fetching YC OSS public directory (${YC_API_URL})...`);
  const res = await http.get(YC_API_URL, { skipRobots: true });
  if (!res.ok) throw new Error(`YC OSS fetch failed: HTTP ${res.status}`);

  const all = JSON.parse(res.text) as YcCompany[];
  const indian = all.filter(
    (c) => c.status === "Active" && INDIA_REGEX.test(c.all_locations || "") && c.website
  );
  log(`[koala:discover-indian] Found ${indian.length} Active Indian YC startups (of ${all.length} total).`);

  // Prioritize startups marked isHiring or larger teams, probe top 75 for ATS boards
  const prioritized = [...indian].sort((a, b) => {
    const hireDiff = Number(Boolean(b.isHiring)) - Number(Boolean(a.isHiring));
    if (hireDiff !== 0) return hireDiff;
    return (b.team_size || 0) - (a.team_size || 0);
  });

  const catalog: CatalogBoardEntry[] = [];
  const rolesByDomain = new Map<string, { provider: AtsProvider; boardId: string; roles: NormalizedRole[] }>();
  const seenDomains = new Set<string>();

  let probedCount = 0;
  let resolvedCount = 0;
  let totalRoles = 0;

  for (const c of prioritized) {
    const domain = extractDomain(c.website);
    if (!domain || seenDomains.has(domain)) continue;
    seenDomains.add(domain);

    const ycPage = c.url || `https://www.ycombinator.com/companies/${c.slug}`;
    let provider: AtsProvider | "no_public_board" = "no_public_board";
    let boardId = "";
    let jobCount = 0;

    if (probedCount < 60) {
      probedCount++;
      const slugs = slugCandidatesFor(c.name, domain, c.slug);
      const hit = await probeBoard(http, slugs);
      if (hit) {
        provider = hit.provider;
        boardId = hit.boardId;
        jobCount = hit.roles.length;
        resolvedCount++;
        totalRoles += Math.min(25, jobCount);
        rolesByDomain.set(domain, hit);
        log(`  [ATS HIT] ${c.name} (${domain}) -> ${provider}:${boardId} (${jobCount} open roles)`);
      }
    }

    catalog.push({
      domain,
      company: c.name,
      slug: c.slug,
      website: c.website,
      city: normalizeCity(c.all_locations || ""),
      sector: normalizeSector(c.industry || ""),
      stage: `YC ${c.batch}`,
      description: c.one_liner || `${c.name} — YC ${c.batch} Indian startup.`,
      sourceUrl: ycPage,
      retrievedAt: nowIso,
      supportingSnippet: `${c.name} (YC ${c.batch}, ${c.all_locations}): ${c.one_liner}`,
      status: provider !== "no_public_board" ? "active" : "pending",
      provider,
      boardId,
      jobCount,
    });
  }

  fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2));
  log(`[koala:discover-indian] Wrote ${catalog.length} Indian startups to pipeline/boards-catalog.json (probed ${probedCount}, ATS boards resolved: ${resolvedCount}, open roles: ${totalRoles}).`);

  // Merge newly discovered YC startups + ATS boards into public/data/koala-db.json
  const existingDb = fs.existsSync(DB_PATH)
    ? JSON.parse(fs.readFileSync(DB_PATH, "utf-8"))
    : { startups: [] };

  const startupMap = new Map<string, any>();
  for (const s of existingDb.startups || []) {
    startupMap.set(s.domain, s);
  }

  let addedFromYc = 0;
  let enrichedExisting = 0;

  for (const entry of catalog) {
    const atsHit = rolesByDomain.get(entry.domain);
    const openRoles = atsHit
      ? atsHit.roles.slice(0, 25).map((r) => ({
          ...r,
          firstSeen: nowIso,
          lastSeen: nowIso,
          status: "open",
        }))
      : [];

    const existing = startupMap.get(entry.domain);
    if (existing) {
      if (openRoles.length > 0 && (!existing.openRoles || existing.openRoles.length === 0)) {
        existing.atsBoard = { provider: entry.provider, boardId: entry.boardId };
        existing.openRoles = openRoles;
        enrichedExisting++;
      }
      continue;
    }

    // Only add YC startups that have a resolved public ATS board (high-signal hiring startups)
    if (openRoles.length > 0) {
      startupMap.set(entry.domain, {
        id: `st-${entry.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: entry.company,
        domain: entry.domain,
        website: entry.website,
        description: entry.description,
        sector: entry.sector,
        stage: entry.stage,
        fundingPublic: `${entry.stage} (Y Combinator)`,
        city: entry.city,
        techStack: [],
        catalogStatus: "active",
        atsBoard: { provider: entry.provider, boardId: entry.boardId },
        openRoles,
        provenance: `YC OSS Public Directory (${entry.sourceUrl})`,
        sourceUrl: entry.sourceUrl,
        retrievedAt: nowIso,
        supportingSnippet: entry.supportingSnippet,
        founders: [
          {
            id: `f-team-${entry.domain.replace(/[^a-z0-9]/g, "-")}`,
            name: `${entry.company} Founding Team`,
            role: "Founding / Hiring Team",
            roleType: "founder",
            bio: `${entry.description} (${entry.stage}, ${entry.city}).`,
            provenance: `YC OSS Public Directory (${entry.sourceUrl})`,
            sourceUrl: entry.sourceUrl,
            retrievedAt: nowIso,
            supportingSnippet: entry.supportingSnippet,
            facts: [
              {
                id: `ff-yc-${entry.slug}-sector`,
                kind: "interest",
                value: entry.sector,
                source: entry.sourceUrl,
              },
            ],
            email: {
              address: `founders@${entry.domain}`,
              status: "guessed",
              confidence: 35,
              method: "yc_domain_pattern",
            },
          },
        ],
      });
      addedFromYc++;
    }
  }

  const mergedStartups = Array.from(startupMap.values());
  const totalFounders = mergedStartups.reduce((acc, s) => acc + (s.founders?.length || 0), 0);
  const totalBoards = mergedStartups.filter(
    (s) => s.atsBoard && s.atsBoard.provider !== "no_public_board"
  ).length;
  const totalOpen = mergedStartups.reduce((acc, s) => acc + (s.openRoles?.length || 0), 0);

  fs.writeFileSync(
    DB_PATH,
    JSON.stringify(
      {
        version: "3.0.0",
        generatedAt: nowIso,
        stats: {
          catalogIndianYcStartups: catalog.length,
          startups: mergedStartups.length,
          founders: totalFounders,
          boardsResolved: totalBoards,
          openRoles: totalOpen,
          addedFromYcWithAts: addedFromYc,
          enrichedExistingWithAts: enrichedExisting,
        },
        startups: mergedStartups,
      },
      null,
      2
    )
  );

  log(`\n[koala:discover-indian] Merged DB summary:`);
  log(`  Indian YC catalog entries: ${catalog.length}`);
  log(`  Active startups in koala-db.json: ${mergedStartups.length} (+${addedFromYc} YC w/ live ATS, ${enrichedExisting} existing enriched)`);
  log(`  Total resolved ATS boards: ${totalBoards}`);
  log(`  Total open roles: ${totalOpen}`);

  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.writeFileSync(LOG_PATH, logs.join("\n") + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
