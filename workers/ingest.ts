import { ensureSeeded } from "../src/modules/catalog";

async function main() {
  console.log("[koala:ingest] Seeding real Wikidata Indian startups & founders...");
  await ensureSeeded({ verifyDns: false, forceReseed: true });
  console.log("[koala:ingest] Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
