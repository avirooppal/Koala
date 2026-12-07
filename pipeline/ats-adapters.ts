import { PoliteHttpClient } from "./http";

export type AtsProvider = "greenhouse" | "lever" | "ashby" | "workable" | "recruitee";

export interface NormalizedRole {
  externalId: string;
  source: AtsProvider;
  title: string;
  team: string;
  location: string;
  url: string;
  postedAt: string;
}

export interface AtsAdapter {
  readonly provider: AtsProvider;
  endpointFor(boardId: string): string;
  fetchRoles(http: PoliteHttpClient, boardId: string): Promise<NormalizedRole[] | null>;
}

/**
 * Greenhouse public Job Board API (unauthenticated read-only JSON):
 * https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs
 */
export const greenhouseAdapter: AtsAdapter = {
  provider: "greenhouse",
  endpointFor(boardId: string) {
    return `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardId)}/jobs`;
  },
  async fetchRoles(http, boardId) {
    const res = await http.get(this.endpointFor(boardId), { maxRetries: 1 });
    if (!res.ok) return null;
    try {
      const data = JSON.parse(res.text) as {
        jobs?: Array<{
          id?: number | string;
          title?: string;
          absolute_url?: string;
          updated_at?: string;
          location?: { name?: string };
          departments?: Array<{ name?: string }>;
        }>;
      };
      if (!Array.isArray(data.jobs)) return null;
      return data.jobs
        .filter((j) => j.id && j.title && j.absolute_url)
        .map((j) => ({
          externalId: String(j.id),
          source: "greenhouse" as const,
          title: String(j.title).trim(),
          team: j.departments?.[0]?.name || "General",
          location: j.location?.name || "India",
          url: String(j.absolute_url),
          postedAt: j.updated_at || "",
        }));
    } catch {
      return null;
    }
  },
};

/**
 * Lever public Postings API (unauthenticated read-only JSON):
 * https://api.lever.co/v0/postings/{company_slug}?mode=json
 */
export const leverAdapter: AtsAdapter = {
  provider: "lever",
  endpointFor(boardId: string) {
    return `https://api.lever.co/v0/postings/${encodeURIComponent(boardId)}?mode=json`;
  },
  async fetchRoles(http, boardId) {
    const res = await http.get(this.endpointFor(boardId), { maxRetries: 1 });
    if (!res.ok) return null;
    try {
      const list = JSON.parse(res.text) as Array<{
        id?: string;
        text?: string;
        hostedUrl?: string;
        createdAt?: number;
        categories?: { team?: string; location?: string };
      }>;
      if (!Array.isArray(list)) return null;
      return list
        .filter((p) => p.id && p.text && p.hostedUrl)
        .map((p) => ({
          externalId: String(p.id),
          source: "lever" as const,
          title: String(p.text).trim(),
          team: p.categories?.team || "General",
          location: p.categories?.location || "India",
          url: String(p.hostedUrl),
          postedAt: p.createdAt ? new Date(p.createdAt).toISOString() : "",
        }));
    } catch {
      return null;
    }
  },
};

/**
 * Ashby public Job Board API (unauthenticated read-only JSON):
 * https://api.ashbyhq.com/posting-api/job-board/{board_name}
 */
export const ashbyAdapter: AtsAdapter = {
  provider: "ashby",
  endpointFor(boardId: string) {
    return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(boardId)}`;
  },
  async fetchRoles(http, boardId) {
    const res = await http.get(this.endpointFor(boardId), { maxRetries: 1 });
    if (!res.ok) return null;
    try {
      const data = JSON.parse(res.text) as {
        jobs?: Array<{
          id?: string;
          title?: string;
          jobUrl?: string;
          publishedAt?: string;
          department?: string;
          team?: string;
          location?: string;
        }>;
      };
      if (!Array.isArray(data.jobs)) return null;
      return data.jobs
        .filter((j) => j.id && j.title && j.jobUrl)
        .map((j) => ({
          externalId: String(j.id),
          source: "ashby" as const,
          title: String(j.title).trim(),
          team: j.team || j.department || "General",
          location: j.location || "India",
          url: String(j.jobUrl),
          postedAt: j.publishedAt || "",
        }));
    } catch {
      return null;
    }
  },
};

/**
 * Workable public Widget API (unauthenticated read-only JSON):
 * https://apply.workable.com/api/v1/widget/accounts/{slug}
 */
export const workableAdapter: AtsAdapter = {
  provider: "workable",
  endpointFor(boardId: string) {
    return `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(boardId)}`;
  },
  async fetchRoles(http, boardId) {
    const res = await http.get(this.endpointFor(boardId), { maxRetries: 1 });
    if (!res.ok) return null;
    try {
      const data = JSON.parse(res.text) as { jobs?: Array<any> };
      if (!Array.isArray(data.jobs)) return null;
      return data.jobs
        .filter((j) => j.shortcode && j.title && j.url)
        .map((j) => ({
          externalId: String(j.shortcode),
          source: "workable" as const,
          title: String(j.title).trim(),
          team: j.department || "General",
          location: j.city || j.country || "India",
          url: String(j.url),
          postedAt: j.published_on || "",
        }));
    } catch {
      return null;
    }
  },
};

/**
 * Recruitee public Offers API (unauthenticated read-only JSON):
 * https://{slug}.recruitee.com/api/offers/
 */
export const recruiteeAdapter: AtsAdapter = {
  provider: "recruitee",
  endpointFor(boardId: string) {
    return `https://${encodeURIComponent(boardId)}.recruitee.com/api/offers/`;
  },
  async fetchRoles(http, boardId) {
    const res = await http.get(this.endpointFor(boardId), { maxRetries: 1 });
    if (!res.ok) return null;
    try {
      const data = JSON.parse(res.text) as { offers?: Array<any> };
      if (!Array.isArray(data.offers)) return null;
      return data.offers
        .filter((o) => o.id && o.title && o.careers_url)
        .map((o) => ({
          externalId: String(o.id),
          source: "recruitee" as const,
          title: String(o.title).trim(),
          team: o.department || "General",
          location: o.city || o.country || "India",
          url: String(o.careers_url),
          postedAt: o.published_at || "",
        }));
    } catch {
      return null;
    }
  },
};

export const ATS_REGISTRY: Record<AtsProvider, AtsAdapter> = {
  greenhouse: greenhouseAdapter,
  lever: leverAdapter,
  ashby: ashbyAdapter,
  workable: workableAdapter,
  recruitee: recruiteeAdapter,
};
