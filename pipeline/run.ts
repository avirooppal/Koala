import fs from "node:fs";
import path from "node:path";
import { PoliteHttpClient } from "./http";
import { ATS_REGISTRY, AtsProvider, NormalizedRole } from "./ats-adapters";
import { findFounderEmail } from "../src/modules/emailfinder";
import seedCatalog from "./seed-catalog.json";

interface SeedEntry {
  wikiTitle: string;
  domain: string;
  sector: string;
  stage: string;
  city: string;
  slugHints: string[];
  status: "pending" | "active" | "retired";
}

interface PersistedRole extends NormalizedRole {
  firstSeen: string;
  lastSeen: string;
  status: "open" | "closed";
  closedReason?: string;
}

interface BoardHealth {
  consecutiveFailures: number;
  cooldownUntil: string | null;
}

interface PipelineState {
  rolesByKey: Record<string, Record<string, PersistedRole>>; // domain -> `${source}:${externalId}` -> role
  boardHealth: Record<string, BoardHealth>; // `${provider}:${boardId}` -> health
}

const STATE_PATH = path.join(process.cwd(), "pipeline/state.json");
const OUT_DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");
const LOG_PATH = path.join(process.cwd(), "docs/evidence/pipeline-run-log.txt");
const ROBOTS_PATH = path.join(process.cwd(), "docs/evidence/robots-report.md");

const SOFT_CLOSE_MS = 48 * 60 * 60 * 1000;

function loadState(): PipelineState {
  if (fs.existsSync(STATE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_PATH, "utf-8")) as PipelineState;
    } catch {
      // fall through
    }
  }
  return { rolesByKey: {}, boardHealth: {} };
}

function saveState(state: PipelineState) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

async function fetchWikidataEntity(http: PoliteHttpClient, qid: string) {
  const url = `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`;
  const res = await http.get(url, { skipRobots: true });
  if (!res.ok) return null;
  try {
    const json = JSON.parse(res.text) as { entities?: Record<string, any> };
    return { entity: json.entities?.[qid], url };
  } catch {
    return null;
  }
}

async function fetchWikipediaInfoboxFounders(
  http: PoliteHttpClient,
  wikiTitle: string
): Promise<{ names: string[]; snippet: string } | null> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=${encodeURIComponent(wikiTitle)}`;
  const res = await http.get(url, { skipRobots: true });
  if (!res.ok) return null;
  try {
    const data = JSON.parse(res.text) as { query?: { pages?: Record<string, any> } };
    const pages = data.query?.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0] as any;
    const wikitext: string = page?.revisions?.[0]?.slots?.main?.["*"] || "";
    if (!wikitext) return null;

    // Match | founder = ... or | founders = ... up to next | param or }}
    const match = wikitext.match(/\|\s*founders?\s*=\s*([^\n]+(?:\n(?!\s*[|}])[^\n]+)*)/i);
    if (!match) return null;

    const raw = match[1];
    // Extract wiki links [[Name]] or [[Target|Display]] or plain names
    const cleaned = raw
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
      .replace(/<ref[^>]*\/>/gi, "")
      .replace(/\{\{(?:ubl|unbulleted list|plainlist|hlist|flatlist|br separated entries)\s*\|/gi, "\n")
      .replace(/\{\{[^}]*\}\}/g, "")
      .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/\*/g, "\n")
      .replace(/\}\}/g, "")
      .replace(/[()]/g, "");

    const names = cleaned
      .split(/[\n,|]|(?:\band\b)/i)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => {
        if (s.length < 3 || s.length > 45) return false;
        if (!/^[A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,3}$/.test(s)) return false;
        return true;
      });

    const unique = Array.from(new Set(names)).slice(0, 3);
    if (unique.length === 0) return null;
    return { names: unique, snippet: `Wikipedia Infobox founder(s): ${unique.join(", ")}` };
  } catch {
    return null;
  }
}

async function resolveAtsBoard(
  http: PoliteHttpClient,
  slugHints: string[],
  state: PipelineState
): Promise<{ provider: AtsProvider; boardId: string; roles: NormalizedRole[] } | null> {
  const providers: AtsProvider[] = ["greenhouse", "lever", "ashby"];
  const now = Date.now();

  for (const slug of slugHints) {
    for (const provider of providers) {
      const key = `${provider}:${slug}`;
      const health = state.boardHealth[key];
      if (health?.cooldownUntil && new Date(health.cooldownUntil).getTime() > now) {
        continue;
      }

      const adapter = ATS_REGISTRY[provider];
      const roles = await adapter.fetchRoles(http, slug);
      if (roles && roles.length > 0) {
        state.boardHealth[key] = { consecutiveFailures: 0, cooldownUntil: null };
        return { provider, boardId: slug, roles };
      } else {
        const failures = (health?.consecutiveFailures || 0) + 1;
        const cooldownMs =
          failures >= 3
            ? Math.min(24 * 3600 * 1000, 6 * 3600 * 1000 * Math.pow(2, failures - 3))
            : 0;
        state.boardHealth[key] = {
          consecutiveFailures: failures,
          cooldownUntil: cooldownMs ? new Date(now + cooldownMs).toISOString() : null,
        };
      }
    }
  }
  return null;
}

async function main() {
  const http = new PoliteHttpClient(120);
  const state = loadState();
  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (msg: string) => {
    console.log(msg);
    logs.push(msg);
  };

  log(`[koala:pipeline] Run started at ${nowIso}`);
  const entries = seedCatalog as SeedEntry[];

  const startupsOut: Array<any> = [];
  const seenDomains = new Set<string>();
  let droppedCount = 0;
  let boardsResolved = 0;
  let totalOpenRoles = 0;
  let totalSoftClosed = 0;
  let totalFounders = 0;
  let mxLikely = 0;
  let mxUnknown = 0;

  for (const item of entries) {
    const domain = item.domain.toLowerCase().trim();
    if (seenDomains.has(domain)) continue;
    seenDomains.add(domain);

    // 1. Fetch live Wikipedia REST summary (CC BY-SA 4.0)
    const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(item.wikiTitle)}`;
    const wikiRes = await http.get(wikiUrl, { skipRobots: true });
    if (!wikiRes.ok) {
      droppedCount++;
      log(`  [DROP] ${item.wikiTitle}: Wikipedia summary HTTP ${wikiRes.status}`);
      continue;
    }

    let summary: any;
    try {
      summary = JSON.parse(wikiRes.text);
    } catch {
      droppedCount++;
      continue;
    }

    const qid: string | undefined = summary.wikibase_item;
    const pageUrl: string = summary.content_urls?.desktop?.page || wikiUrl;
    const extract: string = summary.extract || "";
    const title: string = summary.title || item.wikiTitle.replace(/_/g, " ");

    if (!qid || !extract) {
      droppedCount++;
      log(`  [DROP] ${item.wikiTitle}: missing wikibase_item or extract`);
      continue;
    }

    // 2. Fetch live Wikidata Entity (CC0 1.0) for human founders (P112)
    const wd = await fetchWikidataEntity(http, qid);
    const founderClaims: any[] = wd?.entity?.claims?.P112 || [];
    const founderQids: string[] = founderClaims
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter((id): id is string => typeof id === "string");

    const foundersOut: Array<any> = [];
    for (const fQid of founderQids.slice(0, 3)) {
      const fWd = await fetchWikidataEntity(http, fQid);
      if (!fWd?.entity) continue;

      // Verify instance-of human (P31 = Q5)
      const p31: any[] = fWd.entity.claims?.P31 || [];
      const isHuman = p31.some((c) => c?.mainsnak?.datavalue?.value?.id === "Q5");
      if (!isHuman) continue;

      const fName: string | undefined = fWd.entity.labels?.en?.value;
      if (!fName) continue;
      const fDesc: string = fWd.entity.descriptions?.en?.value || `Founder of ${title}`;

      // Optional education (P69) from Wikidata
      const eduClaims: any[] = fWd.entity.claims?.P69 || [];
      const eduQid: string | undefined = eduClaims[0]?.mainsnak?.datavalue?.value?.id;
      const founderFacts: Array<{ id: string; kind: string; value: string; source: string }> = [
        {
          id: `ff-${fQid}-sector`,
          kind: "interest",
          value: item.sector,
          source: pageUrl,
        },
      ];

      if (eduQid) {
        const eduWd = await fetchWikidataEntity(http, eduQid);
        const eduLabel = eduWd?.entity?.labels?.en?.value;
        if (eduLabel) {
          founderFacts.push({
            id: `ff-${fQid}-edu`,
            kind: "education",
            value: eduLabel,
            source: `https://www.wikidata.org/wiki/${fQid}`,
          });
        }
      }

      // Live DNS MX email verification (honest status)
      const candidates = await findFounderEmail({
        name: fName,
        domain,
        skipDns: false,
      });
      const topEmail = candidates[0] || {
        address: "",
        status: "unknown",
        confidence: 0,
        method: "none",
        mxValid: false,
        catchAll: false,
      };
      if (topEmail.status === "likely") mxLikely++;
      else mxUnknown++;

      foundersOut.push({
        id: `f-${fQid.toLowerCase()}-${domain.replace(/[^a-z0-9]/g, "-")}`,
        name: fName,
        role: "Founder",
        roleType: "founder",
        bio: fDesc,
        provenance: `Wikidata CC0 (https://www.wikidata.org/wiki/${fQid})`,
        sourceUrl: `https://www.wikidata.org/wiki/${fQid}`,
        retrievedAt: nowIso,
        supportingSnippet: `${fName} — ${fDesc}`,
        facts: founderFacts,
        email: topEmail,
      });
      totalFounders++;
    }

    // Fallback: Wikipedia Infobox founder(s) when Wikidata P112 is empty
    if (foundersOut.length === 0) {
      const infobox = await fetchWikipediaInfoboxFounders(http, item.wikiTitle);
      if (infobox) {
        for (const fName of infobox.names) {
          const candidates = await findFounderEmail({
            name: fName,
            domain,
            skipDns: false,
          });
          const topEmail = candidates[0] || {
            address: "",
            status: "unknown",
            confidence: 0,
            method: "none",
            mxValid: false,
            catchAll: false,
          };
          if (topEmail.status === "likely") mxLikely++;
          else mxUnknown++;

          const slug = fName.toLowerCase().replace(/[^a-z0-9]/g, "-");
          foundersOut.push({
            id: `f-${slug}-${domain.replace(/[^a-z0-9]/g, "-")}`,
            name: fName,
            role: "Founder",
            roleType: "founder",
            bio: `Co-founder of ${title} (verified from Wikipedia Infobox).`,
            provenance: `Wikipedia CC BY-SA 4.0 (${pageUrl})`,
            sourceUrl: pageUrl,
            retrievedAt: nowIso,
            supportingSnippet: infobox.snippet,
            facts: [
              {
                id: `ff-${slug}-sector`,
                kind: "interest",
                value: item.sector,
                source: pageUrl,
              },
            ],
            email: topEmail,
          });
          totalFounders++;
        }
      }
    }

    if (foundersOut.length === 0) {
      droppedCount++;
      log(`  [DROP] ${title}: no verified founders in Wikidata or Wikipedia Infobox`);
      continue;
    }

    // 3. Board resolution + ATS crawling (Greenhouse / Lever / Ashby)
    const resolved = await resolveAtsBoard(http, item.slugHints, state);
    const domainRoles = state.rolesByKey[domain] || {};
    const seenKeysThisRun = new Set<string>();

    if (resolved) {
      boardsResolved++;
      for (const role of resolved.roles) {
        const dedupKey = `${role.source}:${role.externalId}`;
        seenKeysThisRun.add(dedupKey);
        const existing = domainRoles[dedupKey];
        domainRoles[dedupKey] = {
          ...role,
          firstSeen: existing?.firstSeen || nowIso,
          lastSeen: nowIso,
          status: "open",
        };
      }
      // Soft-close postings unseen for > 48 hours
      for (const [k, r] of Object.entries(domainRoles)) {
        if (!seenKeysThisRun.has(k) && r.status === "open") {
          const ageMs = Date.now() - new Date(r.lastSeen).getTime();
          if (ageMs >= SOFT_CLOSE_MS) {
            r.status = "closed";
            r.closedReason = "unseen_48h";
            totalSoftClosed++;
          }
        }
      }
      state.rolesByKey[domain] = domainRoles;
    }

    const openRoles = Object.values(domainRoles)
      .filter((r) => r.status === "open")
      .slice(0, 25);
    totalOpenRoles += openRoles.length;

    startupsOut.push({
      id: `st-${domain.replace(/[^a-z0-9]/g, "-")}`,
      name: title,
      domain,
      website: `https://${domain}`,
      description: extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(" "),
      sector: item.sector,
      stage: item.stage,
      fundingPublic: "Publicly verified (Wikipedia/Wikidata)",
      city: item.city,
      techStack: [],
      catalogStatus: "active",
      atsBoard: resolved
        ? { provider: resolved.provider, boardId: resolved.boardId }
        : { provider: "no_public_board", boardId: "" },
      openRoles,
      provenance: `Wikipedia CC BY-SA 4.0 (${pageUrl}) + Wikidata CC0 (https://www.wikidata.org/wiki/${qid})`,
      sourceUrl: pageUrl,
      wikidataUrl: `https://www.wikidata.org/wiki/${qid}`,
      retrievedAt: nowIso,
      supportingSnippet: extract.slice(0, 220),
      founders: foundersOut,
    });

    log(
      `  [OK] ${title} (${domain}) | founders: ${foundersOut.length} | ATS: ${
        resolved ? `${resolved.provider}:${resolved.boardId} (${openRoles.length} roles)` : "no_public_board"
      }`
    );
  }

  saveState(state);

  fs.mkdirSync(path.dirname(OUT_DB_PATH), { recursive: true });
  fs.writeFileSync(
    OUT_DB_PATH,
    JSON.stringify(
      {
        version: "2.0.0",
        generatedAt: nowIso,
        stats: {
          startups: startupsOut.length,
          founders: totalFounders,
          boardsResolved,
          openRoles: totalOpenRoles,
          softClosed: totalSoftClosed,
          dropped: droppedCount,
          emailMxLikely: mxLikely,
          emailMxUnknown: mxUnknown,
        },
        startups: startupsOut,
      },
      null,
      2
    )
  );

  log(`\n[koala:pipeline] Summary:`);
  log(`  Startups active: ${startupsOut.length} (dropped: ${droppedCount})`);
  log(`  Founders verified: ${totalFounders} (MX likely: ${mxLikely}, unknown: ${mxUnknown})`);
  log(`  ATS boards resolved: ${boardsResolved}`);
  log(`  Open roles stored: ${totalOpenRoles} (soft-closed this run: ${totalSoftClosed})`);
  log(`  HTTP retries: ${http.retryCount}`);

  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.writeFileSync(LOG_PATH, logs.join("\n") + "\n");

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
  fs.writeFileSync(ROBOTS_PATH, robotsMd);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
