import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "public/data/koala-db.json");

const TECH_DICTIONARY = [
  "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js",
  "FastAPI", "Django", "Go", "Rust", "Java", "C++", "SQL", "PostgreSQL",
  "RAG", "LLM", "PyTorch", "TensorFlow", "Docker", "Kubernetes", "AWS",
  "GCP", "GraphQL", "Redis", "Kafka", "Spark", "Flink", "Android", "iOS",
  "Flutter", "React Native", "ML", "AI", "NLP", "GenAI",
];

function classifyFamily(title: string, team: string): string {
  const h = `${title} ${team}`.toLowerCase();
  if (/\b(ai|ml|machine learning|llm|genai|nlp|data scientist|applied scientist|rag|agent)\b/.test(h)) return "ai-ml";
  if (/\b(backend|back-end|distributed|platform|infrastructure|api|systems)\b/.test(h)) return "backend";
  if (/\b(full stack|fullstack|full-stack|product engineer|founding engineer|software engineer|sde)\b/.test(h)) return "fullstack";
  if (/\b(frontend|front-end|ui engineer|react|next\.js|web developer)\b/.test(h)) return "frontend";
  if (/\b(data engineer|analytics engineer|etl|spark|kafka|pipeline)\b/.test(h)) return "data";
  if (/\b(android|ios|react native|flutter|mobile)\b/.test(h)) return "mobile";
  if (/\b(product manager|apm|associate product|founder's office|chief of staff)\b/.test(h)) return "product";
  return "general";
}

function classifyExperience(title: string): "intern" | "entry" | "mid" | "senior" | "lead" {
  const t = title.toLowerCase();
  if (/\b(intern|internship|trainee)\b/.test(t)) return "intern";
  if (/\b(vp|director|head of|principal|staff|chief)\b/.test(t)) return "lead";
  if (/\b(senior|sr\.?|iii|lead)\b/.test(t)) return "senior";
  if (/\b(junior|jr\.?|associate|entry|i\b)\b/.test(t)) return "entry";
  return "mid";
}

function extractSkills(title: string, team: string, snippet: string): string[] {
  const hay = `${title} ${team} ${snippet}`;
  const found: string[] = [];
  for (const sk of TECH_DICTIONARY) {
    const esc = sk.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, "i").test(hay)) {
      found.push(sk);
    }
  }
  return found;
}

async function main() {
  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  const skillDocFreq = new Map<string, number>();
  let totalRoles = 0;

  for (const s of db.startups || []) {
    for (const r of s.openRoles || []) {
      totalRoles++;
      const skills = extractSkills(r.title || "", r.team || "", r.snippet || "");
      r.normalizedFamily = classifyFamily(r.title || "", r.team || "");
      r.experienceLevel = classifyExperience(r.title || "");
      r.extractedSkills = skills;
      r.isRemote = /remote/i.test(`${r.location || ""} ${r.title || ""}`);

      for (const sk of skills) {
        skillDocFreq.set(sk.toLowerCase(), (skillDocFreq.get(sk.toLowerCase()) || 0) + 1);
      }
    }
  }

  const skillWeights: Record<string, number> = {};
  for (const [sk, df] of skillDocFreq.entries()) {
    skillWeights[sk] = Number(Math.log(Math.max(2, totalRoles) / (1 + df)).toFixed(3));
  }

  db.skillWeights = skillWeights;
  db.stats = { ...(db.stats || {}), enrichedRoles: totalRoles, uniqueSkillsIndexed: Object.keys(skillWeights).length };
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  console.log(`[koala:enrich] Enriched ${totalRoles} roles, computed IDF weights for ${Object.keys(skillWeights).length} skills.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
