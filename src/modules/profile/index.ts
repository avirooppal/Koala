import { generateWithOllama } from "@/lib/ollama";
import { Fact, FactKind } from "@/lib/schemas";
import crypto from "node:crypto";

const KNOWN_COLLEGES = [
  "IIT Kharagpur",
  "IIT-KGP",
  "IIT Bombay",
  "IIT Delhi",
  "IIT Madras",
  "IIT Kanpur",
  "IIT Roorkee",
  "IIT Guwahati",
  "BITS Pilani",
  "NIT Trichy",
  "NIT Surathkal",
  "IIIT Hyderabad",
  "DTU",
  "NSUT",
  "SRM",
  "VIT",
  "IIM Ahmedabad",
  "IIM Bangalore",
  "IIM Calcutta",
];

const KNOWN_SKILLS = [
  "Python",
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "FastAPI",
  "Node.js",
  "Go",
  "Rust",
  "SQL",
  "PostgreSQL",
  "SQLite",
  "RAG",
  "LLM",
  "PyTorch",
  "TensorFlow",
  "Docker",
  "Kubernetes",
  "AWS",
  "Tailwind",
  "GraphQL",
  "Redis",
  "Kafka",
];

const KNOWN_CITIES = [
  "Bengaluru",
  "Bangalore",
  "Mumbai",
  "Delhi",
  "Delhi NCR",
  "Gurgaon",
  "Gurugram",
  "Noida",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Kolkata",
];

const KNOWN_INTERESTS = [
  "fintech",
  "AI/ML",
  "SaaS",
  "devtools",
  "healthtech",
  "climate",
  "edtech",
  "logistics",
  "consumer",
  "payments",
  "infra",
];

export async function extractTextFromFile(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(buffer));
    return Array.isArray(result.text) ? result.text.join("\n") : String(result.text || "");
  }
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  }
  return buffer.toString("utf-8");
}

export function extractFactsDeterministic(input: {
  rawCvText: string;
  targetRole?: string;
  interests?: string;
  offer?: string;
  location?: string;
}): Omit<Fact, "id">[] {
  const facts: Omit<Fact, "id">[] = [];
  const seen = new Set<string>();

  const pushFact = (kind: FactKind, value: string, source: string) => {
    const clean = value.trim();
    if (!clean) return;
    const key = `${kind}:${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    facts.push({ kind, value: clean, source });
  };

  const lines = input.rawCvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    const source = `CV line ${idx + 1}`;
    for (const college of KNOWN_COLLEGES) {
      if (line.toLowerCase().includes(college.toLowerCase())) {
        pushFact("education", college === "IIT-KGP" ? "IIT Kharagpur" : college, source);
      }
    }
    for (const skill of KNOWN_SKILLS) {
      const regex = new RegExp(`\\b${skill.replace(".", "\\.")}\\b`, "i");
      if (regex.test(line)) {
        pushFact("skill", skill, source);
      }
    }
    for (const city of KNOWN_CITIES) {
      if (line.toLowerCase().includes(city.toLowerCase())) {
        pushFact("location", city === "Bangalore" ? "Bengaluru" : city, source);
      }
    }
    for (const interest of KNOWN_INTERESTS) {
      if (line.toLowerCase().includes(interest.toLowerCase())) {
        pushFact("interest", interest, source);
      }
    }
    if (/\b(intern|engineer|developer|analyst|founder|worked at)\b/i.test(line)) {
      pushFact("company", line.slice(0, 90), source);
    }
    if (/\b(built|project|created|developed|rag|pipeline)\b/i.test(line)) {
      pushFact("project", line.slice(0, 100), source);
    }
  });

  if (input.location) {
    pushFact("location", input.location, "form:location");
  }
  if (input.interests) {
    input.interests
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((item) => pushFact("interest", item, "form:interests"));
  }
  if (input.offer) {
    pushFact("project", input.offer, "form:offer");
  }

  return facts;
}

export async function extractFacts(input: {
  rawCvText: string;
  targetRole?: string;
  interests?: string;
  offer?: string;
  location?: string;
}): Promise<Fact[]> {
  const deterministic = extractFactsDeterministic(input);

  // Optional Ollama enhancement when enabled and CV text is non-empty
  if (input.rawCvText.trim().length > 20) {
    const prompt = `Extract structured facts from this CV and profile. Return ONLY a JSON array of objects with keys: kind (one of: education, company, skill, project, interest, location), value (short string), source (e.g. "CV line 3" or "form").
CV:
${input.rawCvText.slice(0, 2500)}
Target role: ${input.targetRole || ""}
Interests: ${input.interests || ""}
Location: ${input.location || ""}`;

    const llmRes = await generateWithOllama(prompt);
    if (llmRes) {
      try {
        const jsonMatch = llmRes.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Array<{
            kind?: string;
            value?: string;
            source?: string;
          }>;
          const validKinds = new Set([
            "education",
            "company",
            "skill",
            "project",
            "interest",
            "location",
          ]);
          const seen = new Set(
            deterministic.map((f) => `${f.kind}:${f.value.toLowerCase()}`)
          );
          for (const item of parsed) {
            if (
              item.kind &&
              validKinds.has(item.kind) &&
              item.value &&
              item.source
            ) {
              const key = `${item.kind}:${item.value.trim().toLowerCase()}`;
              if (!seen.has(key)) {
                seen.add(key);
                deterministic.push({
                  kind: item.kind as FactKind,
                  value: item.value.trim(),
                  source: item.source.trim(),
                });
              }
            }
          }
        }
      } catch {
        // Fallback silently to deterministic facts
      }
    }
  }

  return deterministic.map((f) => ({
    id: crypto.randomUUID(),
    ...f,
  }));
}
