import dns from "node:dns/promises";
import { EmailStatus } from "@/lib/schemas";

export interface EmailCandidateResult {
  address: string;
  status: EmailStatus;
  confidence: number;
  method: string;
  mxValid: boolean;
  catchAll: boolean;
}

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function isValidEmailSyntax(email: string): boolean {
  return EMAIL_REGEX.test(email.toLowerCase().trim());
}

/**
 * Generate standard founder email permutations from full name + company domain.
 * Ordered from highest prior probability in Indian startups to lowest.
 */
export function generateEmailPatterns(
  fullName: string,
  domain: string
): string[] {
  const cleanDomain = domain
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .trim();

  if (!cleanDomain || !cleanDomain.includes(".")) return [];

  const parts = fullName
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return [];
  const first = parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1] : "";

  const candidates = new Set<string>();
  candidates.add(`${first}@${cleanDomain}`);
  if (last) {
    candidates.add(`${first}.${last}@${cleanDomain}`);
    candidates.add(`${first}${last}@${cleanDomain}`);
    candidates.add(`${first[0]}${last}@${cleanDomain}`);
    candidates.add(`${first}_${last}@${cleanDomain}`);
  }

  return Array.from(candidates).filter(isValidEmailSyntax);
}

export async function checkMxRecord(domain: string): Promise<{
  mxValid: boolean;
  exchange: string | null;
}> {
  try {
    const records = await dns.resolveMx(domain);
    if (!records || records.length === 0) {
      return { mxValid: false, exchange: null };
    }
    const sorted = [...records].sort((a, b) => a.priority - b.priority);
    return { mxValid: true, exchange: sorted[0].exchange };
  } catch {
    return { mxValid: false, exchange: null };
  }
}

/**
 * Honest verification pipeline:
 * 1. If a public source email is already known, mark verified (95%).
 * 2. Otherwise generate patterns, check MX via Node dns.resolveMx.
 * 3. If MX is valid: top pattern (first@domain) is `likely` (68%), others `guessed` (40%).
 * 4. If MX is invalid/unreachable: `unknown` (15%).
 */
export async function findFounderEmail(input: {
  name: string;
  domain: string;
  publicEmail?: string;
  skipDns?: boolean;
}): Promise<EmailCandidateResult[]> {
  if (input.publicEmail && isValidEmailSyntax(input.publicEmail)) {
    return [
      {
        address: input.publicEmail.toLowerCase().trim(),
        status: "verified",
        confidence: 95,
        method: "public_source",
        mxValid: true,
        catchAll: false,
      },
    ];
  }

  const patterns = generateEmailPatterns(input.name, input.domain);
  if (patterns.length === 0) return [];

  const cleanDomain = input.domain
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .trim();

  const mx = input.skipDns
    ? { mxValid: true, exchange: "mx.simulated" }
    : await checkMxRecord(cleanDomain);

  return patterns.map((address, idx) => {
    if (!mx.mxValid) {
      return {
        address,
        status: "unknown",
        confidence: 15,
        method: "syntax_only",
        mxValid: false,
        catchAll: false,
      };
    }
    if (idx === 0) {
      return {
        address,
        status: "likely",
        confidence: 68,
        method: "mx_pattern",
        mxValid: true,
        catchAll: false,
      };
    }
    return {
      address,
      status: "guessed",
      confidence: Math.max(25, 50 - idx * 8),
      method: "mx_pattern",
      mxValid: true,
      catchAll: false,
    };
  });
}
