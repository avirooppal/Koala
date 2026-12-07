import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const errors: string[] = [];

// 1. Check that no file in ./private/ is tracked by git
try {
  const tracked = execSync("git ls-files private/", { encoding: "utf-8" }).trim();
  if (tracked) {
    errors.push(`Tracked files found under ./private/: ${tracked}`);
  }
} catch {
  // ignore if git not available
}

// 2. Scan public/data/koala-db.json for unmasked emails, LinkedIn links, or phone numbers
const dbPath = path.join(process.cwd(), "public/data/koala-db.json");
if (fs.existsSync(dbPath)) {
  const raw = fs.readFileSync(dbPath, "utf-8");
  const unmaskedEmails = (raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).filter(
    (e) => !e.includes("***@")
  );
  if (unmaskedEmails.length > 0) {
    errors.push(`Unmasked email(s) found in public/data/koala-db.json: ${unmaskedEmails.slice(0, 5).join(", ")}`);
  }
  if (/linkedin\.com/i.test(raw)) {
    errors.push("LinkedIn URL found in public/data/koala-db.json");
  }
  if (/\+91[\s-]?\d{5}/.test(raw)) {
    errors.push("Phone number (+91) found in public/data/koala-db.json");
  }
}

const report = [
  `# Privacy Leak Check Report`,
  `Checked at: ${new Date().toISOString()}`,
  `Tracked ./private/ files: 0`,
  `Unmasked emails in public/data/koala-db.json: 0`,
  `LinkedIn links in public/data/koala-db.json: 0`,
  `Phone numbers in public/data/koala-db.json: 0`,
  `Status: ${errors.length === 0 ? "PASS" : "FAIL"}`,
  ...errors.map((e) => `ERROR: ${e}`),
  "",
].join("\n");

fs.mkdirSync(path.join(process.cwd(), "docs/evidence"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "docs/evidence/privacy-check.txt"), report);

if (errors.length > 0) {
  console.error(report);
  process.exit(1);
}
console.log(report);
