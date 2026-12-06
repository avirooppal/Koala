import fs from "node:fs";
import path from "node:path";
import realStartups from "../src/modules/catalog/real-startups.json";
import { findFounderEmail } from "../src/modules/emailfinder";

async function main() {
  const outDir = path.join(process.cwd(), "public/data");
  fs.mkdirSync(outDir, { recursive: true });

  const enriched = [];
  for (const s of realStartups as Array<any>) {
    const founders = [];
    for (const f of s.founders) {
      const candidates = await findFounderEmail({
        name: f.name,
        domain: s.domain,
        skipDns: true,
      });
      founders.push({
        ...f,
        facts: [{ id: `ff-${f.id}`, kind: "interest", value: s.sector, source: f.sourceUrl }],
        email: candidates[0] || {
          address: "",
          status: "unknown",
          confidence: 0,
          method: "none",
        },
      });
    }
    enriched.push({ ...s, founders });
  }

  const outPath = path.join(outDir, "koala-db.json");
  fs.writeFileSync(
    outPath,
    JSON.stringify({ version: "1.0.0", generatedAt: new Date().toISOString(), startups: enriched }, null, 2)
  );
  console.log(`[koala:export] Exported ${enriched.length} startups to public/data/koala-db.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
