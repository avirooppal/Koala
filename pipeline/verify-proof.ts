import fs from "node:fs";
import path from "node:path";
import { KOALA_USER_AGENT } from "./http";

async function main() {
  const dbPath = path.join(process.cwd(), "public/data/koala-db.json");
  const db = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
  const startups: any[] = db.startups || [];

  // Collect candidate items (companies, founders, open roles)
  const pool: Array<{ kind: string; label: string; url: string }> = [];
  for (const s of startups) {
    pool.push({ kind: "startup", label: s.name, url: s.sourceUrl });
    for (const f of s.founders || []) {
      pool.push({ kind: "founder", label: `${f.name} (${s.name})`, url: f.sourceUrl });
    }
    for (const r of (s.openRoles || []).slice(0, 2)) {
      pool.push({ kind: "open_role", label: `${r.title} @ ${s.name}`, url: r.url });
    }
  }

  // Deterministic-shuffled 15 samples covering all 3 kinds
  const sample = [
    ...pool.filter((p) => p.kind === "startup").slice(0, 5),
    ...pool.filter((p) => p.kind === "founder").slice(0, 5),
    ...pool.filter((p) => p.kind === "open_role").slice(0, 5),
  ];

  const lines: string[] = [
    `# 15-Row Live Source Re-Fetch Verification`,
    `Checked at: ${new Date().toISOString()}`,
    `Dataset: ${startups.length} startups, ${db.stats?.founders} founders, ${db.stats?.openRoles} open roles`,
    ``,
  ];

  let passed = 0;
  for (const item of sample) {
    try {
      const res = await fetch(item.url, {
        headers: { "User-Agent": KOALA_USER_AGENT },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      const ok = res.ok;
      if (ok) passed++;
      lines.push(`[${ok ? "PASS" : "FAIL"}] (${item.kind}) ${item.label} -> HTTP ${res.status} | ${item.url}`);
    } catch (err) {
      lines.push(`[FAIL] (${item.kind}) ${item.label} -> ERROR | ${item.url}`);
    }
  }

  lines.push(``, `Total verified: ${passed}/${sample.length}`);
  const outPath = path.join(process.cwd(), "docs/evidence/source-recheck-15.txt");
  fs.writeFileSync(outPath, lines.join("\n") + "\n");
  console.log(`Source re-check: ${passed}/${sample.length} passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
