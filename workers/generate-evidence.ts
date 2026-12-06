import { db } from "../src/db";
import { startups, founders, founderFacts } from "../src/db/schema";
import { count } from "drizzle-orm";
import { validateDraftClaims } from "../src/modules/composer";
import fs from "node:fs";

const sCount = db.select({ c: count() }).from(startups).get()?.c;
const fCount = db.select({ c: count() }).from(founders).get()?.c;
const ffCount = db.select({ c: count() }).from(founderFacts).get()?.c;
const sample = db.select().from(startups).limit(10).all();

let dbOut = `Startups: ${sCount}\nFounders: ${fCount}\nFounderFacts: ${ffCount}\n\nSample 10:\n`;
for (const s of sample) {
  dbOut += `- ${s.name} (${s.domain}) | ${s.provenance}\n`;
}
fs.writeFileSync("docs/evidence/db-counts-and-sample.txt", dbOut);

const adversarial = [
  "I scaled payments by 300% at Stripe.",
  "I studied at Stanford University.",
  "I worked at Google for 5 years.",
  "I raised 10 million in seed funding.",
  "I built an autonomous drone at MIT.",
  "I graduated from Harvard Business School.",
  "I led a team of 40 engineers at Meta.",
  "I interned at Goldman Sachs in New York.",
  "I scaled Kubernetes clusters by 500%.",
  "I worked at OpenAI on GPT-4.",
];
const facts = [{ id: "u1", kind: "skill" as const, value: "Python", source: "CV" }];
let advOut = "Adversarial Drafts (10/10 must be flagged):\n";
let flagged = 0;
for (const text of adversarial) {
  const res = validateDraftClaims(text, facts, "Setu", "Sahil");
  if (res.unsupportedClaims.length > 0) flagged++;
  advOut += `${res.unsupportedClaims.length > 0 ? "[FLAGGED]" : "[MISSED]"} ${text}\n`;
}
advOut += `\nTotal flagged: ${flagged}/10\n`;
fs.writeFileSync("docs/evidence/adversarial-evals.txt", advOut);

console.log(`DB: ${sCount} startups, ${fCount} founders | Adversarial flagged: ${flagged}/10`);
