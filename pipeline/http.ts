export const KOALA_USER_AGENT =
  "KoalaOSS/1.0 (+https://github.com/koala-oss; static Indian startup research)";

export interface RobotsLogEntry {
  host: string;
  robotsUrl: string;
  status: number | "error";
  allowed: boolean;
  checkedAt: string;
}

export interface HttpFetchResult {
  ok: boolean;
  status: number;
  notModified: boolean;
  text: string;
  etag: string | null;
  url: string;
}

export class PoliteHttpClient {
  private lastHostRequest = new Map<string, number>();
  private robotsCache = new Map<string, { allowed: boolean; disallowPaths: string[] }>();
  private etagCache = new Map<string, { etag: string; body: string }>();
  public robotsLog: RobotsLogEntry[] = [];
  public retryCount = 0;

  constructor(private minDelayMs = 150) {}

  private async waitHost(host: string) {
    const prev = this.lastHostRequest.get(host) || 0;
    const elapsed = Date.now() - prev;
    if (elapsed < this.minDelayMs) {
      await new Promise((r) => setTimeout(r, this.minDelayMs - elapsed));
    }
    this.lastHostRequest.set(host, Date.now());
  }

  async checkRobots(urlStr: string): Promise<boolean> {
    let u: URL;
    try {
      u = new URL(urlStr);
    } catch {
      return false;
    }

    const cached = this.robotsCache.get(u.host);
    if (cached) {
      return !cached.disallowPaths.some((p) => p === "/" || u.pathname.startsWith(p));
    }

    const robotsUrl = `${u.origin}/robots.txt`;
    await this.waitHost(u.host);
    try {
      const res = await fetch(robotsUrl, {
        headers: { "User-Agent": KOALA_USER_AGENT },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        this.robotsCache.set(u.host, { allowed: true, disallowPaths: [] });
        this.robotsLog.push({
          host: u.host,
          robotsUrl,
          status: res.status,
          allowed: true,
          checkedAt: new Date().toISOString(),
        });
        return true;
      }

      const body = await res.text();
      const disallowPaths: string[] = [];
      let inWildcard = false;
      for (const rawLine of body.split(/\r?\n/)) {
        const line = rawLine.split("#")[0].trim();
        if (!line) continue;
        const lower = line.toLowerCase();
        if (lower.startsWith("user-agent:")) {
          const agent = lower.slice("user-agent:".length).trim();
          inWildcard = agent === "*" || agent.includes("koala");
        } else if (inWildcard && lower.startsWith("disallow:")) {
          const pathVal = line.slice("disallow:".length).trim();
          if (pathVal) disallowPaths.push(pathVal);
        }
      }

      const allowed = !disallowPaths.some((p) => p === "/" || u.pathname.startsWith(p));
      this.robotsCache.set(u.host, { allowed, disallowPaths });
      this.robotsLog.push({
        host: u.host,
        robotsUrl,
        status: res.status,
        allowed,
        checkedAt: new Date().toISOString(),
      });
      return allowed;
    } catch {
      this.robotsCache.set(u.host, { allowed: true, disallowPaths: [] });
      this.robotsLog.push({
        host: u.host,
        robotsUrl,
        status: "error",
        allowed: true,
        checkedAt: new Date().toISOString(),
      });
      return true;
    }
  }

  async get(
    urlStr: string,
    opts?: { accept?: string; skipRobots?: boolean; maxRetries?: number }
  ): Promise<HttpFetchResult> {
    const u = new URL(urlStr);
    if (!opts?.skipRobots) {
      const allowed = await this.checkRobots(urlStr);
      if (!allowed) {
        return {
          ok: false,
          status: 451,
          notModified: false,
          text: "Blocked by robots.txt",
          etag: null,
          url: urlStr,
        };
      }
    }

    const maxRetries = opts?.maxRetries ?? 2;
    const cached = this.etagCache.get(urlStr);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      await this.waitHost(u.host);
      const headers: Record<string, string> = {
        "User-Agent": KOALA_USER_AGENT,
        Accept: opts?.accept || "application/json",
      };
      if (cached?.etag) {
        headers["If-None-Match"] = cached.etag;
      }

      try {
        const res = await fetch(urlStr, {
          headers,
          signal: AbortSignal.timeout(8000),
        });

        if (res.status === 304 && cached) {
          return {
            ok: true,
            status: 304,
            notModified: true,
            text: cached.body,
            etag: cached.etag,
            url: urlStr,
          };
        }

        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          this.retryCount++;
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          continue;
        }

        const text = await res.text();
        const etag = res.headers.get("etag");
        if (res.ok && etag) {
          this.etagCache.set(urlStr, { etag, body: text });
        }

        return {
          ok: res.ok,
          status: res.status,
          notModified: false,
          text,
          etag,
          url: urlStr,
        };
      } catch {
        if (attempt < maxRetries) {
          this.retryCount++;
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          continue;
        }
        return {
          ok: false,
          status: 0,
          notModified: false,
          text: "",
          etag: null,
          url: urlStr,
        };
      }
    }

    return { ok: false, status: 0, notModified: false, text: "", etag: null, url: urlStr };
  }
}
