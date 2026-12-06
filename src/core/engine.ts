import {
  Fact,
  FactKind,
  OpenRole,
  StaticFounder,
  StaticStartup,
  UserProfile,
} from "./types";

const KNOWN_COLLEGES = [
  "IIT Kharagpur", "IIT-KGP", "IIT Bombay", "IIT Delhi", "IIT Madras",
  "IIT Kanpur", "IIT Roorkee", "IIT Guwahati", "BITS Pilani", "NIT Trichy",
  "NIT Surathkal", "IIIT Hyderabad", "IIM Ahmedabad", "IIM Bangalore",
  "IIM Calcutta", "DTU", "NSUT", "VIT", "SRM",
];

const KNOWN_SKILLS = [
  "Python", "TypeScript", "JavaScript", "React", "Next.js", "FastAPI",
  "Node.js", "Go", "Rust", "Java", "C++", "SQL", "PostgreSQL", "RAG",
  "LLM", "PyTorch", "TensorFlow", "Docker", "Kubernetes", "AWS", "GraphQL",
  "Redis", "Kafka", "Machine Learning", "Data Science",
];

const KNOWN_CITIES = [
  "Bengaluru", "Bangalore", "Mumbai", "Delhi", "Delhi NCR",
  "Gurugram", "Gurgaon", "Noida", "Hyderabad", "Pune", "Chennai", "Kolkata",
];

const KNOWN_INTERESTS = [
  "Fintech", "AI/ML", "SaaS", "DevTools", "HealthTech",
  "Climate", "EdTech", "Logistics", "Consumer", "Payments",
];

const KNOWN_ROLES = [
  "AI Engineer", "ML Engineer", "Machine Learning Engineer",
  "Backend Engineer", "Frontend Engineer", "Full Stack Engineer",
  "Software Engineer", "Data Scientist", "Data Engineer",
  "Product Manager", "DevOps Engineer", "Site Reliability Engineer",
];

const BANNED_OPENERS = [
  "i hope this email finds you well",
  "i hope you are doing well",
  "my name is",
  "i am writing to",
  "to whom it may concern",
];

/**
 * Curated dictionary auto-fill: never guesses unknown values, emits "" when absent.
 */
export function parseCvProfileFields(rawText: string): Partial<UserProfile> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const guessedName =
    lines[0] && lines[0].length < 48 && !lines[0].includes("@")
      ? lines[0].replace(/[^a-zA-Z.\s-]/g, "").trim()
      : "";

  const lowerText = rawText.toLowerCase();
  const matchedCity = KNOWN_CITIES.find((c) => lowerText.includes(c.toLowerCase()));
  const location = matchedCity === "Bangalore" ? "Bengaluru" : matchedCity === "Gurgaon" ? "Gurugram" : matchedCity || "";

  const matchedRole = KNOWN_ROLES.find((r) => lowerText.includes(r.toLowerCase())) || "";

  const matchedInterests = KNOWN_INTERESTS.filter((i) =>
    lowerText.includes(i.toLowerCase().replace("/ml", ""))
  );

  const projectLine = lines.find((l) =>
    /\b(built|developed|created|engineered|designed|rag|pipeline|platform)\b/i.test(l)
  );

  return {
    name: guessedName,
    email: emailMatch ? emailMatch[0] : "",
    location,
    targetRole: matchedRole,
    interests: matchedInterests.join(", "),
    offer: projectLine ? projectLine.slice(0, 110) : "",
    rawCvText: rawText,
  };
}

export function extractFactsInBrowser(profile: UserProfile): Fact[] {
  const facts: Fact[] = [];
  const seen = new Set<string>();

  const push = (kind: FactKind, value: string, source: string) => {
    const clean = value.trim();
    if (!clean) return;
    const key = `${kind}:${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    facts.push({
      id: `f-${facts.length + 1}-${kind}`,
      kind,
      value: clean,
      source,
    });
  };

  const lines = profile.rawCvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    const src = `CV line ${idx + 1}`;
    for (const c of KNOWN_COLLEGES) {
      if (line.toLowerCase().includes(c.toLowerCase())) {
        push("education", c === "IIT-KGP" ? "IIT Kharagpur" : c, src);
      }
    }
    for (const s of KNOWN_SKILLS) {
      const rx = new RegExp(`\\b${s.replace(".", "\\.").replace("+", "\\+")}\\b`, "i");
      if (rx.test(line)) push("skill", s, src);
    }
    for (const city of KNOWN_CITIES) {
      if (line.toLowerCase().includes(city.toLowerCase())) {
        push(
          "location",
          city === "Bangalore" ? "Bengaluru" : city === "Gurgaon" ? "Gurugram" : city,
          src
        );
      }
    }
    for (const interest of KNOWN_INTERESTS) {
      if (line.toLowerCase().includes(interest.toLowerCase().replace("/ml", ""))) {
        push("interest", interest, src);
      }
    }
    if (/\b(intern|engineer|developer|analyst|worked at)\b/i.test(line)) {
      push("company", line.slice(0, 90), src);
    }
    if (/\b(built|project|created|developed|rag|pipeline)\b/i.test(line)) {
      push("project", line.slice(0, 100), src);
    }
  });

  if (profile.location) push("location", profile.location, "form:location");
  if (profile.interests) {
    profile.interests
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((i) => push("interest", i, "form:interests"));
  }
  if (profile.offer) push("project", profile.offer, "form:offer");

  return facts;
}

export function findMatchingOpenRole(
  profile: UserProfile,
  userFacts: Fact[],
  startup: StaticStartup
): { role: OpenRole; matchedOn: string } | null {
  const openRoles = (startup.openRoles || []).filter((r) => r.status === "open");
  if (openRoles.length === 0) return null;

  const roleKeywords = profile.targetRole
    .toLowerCase()
    .split(/[\s/,&-]+/)
    .filter((w) => w.length > 2 && w !== "engineer" && w !== "developer");
  const skillValues = userFacts
    .filter((f) => f.kind === "skill")
    .map((f) => f.value.toLowerCase());

  for (const role of openRoles) {
    const hay = `${role.title} ${role.team}`.toLowerCase();
    const matchedSkill = skillValues.find((sk) => hay.includes(sk));
    if (matchedSkill) {
      return { role, matchedOn: matchedSkill };
    }
    const matchedKw = roleKeywords.find((kw) => hay.includes(kw));
    if (matchedKw) {
      return { role, matchedOn: matchedKw };
    }
  }

  // If user wants engineering role and startup has an engineering/software/data/product role
  if (profile.targetRole) {
    const generic = openRoles.find((r) =>
      /\b(engineer|developer|scientist|ml|ai|backend|frontend|full stack|product)\b/i.test(
        r.title
      )
    );
    if (generic) return { role: generic, matchedOn: profile.targetRole };
  }

  return null;
}

export function scoreMatchInBrowser(
  profile: UserProfile,
  userFacts: Fact[],
  startup: StaticStartup,
  founder: StaticFounder
) {
  let score = 15;
  const reasons: Array<{ label: string; kind: string; weight: number }> = [];

  const uEdu = userFacts.filter((f) => f.kind === "education");
  const fEdu = (founder.facts || []).filter((f) => f.kind === "education");
  const uInterests = userFacts.filter((f) => f.kind === "interest");
  const uLocations = userFacts.filter((f) => f.kind === "location");

  // 1. Shared education (+30)
  for (const ue of uEdu) {
    for (const fe of fEdu) {
      if (
        ue.value.toLowerCase().includes(fe.value.toLowerCase()) ||
        fe.value.toLowerCase().includes(ue.value.toLowerCase())
      ) {
        score += 30;
        reasons.push({ label: `Both from ${fe.value}`, kind: "education", weight: 30 });
        break;
      }
    }
  }

  // 2. Sector / interest match (+25)
  for (const ui of uInterests) {
    if (
      startup.sector.toLowerCase().includes(ui.value.toLowerCase()) ||
      ui.value.toLowerCase().includes(startup.sector.toLowerCase())
    ) {
      score += 25;
      reasons.push({
        label: `Sector: ${startup.sector} (matches ${ui.value})`,
        kind: "interest",
        weight: 25,
      });
      break;
    }
  }

  // 3. Open role hiring signal (+18)
  const roleHit = findMatchingOpenRole(profile, userFacts, startup);
  if (roleHit) {
    score += 18;
    reasons.push({
      label: `Hiring: ${roleHit.role.title} (matches ${roleHit.matchedOn})`,
      kind: "open_role",
      weight: 18,
    });
  } else if ((startup.openRoles || []).length > 0) {
    score += 6;
    reasons.push({
      label: `Actively hiring (${startup.openRoles!.length} open roles)`,
      kind: "open_role",
      weight: 6,
    });
  }

  // 4. City match (+12)
  for (const ul of uLocations) {
    if (startup.city.toLowerCase().includes(ul.value.toLowerCase())) {
      score += 12;
      reasons.push({ label: `Based in ${startup.city}`, kind: "location", weight: 12 });
      break;
    }
  }

  if (reasons.length === 0) {
    reasons.push({
      label: `${startup.sector} · ${startup.city}`,
      kind: "stage",
      weight: 15,
    });
  }

  return {
    founder,
    startup,
    score: Math.min(100, score),
    reasons,
    matchedRole: roleHit?.role || null,
  };
}

export function validateDraftInBrowser(
  body: string,
  userFacts: Fact[],
  startupName: string,
  founderName: string,
  openRoles: OpenRole[] = []
) {
  const usedFactIds = new Set<string>();
  const unsupportedClaims: string[] = [];
  const bannedPhrases: string[] = [];

  const lowerBody = body.toLowerCase();
  for (const phrase of BANNED_OPENERS) {
    if (lowerBody.includes(phrase)) {
      bannedPhrases.push(phrase);
    }
  }

  const allFacts: Fact[] = [
    ...userFacts,
    ...openRoles.map((r) => ({
      id: `role:${r.source}:${r.externalId}`,
      kind: "open_role" as const,
      value: r.title,
      source: r.url,
    })),
  ];

  const sentences = body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const factTokens = allFacts.map((f) => ({
    id: f.id,
    tokens: f.value
      .toLowerCase()
      .split(/[\s,./()-]+/)
      .filter((t) => t.length > 2),
  }));

  for (const s of sentences) {
    const lower = s.toLowerCase();
    let matched = false;
    for (const ft of factTokens) {
      if (ft.tokens.some((tok) => lower.includes(tok))) {
        usedFactIds.add(ft.id);
        matched = true;
      }
    }
    const isGreetingOrAsk =
      lower.startsWith("hi ") ||
      lower.includes("15-min") ||
      lower.includes("chat") ||
      lower.includes(startupName.toLowerCase()) ||
      lower.includes(founderName.toLowerCase().split(" ")[0]);

    const looksLikeClaim =
      /\b(worked|interned|built|studied|graduated|scaled|led|raised|years|million|%)\b/i.test(
        s
      );

    if (looksLikeClaim && !matched && !isGreetingOrAsk) {
      unsupportedClaims.push(s);
    }
  }

  const wordCount = body.trim().split(/\s+/).filter(Boolean).length;
  return {
    usedFactIds: Array.from(usedFactIds),
    unsupportedClaims,
    bannedPhrases,
    wordCount,
  };
}

export function composeTemplateInBrowser(
  profile: UserProfile,
  userFacts: Fact[],
  startup: StaticStartup,
  founder: StaticFounder,
  explicitRole?: OpenRole | null
) {
  const firstName = founder.name.split(" ")[0];
  const skills = userFacts
    .filter((f) => f.kind === "skill")
    .slice(0, 3)
    .map((f) => f.value);
  const project = userFacts.find((f) => f.kind === "project");
  const roleHit = explicitRole
    ? { role: explicitRole, matchedOn: explicitRole.title }
    : findMatchingOpenRole(profile, userFacts, startup);

  const contextLine = roleHit
    ? `Saw ${startup.name} is hiring for ${roleHit.role.title} (${roleHit.role.location}) while scaling ${startup.sector.toLowerCase()} products.`
    : `Been following ${startup.name} — ${startup.description.split(".")[0]}.`;

  const proofLine =
    skills.length > 0
      ? `I work with ${skills.join(", ")}${project ? ` and recently ${project.value.replace(/^built\s+/i, "built ")}` : ""}.`
      : project
      ? `Recently ${project.value}.`
      : `I'm focusing on ${profile.targetRole || "engineering"} roles and can ship fast in a small team.`;

  const body = [
    `Hi ${firstName},`,
    ``,
    contextLine,
    ``,
    proofLine,
    ``,
    `Would you be open to a quick 15-min chat next week to see if I could help?`,
    ``,
    `Best,`,
    `${profile.name || "Candidate"}`,
  ].join("\n");

  const subject = roleHit
    ? `${roleHit.role.title} — ${startup.name}`
    : `${profile.targetRole || "Reaching out"} — ${startup.name}`;

  const validation = validateDraftInBrowser(
    body,
    userFacts,
    startup.name,
    founder.name,
    startup.openRoles || []
  );

  return { subject, body, ...validation };
}
