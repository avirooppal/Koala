import { generateWithOllama } from "@/lib/ollama";
import { Fact, ReasonChip } from "@/lib/schemas";

export interface ComposeInput {
  userName: string;
  targetRole: string;
  userFacts: Fact[];
  founderName: string;
  founderRole: string;
  startupName: string;
  startupDescription: string;
  reasons: ReasonChip[];
}

export interface ComposeOutput {
  subject: string;
  body: string;
  usedFactIds: string[];
  unsupportedClaims: string[];
  wordCount: number;
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Validates that sentences making factual claims map to at least one known userFact or reason.
 * Flags sentences with numbers/metrics/organizations that aren't backed by any fact.
 */
export function validateDraftClaims(
  body: string,
  userFacts: Fact[],
  startupName: string,
  founderName: string
): { usedFactIds: string[]; unsupportedClaims: string[]; wordCount: number } {
  const usedFactIds = new Set<string>();
  const unsupportedClaims: string[] = [];

  const sentences = body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const factTokens = userFacts.map((f) => ({
    id: f.id,
    tokens: f.value
      .toLowerCase()
      .split(/[\s,./()-]+/)
      .filter((t) => t.length > 2),
  }));

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    let matched = false;

    for (const ft of factTokens) {
      if (ft.tokens.some((tok) => lower.includes(tok))) {
        usedFactIds.add(ft.id);
        matched = true;
      }
    }

    // Generic greeting/ask sentences or startup/founder mentions are fine
    const isGreetingOrAsk =
      lower.startsWith("hi ") ||
      lower.startsWith("hello") ||
      lower.includes("15-min") ||
      lower.includes("chat") ||
      lower.includes("call") ||
      lower.includes("best,") ||
      lower.includes("thanks") ||
      lower.includes(startupName.toLowerCase()) ||
      lower.includes(founderName.toLowerCase().split(" ")[0]);

    // Flag if sentence makes a specific claim (e.g., "worked at", "built", "studied", "%", "years") without matching a fact
    const looksLikeClaim =
      /\b(worked|interned|built|studied|graduated|scaled|led|raised|years|million|%)\b/i.test(
        sentence
      );

    if (looksLikeClaim && !matched && !isGreetingOrAsk) {
      unsupportedClaims.push(sentence);
    }
  }

  return {
    usedFactIds: Array.from(usedFactIds),
    unsupportedClaims,
    wordCount: countWords(body),
  };
}

export function composeDeterministicDraft(input: ComposeInput): ComposeOutput {
  const firstName = input.founderName.split(" ")[0];
  const eduReason = input.reasons.find((r) => r.kind === "education");
  const skillFacts = input.userFacts.filter((f) => f.kind === "skill").slice(0, 3);
  const projectFact = input.userFacts.find((f) => f.kind === "project");

  const opener = eduReason
    ? `Hi ${firstName}, fellow ${eduReason.label.replace("Both from ", "")} alum here.`
    : `Hi ${firstName},`;

  const companyLine = `I've been following ${input.startupName} — ${input.startupDescription.split(".")[0].toLowerCase()}.`;

  const skillsLine =
    skillFacts.length > 0
      ? `I'm a ${input.targetRole || "software engineer"} working with ${skillFacts.map((s) => s.value).join(", ")}${projectFact ? ` (${projectFact.value})` : ""}.`
      : `I'm exploring ${input.targetRole || "early-stage"} roles and would love to contribute.`;

  const askLine = `Would you be open to a quick 15-min chat this week?`;
  const signOff = `Best,\n${input.userName}`;

  const body = `${opener} ${companyLine}\n\n${skillsLine}\n\n${askLine}\n\n${signOff}`;
  const subject = eduReason
    ? `${eduReason.label.replace("Both from ", "")} alum — ${input.targetRole || "role"} at ${input.startupName}`
    : `${input.targetRole || "Reaching out"} — ${input.startupName}`;

  const validation = validateDraftClaims(
    body,
    input.userFacts,
    input.startupName,
    input.founderName
  );

  return {
    subject,
    body,
    ...validation,
  };
}

export async function composeEmailDraft(
  input: ComposeInput
): Promise<ComposeOutput> {
  const factsText = input.userFacts
    .map((f) => `- [${f.kind}] ${f.value}`)
    .join("\n");
  const reasonsText = input.reasons.map((r) => `- ${r.label}`).join("\n");

  const prompt = `Write a short cold email (strictly <= 110 words) from ${input.userName} to ${input.founderName} (${input.founderRole} at ${input.startupName}).
Startup: ${input.startupDescription}
Target role: ${input.targetRole || "Software Engineer"}
Shared context:
${reasonsText}
Verified user facts (DO NOT invent any other facts):
${factsText}

Return ONLY JSON: {"subject": "...", "body": "..."}`;

  const llmRes = await generateWithOllama(prompt);
  if (llmRes) {
    try {
      const match = llmRes.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as {
          subject?: string;
          body?: string;
        };
        if (parsed.subject && parsed.body) {
          const validation = validateDraftClaims(
            parsed.body,
            input.userFacts,
            input.startupName,
            input.founderName
          );
          if (validation.wordCount <= 135) {
            return {
              subject: parsed.subject.trim(),
              body: parsed.body.trim(),
              ...validation,
            };
          }
        }
      }
    } catch {
      // Fallback to deterministic template
    }
  }

  return composeDeterministicDraft(input);
}
