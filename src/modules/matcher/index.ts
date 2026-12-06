import { Fact, ReasonChip } from "@/lib/schemas";

export interface MatchCandidate {
  founderId: string;
  founderName: string;
  roleType: string;
  startupName: string;
  sector: string;
  stage: string;
  city: string;
  techStack: string[];
  founderFacts: Fact[];
}

export interface MatchResult {
  founderId: string;
  score: number;
  reasons: ReasonChip[];
  semanticBonus: number;
}

function norm(s: string): string {
  return s.toLowerCase().trim();
}

export function scoreFounderMatch(
  userFacts: Fact[],
  candidate: MatchCandidate
): MatchResult {
  const reasons: ReasonChip[] = [];
  let score = 15; // base relevance for curated Indian startups

  const userEdu = userFacts.filter((f) => f.kind === "education");
  const userSkills = userFacts.filter((f) => f.kind === "skill");
  const userInterests = userFacts.filter((f) => f.kind === "interest");
  const userLocations = userFacts.filter((f) => f.kind === "location");
  const userCompanies = userFacts.filter((f) => f.kind === "company");

  const founderEdu = candidate.founderFacts.filter((f) => f.kind === "education");
  const founderCompanies = candidate.founderFacts.filter((f) => f.kind === "company");

  // 1. Shared education (high signal: +30)
  for (const ue of userEdu) {
    for (const fe of founderEdu) {
      if (
        norm(ue.value).includes(norm(fe.value)) ||
        norm(fe.value).includes(norm(ue.value))
      ) {
        score += 30;
        reasons.push({
          label: `Both from ${fe.value}`,
          kind: "education",
          weight: 30,
          userFactId: ue.id,
          founderFactId: fe.id,
        });
        break;
      }
    }
  }

  // 2. Sector / interest match (+22)
  const sectorLower = norm(candidate.sector);
  for (const ui of userInterests) {
    if (
      sectorLower.includes(norm(ui.value)) ||
      norm(ui.value).includes(sectorLower)
    ) {
      score += 22;
      reasons.push({
        label: `Sector matches your ${ui.value} interest`,
        kind: "interest",
        weight: 22,
        userFactId: ui.id,
      });
      break;
    }
  }

  // 3. Skills <-> company techStack overlap (+8 per skill, max +24)
  const stackLower = candidate.techStack.map(norm);
  let skillPoints = 0;
  for (const us of userSkills) {
    if (stackLower.some((t) => t.includes(norm(us.value)) || norm(us.value).includes(t))) {
      if (skillPoints < 24) {
        skillPoints += 8;
        reasons.push({
          label: `Uses ${us.value}`,
          kind: "skill",
          weight: 8,
          userFactId: us.id,
        });
      }
    }
  }
  score += skillPoints;

  // 4. City / location match (+10)
  const cityLower = norm(candidate.city);
  for (const ul of userLocations) {
    if (cityLower.includes(norm(ul.value)) || norm(ul.value).includes(cityLower)) {
      score += 10;
      reasons.push({
        label: `Based in ${candidate.city}`,
        kind: "location",
        weight: 10,
        userFactId: ul.id,
      });
      break;
    }
  }

  // 5. Past company / domain overlap (+15)
  for (const uc of userCompanies) {
    for (const fc of founderCompanies) {
      if (
        norm(uc.value).split(/\s+/).some((w) => w.length > 3 && norm(fc.value).includes(w))
      ) {
        score += 15;
        reasons.push({
          label: `Shared background (${fc.value})`,
          kind: "company",
          weight: 15,
          userFactId: uc.id,
          founderFactId: fc.id,
        });
        break;
      }
    }
  }

  if (reasons.length === 0) {
    reasons.push({
      label: `${candidate.stage} ${candidate.sector} in ${candidate.city}`,
      kind: "stage",
      weight: 15,
    });
  }

  return {
    founderId: candidate.founderId,
    score: Math.min(100, Math.round(score)),
    reasons,
    semanticBonus: 0,
  };
}
