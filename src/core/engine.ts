import {
  Fact,
  FactKind,
  HrCompany,
  OpenRole,
  PitchAngle,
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

const GENERIC_ROLE_STOPWORDS = new Set([
  "engineer", "engineering", "manager", "management", "lead", "leader",
  "senior", "junior", "staff", "principal", "associate", "director", "head",
  "intern", "internship", "team", "developer", "development", "specialist",
  "analyst", "consultant", "officer", "executive", "partner", "member",
  "who", "and", "the", "for", "with", "that", "from", "into", "end",
]);

const SKILL_SYNONYMS: Record<string, string[]> = {
  javascript: ["js", "javascript", "frontend", "react", "node"],
  typescript: ["ts", "typescript", "javascript", "frontend", "fullstack"],
  python: ["python", "django", "fastapi", "backend", "ml", "ai", "data"],
  "machine learning": ["ml", "ai", "machine learning", "data science", "llm", "rag", "pytorch"],
  "ai/ml": ["ai", "ml", "machine learning", "llm", "rag", "nlp", "genai"],
  ai: ["ai", "ml", "llm", "rag", "genai", "machine learning", "nlp"],
  rag: ["rag", "llm", "ai", "genai", "nlp"],
  llm: ["llm", "ai", "genai", "rag", "ml"],
  kubernetes: ["k8s", "kubernetes", "devops", "sre", "infra", "cloud"],
  "node.js": ["node", "nodejs", "node.js", "backend", "javascript"],
  react: ["react", "reactjs", "frontend", "web"],
  "next.js": ["nextjs", "next.js", "react", "frontend"],
  backend: ["backend", "server", "api", "sde", "platform", "systems", "distributed"],
  frontend: ["frontend", "ui", "web", "react", "css"],
  fullstack: ["fullstack", "full stack", "full-stack", "web", "sde"],
  "software engineer": ["software", "sde", "backend", "frontend", "fullstack"],
  "product manager": ["product", "pm", "growth", "strategy"],
  "data scientist": ["data", "analytics", "ml", "scientist"],
  fintech: ["fintech", "payments", "credit", "banking", "finance"],
  go: ["golang", "go ", "backend", "systems"],
};

function expandTerm(term: string): string[] {
  const lower = term.toLowerCase().trim();
  if (!lower) return [];
  const syns = SKILL_SYNONYMS[lower] || [];
  const words = lower
    .split(/[\s/,&-]+/)
    .filter((w) => w.length >= 2 && !GENERIC_ROLE_STOPWORDS.has(w));
  return Array.from(
    new Set([...syns, ...words].filter((w) => !GENERIC_ROLE_STOPWORDS.has(w)))
  );
}

function hasWholeWord(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(haystack);
}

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
  const openRoles = (startup.openRoles || []).filter((r) => r.status === "open");
  const reasons: Array<{ label: string; kind: string; weight: number }> = [];

  // Score every open role strictly against CV skills + target role (no generic stop-word false positives!)
  const matchingRoles: Array<{ role: OpenRole; score: number; roleReasons: Array<{ label: string; kind: string; weight: number }> }> = [];

  // Only short skill/interest facts (<= 30 chars) so we never dump full sentences into chips
  const skillFacts = userFacts.filter(
    (f) => (f.kind === "skill" || f.kind === "interest") && f.value.length <= 32
  );
  const locationFacts = userFacts.filter((f) => f.kind === "location");
  const targetTerms = expandTerm(profile.targetRole || "");

  for (const role of openRoles) {
    const hay = `${role.title} ${role.team} ${role.location} ${role.snippet || ""}`.toLowerCase();
    let rScore = 0;
    const rReasons: Array<{ label: string; kind: string; weight: number }> = [];
    const usedLabels = new Set<string>();

    // 1. Target role domain overlap (+35)
    if (profile.targetRole && targetTerms.length > 0) {
      const hit = targetTerms.find((t) => hasWholeWord(hay, t));
      if (hit) {
        rScore += 35;
        const label = `Fits: ${profile.targetRole}`;
        usedLabels.add(label);
        rReasons.push({ label, kind: "open_role", weight: 35 });
      }
    }

    // 2. CV skill / synonym overlap (+20 each, up to +45)
    let skillPts = 0;
    for (const sf of skillFacts) {
      if (skillPts >= 45) break;
      const expanded = expandTerm(sf.value);
      const hit = expanded.find((t) => hasWholeWord(hay, t));
      if (hit) {
        skillPts += 20;
        const label = sf.value;
        if (!usedLabels.has(label)) {
          usedLabels.add(label);
          rReasons.push({ label, kind: "skill", weight: 20 });
        }
      }
    }
    rScore += skillPts;

    // 3. City match bonus (+10, only counts if role already fits on skills/target role)
    if (rScore > 0) {
      for (const lf of locationFacts) {
        if (hay.includes(lf.value.toLowerCase()) || startup.city.toLowerCase().includes(lf.value.toLowerCase())) {
          rScore += 10;
          rReasons.push({ label: lf.value, kind: "location", weight: 10 });
          break;
        }
      }
    }

    // Fit threshold: >= 20 (requires at least one real domain/skill overlap)
    if (rScore >= 20) {
      matchingRoles.push({ role, score: Math.min(98, rScore + 15), roleReasons: rReasons });
    }
  }

  matchingRoles.sort((a, b) => b.score - a.score);
  const topRole = matchingRoles[0] || null;
  const passedFit = topRole !== null;

  if (topRole) {
    reasons.push(...topRole.roleReasons.slice(0, 4));
  }

  return {
    founder,
    startup,
    score: topRole ? topRole.score : 0,
    passedFit,
    matchingRoles: matchingRoles.map((m) => m.role),
    reasons,
    matchedRole: topRole?.role || null,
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
  explicitRole?: OpenRole | null,
  angle: PitchAngle = "role_sniper"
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

  const hook = startup.companyHook ? ` (${startup.companyHook.split(".")[0]})` : "";
  const proofUrlLine = profile.proofLink ? ` Here's my work: ${profile.proofLink}.` : "";

  let body = "";
  let subject = roleHit
    ? `${roleHit.role.title} — ${startup.name}`
    : `${profile.targetRole || "Reaching out"} — ${startup.name}`;

  if (angle === "ultra_short") {
    const line1 = roleHit
      ? `Saw ${startup.name} is hiring for ${roleHit.role.title} (${roleHit.role.url}).`
      : `Big fan of ${startup.name}${hook}.`;
    const line2 = project
      ? `Recently ${project.value.replace(/^built\s+/i, "built ")} (${skills.join(", ") || profile.targetRole || "engineering"}).${proofUrlLine}`
      : `I build with ${skills.join(", ") || profile.targetRole || "modern stacks"}.${proofUrlLine}`;
    body = `Hi ${firstName},\n\n${line1} ${line2}\n\nOpen to a quick 10-min chat this week?\n\nBest,\n${profile.name || "Candidate"}`;
    subject = `Quick note: ${roleHit ? roleHit.role.title : startup.name}`;
  } else if (angle === "project_proof") {
    const projText = project
      ? `I recently ${project.value.replace(/^built\s+/i, "built ")}`
      : `I build production systems with ${skills.join(", ") || "Python and TypeScript"}`;
    const roleRef = roleHit
      ? `and noticed ${startup.name} is hiring for ${roleHit.role.title} (${roleHit.role.url}).`
      : `and have been closely following ${startup.name}${hook}.`;
    body = [
      `Hi ${firstName},`,
      ``,
      `${projText} ${roleRef}`,
      ``,
      `${skills.length > 0 ? `My core stack is ${skills.join(", ")}.` : ""}${proofUrlLine}`.trim(),
      ``,
      `Would it be useful if I shared a 2-min walkthrough of what I could ship in my first 30 days?`,
      ``,
      `Best,`,
      `${profile.name || "Candidate"}`,
    ]
      .filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""))
      .join("\n");
    subject = project
      ? `${project.value.slice(0, 42)} -> ${startup.name}`
      : `${skills.slice(0, 2).join(" + ") || "Builder"} for ${startup.name}`;
  } else {
    const contextLine = roleHit
      ? `I saw ${startup.name} is hiring for ${roleHit.role.title} (${roleHit.role.location}) — ${roleHit.role.url}.`
      : `I've been following ${startup.name}${hook} and wanted to reach out regarding ${profile.targetRole || "engineering"} roles.`;

    const proofLine =
      skills.length > 0
        ? `My background spans ${skills.join(", ")}${project ? `, and I recently ${project.value.replace(/^built\s+/i, "built ")}` : ""}, which aligns closely with what your team is building in ${startup.sector}.${proofUrlLine}`
        : project
        ? `Recently I ${project.value.replace(/^built\s+/i, "built ")}, and I'm keen to bring that hands-on execution to ${startup.name}.${proofUrlLine}`
        : `I'm focusing on ${profile.targetRole || "engineering"} roles where I can contribute directly to shipping production systems.${proofUrlLine}`;

    body = [
      `Hi ${firstName},`,
      ``,
      contextLine,
      ``,
      proofLine,
      ``,
      `Would it be useful if I shared my portfolio and a short note on how I could contribute to this role?`,
      ``,
      `Best,`,
      `${profile.name || "Candidate"}`,
    ].join("\n");
  }

  const validation = validateDraftInBrowser(
    body,
    userFacts,
    startup.name,
    founder.name,
    startup.openRoles || []
  );

  return { subject, body, angle, ...validation };
}

export interface SentenceProvenance {
  text: string;
  status: "backed" | "neutral" | "unsupported";
  matchedFacts: Array<{ id: string; value: string; source: string }>;
}

export function analyzeDraftSentences(
  body: string,
  userFacts: Fact[],
  startupName: string,
  founderName: string,
  openRoles: OpenRole[] = []
): SentenceProvenance[] {
  const allFacts: Fact[] = [
    ...userFacts,
    ...openRoles.map((r) => ({
      id: `role:${r.source}:${r.externalId}`,
      kind: "open_role" as const,
      value: r.title,
      source: `ATS (${r.source})`,
    })),
  ];

  const factTokens = allFacts.map((f) => ({
    fact: f,
    tokens: f.value
      .toLowerCase()
      .split(/[\s,./()-]+/)
      .filter((t) => t.length > 2),
  }));

  const sentences = body
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return sentences.map((text) => {
    const lower = text.toLowerCase();
    const matchedFacts: Array<{ id: string; value: string; source: string }> = [];

    for (const ft of factTokens) {
      if (ft.tokens.some((tok) => lower.includes(tok))) {
        matchedFacts.push({
          id: ft.fact.id,
          value: ft.fact.value,
          source: ft.fact.source,
        });
      }
    }

    const isGreetingOrAsk =
      lower.startsWith("hi ") ||
      lower.startsWith("best") ||
      lower.includes("15-min") ||
      lower.includes("10-min") ||
      lower.includes("chat") ||
      lower.includes("portfolio") ||
      (startupName && lower.includes(startupName.toLowerCase())) ||
      (founderName && lower.includes(founderName.toLowerCase().split(" ")[0]));

    const looksLikeClaim =
      /\b(worked|interned|built|studied|graduated|scaled|led|raised|years|million|%)\b/i.test(
        text
      );

    if (matchedFacts.length > 0) {
      return { text, status: "backed", matchedFacts: matchedFacts.slice(0, 3) };
    }
    if (looksLikeClaim && !isGreetingOrAsk) {
      return { text, status: "unsupported", matchedFacts: [] };
    }
    return { text, status: "neutral", matchedFacts: [] };
  });
}

export function scoreHrCompanyMatch(
  profile: UserProfile,
  userFacts: Fact[],
  company: HrCompany
) {
  let score = 0;
  const reasons: Array<{ label: string; kind: string }> = [];

  const uInterests = userFacts.filter((f) => f.kind === "interest");
  const uLocations = userFacts.filter((f) => f.kind === "location");
  const uSkills = userFacts.filter((f) => f.kind === "skill");

  const compText = `${company.name} ${company.sector} ${company.description} ${company.city}`.toLowerCase();

  // 1. Sector / interest match (+45)
  for (const ui of uInterests) {
    const terms = expandTerm(ui.value);
    if (
      company.sector.toLowerCase().includes(ui.value.toLowerCase()) ||
      terms.some((t) => hasWholeWord(compText, t))
    ) {
      score += 45;
      reasons.push({ label: company.sector, kind: "interest" });
      break;
    }
  }

  // 2. City match (+25)
  for (const ul of uLocations) {
    if (company.city.toLowerCase().includes(ul.value.toLowerCase())) {
      score += 25;
      reasons.push({ label: company.city, kind: "location" });
      break;
    }
  }

  // 3. Tech/domain keyword match (+15)
  for (const us of uSkills) {
    const terms = expandTerm(us.value);
    if (terms.some((t) => hasWholeWord(compText, t))) {
      score += 15;
      reasons.push({ label: us.value, kind: "skill" });
      break;
    }
  }

  // Also match targetRole keywords against sector/description (+15)
  if (profile.targetRole) {
    const tTerms = expandTerm(profile.targetRole);
    if (tTerms.some((t) => hasWholeWord(compText, t))) {
      score += 15;
      reasons.push({ label: `Fits: ${profile.targetRole}`, kind: "role" });
    }
  }

  const passedFit = score >= 25;
  return {
    company,
    score: passedFit ? Math.min(98, score + 15) : 0,
    passedFit,
    reasons: reasons.slice(0, 3),
  };
}

export function composeBumpEmail(
  founderName: string,
  startupName: string,
  roleTitle: string,
  userName: string
): { subject: string; body: string } {
  const first = founderName.split(" ")[0];
  return {
    subject: `Re: ${roleTitle || startupName} — quick follow-up`,
    body: [
      `Hi ${first},`,
      ``,
      `Bumping this once in case it got buried — still very keen on the ${roleTitle || "engineering"} role at ${startupName}.`,
      ``,
      `Happy to send a 2-min Loom or portfolio link if helpful.`,
      ``,
      `Best,`,
      `${userName || "Candidate"}`,
    ].join("\n"),
  };
}

/**
 * Fast, zero-dependency in-browser semantic cosine similarity (character-trigram + word-vector).
 * Runs in <2ms with zero external CDN downloads or CSP violations.
 */
export function semanticCosineSimilarity(textA: string, textB: string): number {
  const vec = (txt: string) => {
    const counts = new Map<string, number>();
    const clean = txt.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const words = clean.split(/\s+/).filter((w) => w.length >= 2);
    for (const w of words) {
      counts.set(w, (counts.get(w) || 0) + 2);
      for (let i = 0; i <= w.length - 3; i++) {
        const tri = w.slice(i, i + 3);
        counts.set(tri, (counts.get(tri) || 0) + 1);
      }
    }
    return counts;
  };

  const a = vec(textA);
  const b = vec(textB);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [, v] of a) magA += v * v;
  for (const [, v] of b) magB += v * v;
  for (const [k, v] of a) {
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function buildSubjectVariants(
  roleTitle: string,
  startupName: string,
  projectFact?: string
): { subjectA: string; subjectB: string } {
  return {
    subjectA: `${roleTitle || "Engineering"} — ${startupName}`,
    subjectB: projectFact
      ? `${projectFact.slice(0, 42)} -> ${startupName}`
      : `Quick note on ${roleTitle || startupName}`,
  };
}

const ROLE_FAMILY_MAP: Record<string, string[]> = {
  "ai-ml": ["ai", "ml", "machine learning", "llm", "genai", "nlp", "data scientist", "rag", "agent"],
  backend: ["backend", "back-end", "distributed", "platform", "infrastructure", "api", "systems"],
  fullstack: ["full stack", "fullstack", "full-stack", "product engineer", "founding engineer", "software engineer", "sde"],
  frontend: ["frontend", "front-end", "ui engineer", "react", "next.js", "web developer"],
  data: ["data engineer", "analytics engineer", "etl", "spark", "kafka", "pipeline"],
  mobile: ["android", "ios", "react native", "flutter", "mobile"],
  product: ["product manager", "apm", "associate product", "founder's office", "chief of staff"],
};

const FAMILY_ADJACENCY: Record<string, Record<string, number>> = {
  "ai-ml": { "ai-ml": 1.0, fullstack: 0.65, backend: 0.65, data: 0.7 },
  backend: { backend: 1.0, fullstack: 0.75, "ai-ml": 0.55, data: 0.7 },
  fullstack: { fullstack: 1.0, backend: 0.75, frontend: 0.75, "ai-ml": 0.55 },
  frontend: { frontend: 1.0, fullstack: 0.75, mobile: 0.45 },
  data: { data: 1.0, backend: 0.7, "ai-ml": 0.7 },
  mobile: { mobile: 1.0, frontend: 0.45, fullstack: 0.4 },
  product: { product: 1.0 },
};

export function isIndiaOrRemoteRole(location: string): boolean {
  const l = (location || "").toLowerCase();
  if (!l || l === "india" || l === "remote") return true;
  if (
    /\b(india|bengaluru|bangalore|mumbai|delhi|ncr|gurugram|gurgaon|noida|hyderabad|pune|chennai|kolkata|ahmedabad|jaipur|kochi|indore|bhavnagar|patna|chandigarh)\b/i.test(
      l
    )
  ) {
    return true;
  }
  if (/\b(us|usa|united states|uk|london|tokyo|japan|mexico|latam|canada|germany|berlin|san francisco|new york|austin|seattle|san mateo|los angeles|singapore|dubai)\b/i.test(l)) {
    return false;
  }
  return true;
}

export function detectRoleFamily(text: string): string {
  const l = (text || "").toLowerCase();
  for (const [fam, kws] of Object.entries(ROLE_FAMILY_MAP)) {
    if (kws.some((k) => hasWholeWord(l, k))) return fam;
  }
  return "general";
}

export interface RankedRoleMatch {
  role: OpenRole;
  startup: StaticStartup;
  founder: StaticFounder;
  score: number;
  reasons: Array<{ label: string; kind: string }>;
  scoreBreakdown: {
    skillPts: number;
    semanticPts: number;
    familyPts: number;
    locationPts: number;
    seniorityPenalty: number;
  };
}

/**
 * Role-first 4-signal scoring engine:
 * 0.45 * Skill IDF + 0.30 * Semantic Cosine + 0.15 * Role Family Fit + 0.10 * Location/Remote Fit
 * Plus Seniority Guardrail (-50 for Staff/Principal/Director/VP/Head when user is junior/entry).
 */
export function scoreAllOpenRolesInBrowser(
  profile: UserProfile,
  userFacts: Fact[],
  startups: StaticStartup[],
  skillWeights: Record<string, number> = {}
): RankedRoleMatch[] {
  const userFam = detectRoleFamily(profile.targetRole || "");
  const skillFacts = userFacts.filter(
    (f) => (f.kind === "skill" || f.kind === "interest") && f.value.length <= 32
  );
  const locationFacts = userFacts.filter((f) => f.kind === "location");
  const isEntryOrJunior =
    profile.expTier === "0-1 yr" ||
    profile.expTier === "1-3 yrs" ||
    (!profile.expTier &&
      !/\b(senior|staff|principal|director|vp|head|5\+|6\+|7\+|8\+)\b/i.test(
        `${profile.targetRole} ${profile.rawCvText.slice(0, 800)}`
      ));
  const userSemanticText = `${profile.targetRole} ${skillFacts.map((s) => s.value).join(" ")} ${profile.offer}`;

  const results: RankedRoleMatch[] = [];

  for (const startup of startups) {
    const founder = startup.founders?.[0];
    if (!founder) continue;

    for (const role of startup.openRoles || []) {
      if (role.status !== "open") continue;
      if (!isIndiaOrRemoteRole(role.location)) continue;

      const roleFam = role.normalizedFamily || detectRoleFamily(`${role.title} ${role.team}`);
      const hay = `${role.title} ${role.team} ${role.location} ${role.snippet || ""}`.toLowerCase();

      // 1. Role Family Fit (0..1)
      const famFit =
        userFam === "general"
          ? 0.3
          : FAMILY_ADJACENCY[userFam]?.[roleFam] ?? (roleFam === "general" ? 0.15 : 0);

      // 2. Skill IDF Score (0..1)
      let idfSum = 0;
      const matchedSkills: string[] = [];
      for (const sf of skillFacts) {
        const expanded = expandTerm(sf.value);
        if (expanded.some((t) => hasWholeWord(hay, t))) {
          const w = skillWeights[sf.value.toLowerCase()] ?? 2.0;
          idfSum += w;
          if (!matchedSkills.includes(sf.value)) matchedSkills.push(sf.value);
        }
      }
      const skillScore = Math.min(1, idfSum / 5.0);

      // 3. Semantic Cosine (0..1)
      const roleSemanticText = `${role.title} ${role.team} ${(role.extractedSkills || []).join(" ")} ${startup.sector}`;
      const semScore = semanticCosineSimilarity(userSemanticText, roleSemanticText);

      // 4. Location / Remote Fit (0..1)
      let locScore = role.isRemote ? 0.6 : 0;
      let matchedLoc = role.isRemote ? "Remote" : "";
      for (const lf of locationFacts) {
        if (hay.includes(lf.value.toLowerCase()) || startup.city.toLowerCase().includes(lf.value.toLowerCase())) {
          locScore = 1.0;
          matchedLoc = lf.value;
          break;
        }
      }

      // Require at least some real family or skill overlap
      if (famFit === 0 && matchedSkills.length === 0) continue;

      const skillPts = Math.round(0.45 * skillScore * 100);
      const semanticPts = Math.round(0.30 * semScore * 100);
      const familyPts = Math.round(0.15 * famFit * 100);
      const locationPts = Math.round(0.10 * locScore * 100);
      const seniorityPenalty = isEntryOrJunior && role.experienceLevel === "lead" ? -50 : 0;

      const blended = skillPts + semanticPts + familyPts + locationPts + seniorityPenalty;

      const finalScore = Math.max(0, Math.min(98, Math.round(blended + 20)));
      if (finalScore < 30) continue;

      const reasons: Array<{ label: string; kind: string }> = [];
      if (famFit >= 0.65 && profile.targetRole) {
        reasons.push({ label: `Fits: ${profile.targetRole}`, kind: "open_role" });
      }
      for (const ms of matchedSkills.slice(0, 2)) {
        reasons.push({ label: `✓ ${ms}`, kind: "skill" });
      }
      if (matchedLoc) {
        reasons.push({ label: matchedLoc, kind: "location" });
      }

      results.push({
        role,
        startup,
        founder,
        score: finalScore,
        reasons: reasons.slice(0, 3),
        scoreBreakdown: {
          skillPts,
          semanticPts,
          familyPts,
          locationPts,
          seniorityPenalty,
        },
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
