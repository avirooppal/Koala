import { db, ensureTables } from "../src/db";
import { emailCandidates, founders, startups } from "../src/db/schema";
import { findFounderEmail } from "../src/modules/emailfinder";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";

async function main() {
  ensureTables();
  const allFounders = db
    .select({
      id: founders.id,
      name: founders.name,
      domain: startups.domain,
    })
    .from(founders)
    .innerJoin(startups, eq(founders.startupId, startups.id))
    .all();

  console.log(`[koala:verify-emails] Verifying ${allFounders.length} founders via DNS MX...`);
  const now = new Date().toISOString();

  for (const f of allFounders) {
    const results = await findFounderEmail({
      name: f.name,
      domain: f.domain,
      skipDns: false,
    });
    db.delete(emailCandidates).where(eq(emailCandidates.founderId, f.id)).run();
    for (const r of results) {
      db.insert(emailCandidates)
        .values({
          id: crypto.randomUUID(),
          founderId: f.id,
          address: r.address,
          status: r.status,
          confidence: r.confidence,
          method: r.method,
          mxValid: r.mxValid,
          catchAll: r.catchAll,
          checkedAt: now,
        })
        .run();
    }
    const top = results[0];
    console.log(`  - ${f.name} (${f.domain}): ${top?.address ?? "none"} [${top?.status ?? "unknown"}]`);
  }
  console.log("[koala:verify-emails] Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
