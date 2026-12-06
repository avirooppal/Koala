import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq } from "drizzle-orm";

export interface OllamaConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  embedModel: string;
}

export function getOllamaConfig(): OllamaConfig {
  let dbEnabled: boolean | null = null;
  let dbModel: string | null = null;
  try {
    const enabledRow = db
      .select()
      .from(settings)
      .where(eq(settings.key, "llmEnabled"))
      .get();
    if (enabledRow) dbEnabled = enabledRow.value === "true";
    const modelRow = db
      .select()
      .from(settings)
      .where(eq(settings.key, "ollamaModel"))
      .get();
    if (modelRow) dbModel = modelRow.value;
  } catch {
    // DB might not be initialized yet during tests
  }

  return {
    enabled:
      dbEnabled ?? process.env.KOALA_LLM_ENABLED !== "false",
    baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
    model: dbModel || process.env.OLLAMA_MODEL || "qwen2.5:3b",
    embedModel: process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text",
  };
}

export async function generateWithOllama(
  prompt: string,
  system?: string
): Promise<string | null> {
  const cfg = getOllamaConfig();
  if (!cfg.enabled) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${cfg.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        prompt,
        system,
        stream: false,
        options: { temperature: 0.2 },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return data.response?.trim() || null;
  } catch {
    return null;
  }
}

export async function embedWithOllama(text: string): Promise<number[] | null> {
  const cfg = getOllamaConfig();
  if (!cfg.enabled) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${cfg.baseUrl}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: cfg.embedModel,
        prompt: text,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { embedding?: number[] };
    return Array.isArray(data.embedding) ? data.embedding : null;
  } catch {
    return null;
  }
}
