import { describe, it, expect } from "vitest";
import { extractFactsDeterministic } from "../src/modules/profile";
import {
  generateEmailPatterns,
  findFounderEmail,
} from "../src/modules/emailfinder";
import { scoreFounderMatch } from "../src/modules/matcher";
import {
  composeDeterministicDraft,
  composeEmailDraft,
  validateDraftClaims,
} from "../src/modules/composer";
import {
  analyzeDraftSentences,
  parseCvProfileFields,
  scoreAllOpenRolesInBrowser,
  scoreMatchInBrowser,
  validateDraftInBrowser,
  composeTemplateInBrowser,
} from "../src/core/engine";

describe("profile module", () => {
  it("extracts structured facts with source pointers", () => {
    const facts = extractFactsDeterministic({
      rawCvText:
        "B.Tech CSE, IIT-KGP\nSoftware Intern at FinStack (fintech)\nBuilt a RAG pipeline with Python and FastAPI",
      location: "Bengaluru",
      interests: "fintech, AI/ML",
    });
    expect(facts.some((f) => f.kind === "education" && f.value === "IIT Kharagpur")).toBe(true);
    expect(facts.some((f) => f.kind === "skill" && f.value === "Python")).toBe(true);
    expect(facts.every((f) => f.source.length > 0)).toBe(true);
  });
});

describe("emailfinder module", () => {
  it("generates standard founder email permutations", () => {
    const patterns = generateEmailPatterns("Rajat Deshpande", "https://finbox.in/about");
    expect(patterns[0]).toBe("rajat@finbox.in");
    expect(patterns).toContain("rajat.deshpande@finbox.in");
    expect(patterns).toContain("rdeshpande@finbox.in");
  });

  it("assigns likely/guessed status when DNS is simulated", async () => {
    const res = await findFounderEmail({
      name: "Rajat Deshpande",
      domain: "finbox.in",
      skipDns: true,
    });
    expect(res[0].status).toBe("likely");
    expect(res[1].status).toBe("guessed");
  });
});

describe("matcher module", () => {
  it("ranks shared education and sector higher", () => {
    const result = scoreFounderMatch(
      [
        { id: "u1", kind: "education", value: "IIT Kharagpur", source: "CV line 1" },
        { id: "u2", kind: "interest", value: "fintech", source: "form:interests" },
        { id: "u3", kind: "skill", value: "Python", source: "CV line 3" },
      ],
      {
        founderId: "f-rajat",
        founderName: "Rajat Deshpande",
        roleType: "founder",
        startupName: "FinBox",
        sector: "Fintech",
        stage: "Series A",
        city: "Bengaluru",
        techStack: ["Python", "FastAPI"],
        founderFacts: [
          { id: "ff1", kind: "education", value: "IIT Kharagpur", source: "bio" },
        ],
      }
    );
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.reasons.some((r) => r.label.includes("IIT Kharagpur"))).toBe(true);
  });
});

describe("composer module", () => {
  it("drafts <= 120 words and flags unsupported claims", () => {
    const draft = composeDeterministicDraft({
      userName: "Riya",
      targetRole: "Backend Engineer",
      userFacts: [
        { id: "u1", kind: "education", value: "IIT Kharagpur", source: "CV line 1" },
        { id: "u2", kind: "skill", value: "Python", source: "CV line 2" },
      ],
      founderName: "Rajat Deshpande",
      founderRole: "Co-founder & CEO",
      startupName: "FinBox",
      startupDescription: "Embedded credit infrastructure for Indian banks.",
      reasons: [{ label: "Both from IIT Kharagpur", kind: "education", weight: 30 }],
    });
    expect(draft.wordCount).toBeLessThanOrEqual(120);
    expect(draft.unsupportedClaims.length).toBe(0);

    const bad = validateDraftClaims(
      "I scaled payments by 300% at Stripe.",
      [{ id: "u1", kind: "skill", value: "Python", source: "CV" }],
      "FinBox",
      "Rajat"
    );
    expect(bad.unsupportedClaims.length).toBe(1);
  });

  it("flags hallucinated Stanford education when not in userFacts", () => {
    const bad = validateDraftClaims(
      "I studied at Stanford.",
      [{ id: "u1", kind: "skill", value: "Python", source: "CV" }],
      "FinBox",
      "Rajat"
    );
    expect(bad.unsupportedClaims.length).toBe(1);
  });

  it("falls back to deterministic <=120-word draft when KOALA_LLM_ENABLED=false", async () => {
    const prev = process.env.KOALA_LLM_ENABLED;
    process.env.KOALA_LLM_ENABLED = "false";
    try {
      const draft = await composeEmailDraft({
        userName: "Riya",
        targetRole: "Backend Engineer",
        userFacts: [
          { id: "u1", kind: "education", value: "IIT Kharagpur", source: "CV line 1" },
          { id: "u2", kind: "skill", value: "Python", source: "CV line 2" },
        ],
        founderName: "Rajat Deshpande",
        founderRole: "Co-founder & CEO",
        startupName: "FinBox",
        startupDescription: "Embedded credit infrastructure for Indian banks.",
        reasons: [{ label: "Both from IIT Kharagpur", kind: "education", weight: 30 }],
      });
      expect(draft.wordCount).toBeLessThanOrEqual(120);
      expect(draft.body.length).toBeGreaterThan(0);
    } finally {
      if (prev === undefined) {
        delete process.env.KOALA_LLM_ENABLED;
      } else {
        process.env.KOALA_LLM_ENABLED = prev;
      }
    }
  });
});

describe("edge cases", () => {
  it("handles empty profile / empty CV text gracefully", () => {
    const facts = extractFactsDeterministic({
      rawCvText: "",
      location: "",
      interests: "",
    });
    expect(Array.isArray(facts)).toBe(true);
    expect(facts.length).toBe(0);
  });

  it("handles malformed CV text with random symbols and no matching keywords", () => {
    const facts = extractFactsDeterministic({
      rawCvText: "@@@ ### $$$ %%% ^^^ &&& *** ()() 1234567890",
      location: "",
      interests: "",
    });
    expect(Array.isArray(facts)).toBe(true);
    expect(facts.length).toBe(0);
  });

  it("marks unverifiable email domain as unknown when DNS MX lookup fails", async () => {
    const res = await findFounderEmail({
      name: "Test Founder",
      domain: "nonexistent-domain-xyz-12345.invalid",
      skipDns: false,
    });
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].status).toBe("unknown");
  });
});

describe("browser core engine (CV auto-fill, open-role matching, playbook validator)", () => {
  it("auto-fills name, email, location, role, interests, and offer from CV text", () => {
    const parsed = parseCvProfileFields(
      "Aarav Mehta\naarav@example.com\nBackend Engineer based in Bengaluru\nInterested in Fintech and AI/ML\nBuilt a Python FastAPI RAG pipeline"
    );
    expect(parsed.name).toBe("Aarav Mehta");
    expect(parsed.email).toBe("aarav@example.com");
    expect(parsed.location).toBe("Bengaluru");
    expect(parsed.targetRole).toBe("Backend Engineer");
    expect(parsed.interests).toContain("Fintech");
    expect(parsed.offer).toContain("RAG pipeline");
  });

  it("adds deterministic hiring reason chip and cites open role in draft", () => {
    const startup = {
      id: "st-sarvam",
      name: "Sarvam AI",
      domain: "sarvam.ai",
      website: "https://sarvam.ai",
      description: "Full-stack generative AI platform in India.",
      sector: "AI/ML",
      stage: "Series A",
      fundingPublic: "Public",
      city: "Bengaluru",
      techStack: [],
      openRoles: [
        {
          externalId: "role-1",
          source: "ashby" as const,
          title: "Backend Python Engineer",
          team: "Engineering",
          location: "Bengaluru",
          url: "https://jobs.ashbyhq.com/sarvam/role-1",
          postedAt: "2026-12-01",
          firstSeen: "2026-12-06T00:00:00Z",
          lastSeen: "2026-12-06T00:00:00Z",
          status: "open" as const,
        },
      ],
      provenance: "Wikipedia",
      sourceUrl: "https://en.wikipedia.org/wiki/Sarvam_AI",
      retrievedAt: "2026-12-06T00:00:00Z",
      supportingSnippet: "Sarvam AI",
      founders: [],
    };
    const founder = {
      id: "f-1",
      name: "Vivek Raghavan",
      role: "Founder",
      roleType: "founder",
      bio: "Founder",
      provenance: "Wikipedia",
      sourceUrl: "https://en.wikipedia.org/wiki/Sarvam_AI",
      retrievedAt: "2026-12-06T00:00:00Z",
      supportingSnippet: "Vivek",
      facts: [],
      email: { address: "vivek@sarvam.ai", status: "likely" as const, confidence: 68, method: "mx_pattern" },
    };
    const profile = {
      name: "Aarav",
      email: "aarav@example.com",
      targetRole: "Backend Engineer",
      interests: "AI/ML",
      offer: "Built a FastAPI service",
      location: "Bengaluru",
      rawCvText: "",
    };
    const facts = [{ id: "u1", kind: "skill" as const, value: "Python", source: "CV line 1" }];

    const match = scoreMatchInBrowser(profile, facts, startup, founder);
    expect(match.passedFit).toBe(true);
    expect(match.reasons.some((r) => r.label === "Python")).toBe(true);

    // Non-matching CV must return passedFit: false (never shown)
    const noMatch = scoreMatchInBrowser(
      { ...profile, targetRole: "Chef", interests: "Culinary" },
      [{ id: "u9", kind: "skill", value: "Cooking", source: "CV line 1" }],
      startup,
      founder
    );
    expect(noMatch.passedFit).toBe(false);

    // Stop-word check: "Audio Engineer" must NOT match "AI Engineer"
    const audioMatch = scoreMatchInBrowser(
      { ...profile, targetRole: "AI Engineer", interests: "AI/ML" },
      [{ id: "u10", kind: "skill", value: "LLM", source: "CV" }],
      { ...startup, openRoles: [{ ...startup.openRoles[0], title: "Audio Engineer", team: "Sound" }] },
      founder
    );
    expect(audioMatch.passedFit).toBe(false);

    const draft = composeTemplateInBrowser(profile, facts, startup, founder);
    expect(draft.usedFactIds).toContain("role:ashby:role-1");
    expect(draft.bannedPhrases.length).toBe(0);

    const bad = validateDraftInBrowser(
      "I hope this email finds you well. I scaled payments by 500% at Stripe.",
      facts,
      "Sarvam AI",
      "Vivek"
    );
    expect(bad.bannedPhrases.length).toBeGreaterThan(0);
    expect(bad.unsupportedClaims.length).toBeGreaterThan(0);

    // PitchAngle + proofLink + sentence-level provenance
    const shortDraft = composeTemplateInBrowser(
      { ...profile, proofLink: "https://github.com/aarav" },
      facts,
      startup,
      founder,
      startup.openRoles[0],
      "ultra_short"
    );
    expect(shortDraft.body).toContain("https://github.com/aarav");
    expect(shortDraft.angle).toBe("ultra_short");

    const sentences = analyzeDraftSentences(
      "My background spans Python. I scaled payments by 500% at Stripe.",
      facts,
      "Sarvam AI",
      "Vivek",
      startup.openRoles
    );
    expect(sentences[0].status).toBe("backed");
    expect(sentences[1].status).toBe("unsupported");

    // expTier seniority guardrail & scoreBreakdown
    const roleMatches = scoreAllOpenRolesInBrowser(
      { ...profile, expTier: "0-1 yr" },
      facts,
      [{ ...startup, founders: [founder] }],
      { python: 2 }
    );
    expect(roleMatches.length).toBe(1);
    expect(roleMatches[0].scoreBreakdown.skillPts).toBeGreaterThan(0);
  });
});
