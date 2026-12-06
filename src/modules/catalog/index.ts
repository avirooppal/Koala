import { db, ensureTables, sqlite } from "@/db";
import {
  emailCandidates,
  founderFacts,
  founders,
  startups,
} from "@/db/schema";
import { findFounderEmail } from "@/modules/emailfinder";
import realStartups from "./real-startups.json";
import { count } from "drizzle-orm";
import crypto from "node:crypto";

interface RealStartupRecord {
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
    roleType: string;
    bio: string;
    provenance: string;
    sourceUrl: string;
    retrievedAt: string;
    supportingSnippet: string;
  }>;
}

export async function ensureSeeded(options?: {
  verifyDns?: boolean;
  forceReseed?: boolean;
}) {
  ensureTables();
  if (options?.forceReseed) {
    sqlite.exec("DELETE FROM email_candidates; DELETE FROM founder_facts; DELETE FROM founders; DELETE FROM startups;");
  } else {
    const existing = db.select({ value: count() }).from(startups).get();
    if (existing && existing.value > 0) return;
  }

  const records = realStartups as RealStartupRecord[];
  for (const s of records) {
    if (!s.sourceUrl || !s.provenance) {
      throw new Error(`Startup ${s.name} is missing sourceUrl or provenance!`);
    }

    db.insert(startups)
      .values({
        id: s.id,
        name: s.name,
        domain: s.domain,
        website: s.website,
        description: s.description,
        sector: s.sector,
        stage: s.stage,
        fundingPublic: s.fundingPublic,
        city: s.city,
        techStack: JSON.stringify(s.techStack),
        links: JSON.stringify({ website: s.website, wikidata: s.sourceUrl }),
        provenance: `${s.provenance} | retrieved ${s.retrievedAt}`,
        createdAt: s.retrievedAt,
      })
      .onConflictDoNothing()
      .run();

    for (const f of s.founders) {
      if (!f.sourceUrl || !f.provenance) {
        throw new Error(`Founder ${f.name} is missing sourceUrl or provenance!`);
      }

      db.insert(founders)
        .values({
          id: f.id,
          startupId: s.id,
          name: f.name,
          role: f.role,
          roleType: f.roleType,
          bio: f.bio,
          timeline: JSON.stringify([]),
          linkedinUrl: "",
          githubUrl: "",
          twitterUrl: "",
          provenance: `${f.provenance} | retrieved ${f.retrievedAt}`,
          createdAt: f.retrievedAt,
        })
        .onConflictDoNothing()
        .run();

      db.insert(founderFacts)
        .values({
          id: crypto.randomUUID(),
          founderId: f.id,
          kind: "interest",
          value: s.sector,
          source: f.sourceUrl,
        })
        .run();

      const candidates = await findFounderEmail({
        name: f.name,
        domain: s.domain,
        skipDns: !options?.verifyDns,
      });

      for (const c of candidates) {
        db.insert(emailCandidates)
          .values({
            id: crypto.randomUUID(),
            founderId: f.id,
            address: c.address,
            status: c.status,
            confidence: c.confidence,
            method: c.method,
            mxValid: c.mxValid,
            catchAll: c.catchAll,
            checkedAt: f.retrievedAt,
          })
          .run();
      }
    }
  }
}
