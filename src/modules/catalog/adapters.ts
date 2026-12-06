export interface NormalizedStartupRecord {
  id: string;
  name: string;
  domain: string;
  website: string;
  description: string;
  sector: string;
  stage: string;
  city: string;
  provenance: string;
  sourceUrl: string;
  retrievedAt: string;
  supportingSnippet: string;
}

export interface CatalogAdapter {
  name: string;
  rateLimitMs: number;
  fetchStartups(): Promise<NormalizedStartupRecord[]>;
}

export async function isRobotsAllowed(baseUrl: string, userAgent = "KoalaOSS"): Promise<boolean> {
  try {
    const u = new URL(baseUrl);
    const res = await fetch(`${u.origin}/robots.txt`, {
      headers: { "User-Agent": userAgent },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return true; // No robots.txt -> allowed
    const text = await res.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim().toLowerCase());
    let inWildcard = false;
    for (const line of lines) {
      if (line.startsWith("user-agent:")) {
        inWildcard = line.includes("*") || line.includes(userAgent.toLowerCase());
      } else if (inWildcard && line === "disallow: /") {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  }
}

export class AdapterRegistry {
  private adapters: CatalogAdapter[] = [];

  register(adapter: CatalogAdapter) {
    this.adapters.push(adapter);
  }

  async runAll(): Promise<NormalizedStartupRecord[]> {
    const byDomain = new Map<string, NormalizedStartupRecord>();
    for (const adapter of this.adapters) {
      const rows = await adapter.fetchStartups();
      for (const row of rows) {
        if (!row.sourceUrl || !row.supportingSnippet) continue; // Drop unsourced rows
        if (!byDomain.has(row.domain)) {
          byDomain.set(row.domain, row);
        }
      }
      if (adapter.rateLimitMs > 0) {
        await new Promise((r) => setTimeout(r, adapter.rateLimitMs));
      }
    }
    return Array.from(byDomain.values());
  }
}
