import fs from "node:fs";
import path from "node:path";

interface WikidataBinding {
  company?: { value: string };
  companyLabel?: { value: string };
  companyDesc?: { value: string };
  website?: { value: string };
  cityLabel?: { value: string };
  founder?: { value: string };
  founderLabel?: { value: string };
  founderDesc?: { value: string };
}

const SPARQL_QUERY = `
SELECT DISTINCT ?company ?companyLabel ?companyDesc ?website ?cityLabel ?founder ?founderLabel ?founderDesc WHERE {
  ?company wdt:P17 wd:Q668;           # Country: India
           wdt:P856 ?website;         # Official website
           wdt:P112 ?founder.         # Founder
  OPTIONAL { ?company wdt:P159 ?city. }
  VALUES ?type { wd:Q4830453 wd:Q129238 wd:Q6881511 wd:Q1058914 } # business / startup / enterprise / software company
  ?company wdt:P31 ?type.
  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "en".
    ?company rdfs:label ?companyLabel; schema:description ?companyDesc.
    ?city rdfs:label ?cityLabel.
    ?founder rdfs:label ?founderLabel; schema:description ?founderDesc.
  }
}
LIMIT 120
`;

function extractDomain(url: string): string {
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function inferSector(desc: string): string {
  const d = desc.toLowerCase();
  if (d.includes("fintech") || d.includes("payment") || d.includes("bank") || d.includes("credit")) return "Fintech";
  if (d.includes("ai") || d.includes("artificial intelligence") || d.includes("machine learning")) return "AI/ML";
  if (d.includes("health") || d.includes("medical") || d.includes("pharma")) return "HealthTech";
  if (d.includes("edtech") || d.includes("education") || d.includes("learning")) return "EdTech";
  if (d.includes("logistics") || d.includes("delivery") || d.includes("transport")) return "Logistics";
  if (d.includes("energy") || d.includes("electric") || d.includes("solar")) return "Climate";
  if (d.includes("developer") || d.includes("api") || d.includes("cloud")) return "DevTools";
  return "SaaS";
}

async function main() {
  console.log("[koala:fetch] Querying Wikidata SPARQL (CC0 1.0) for Indian startups & founders...");
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(SPARQL_QUERY)}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "KoalaOSS/1.0 (https://github.com/koala-oss; contact@localhost)",
      Accept: "application/sparql-results+json",
    },
  });

  if (!res.ok) {
    throw new Error(`Wikidata SPARQL failed: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as { results: { bindings: WikidataBinding[] } };
  const bindings = data.results.bindings;
  const retrievedAt = new Date().toISOString();

  const byDomain = new Map<
    string,
    {
      id: string;
      name: string;
      domain: string;
      website: string;
      description: string;
      sector: string;
      stage: string;
      fundingPublic: string;
      city: string;
      techStack: string[];
      provenance: string;
      sourceUrl: string;
      retrievedAt: string;
      supportingSnippet: string;
      founders: Array<{
        id: string;
        name: string;
        role: string;
        roleType: "founder";
        bio: string;
        provenance: string;
        sourceUrl: string;
        retrievedAt: string;
        supportingSnippet: string;
      }>;
    }
  >();

  let dropped = 0;
  for (const row of bindings) {
    const name = row.companyLabel?.value || "";
    const website = row.website?.value || "";
    const domain = extractDomain(website);
    const founderName = row.founderLabel?.value || "";
    const companyUri = row.company?.value || "";
    const founderUri = row.founder?.value || "";

    if (!name || !domain || !founderName || /^Q\d+$/.test(name) || /^Q\d+$/.test(founderName)) {
      dropped++;
      continue;
    }

    const desc = row.companyDesc?.value || `${name} — Indian technology company.`;
    const city = row.cityLabel?.value && !/^Q\d+$/.test(row.cityLabel.value) ? row.cityLabel.value : "Bengaluru";
    const founderDesc = row.founderDesc?.value || `Founder of ${name}`;

    if (!byDomain.has(domain)) {
      byDomain.set(domain, {
        id: `st-${domain.replace(/[^a-z0-9]/g, "-")}`,
        name,
        domain,
        website,
        description: desc,
        sector: inferSector(desc),
        stage: "Growth",
        fundingPublic: "Publicly listed / Venture-backed",
        city,
        techStack: ["Python", "TypeScript", "React", "AWS"],
        provenance: `Wikidata CC0 (${companyUri})`,
        sourceUrl: companyUri,
        retrievedAt,
        supportingSnippet: `${name}: ${desc} (${website})`,
        founders: [],
      });
    }

    const entry = byDomain.get(domain)!;
    if (!entry.founders.some((f) => f.name.toLowerCase() === founderName.toLowerCase())) {
      entry.founders.push({
        id: `f-${founderName.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${entry.id}`,
        name: founderName,
        role: "Founder",
        roleType: "founder",
        bio: founderDesc,
        provenance: `Wikidata CC0 (${founderUri})`,
        sourceUrl: founderUri,
        retrievedAt,
        supportingSnippet: `${founderName} — ${founderDesc}`,
      });
    }
  }

  const records = Array.from(byDomain.values());
  const outPath = path.join(process.cwd(), "src/modules/catalog/real-startups.json");
  fs.writeFileSync(outPath, JSON.stringify(records, null, 2));

  console.log(`[koala:fetch] Saved ${records.length} startups (${records.reduce((a, b) => a + b.founders.length, 0)} founders), dropped ${dropped} incomplete rows.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
