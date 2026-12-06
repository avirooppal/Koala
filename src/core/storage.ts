import { KoalaLocalState } from "./types";

const STORAGE_KEY = "koala_browser_state_v1";

export const DEFAULT_STATE: KoalaLocalState = {
  step: 1,
  profile: {
    name: "",
    email: "",
    targetRole: "",
    interests: "",
    offer: "",
    location: "",
    rawCvText: "",
  },
  facts: [],
  selectedFounderId: "",
  drafts: {},
  tracker: {},
};

export function loadLocalState(): KoalaLocalState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveLocalState(state: KoalaLocalState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function clearLocalState(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function buildSelfMailtoLink(
  userEmail: string,
  subject: string,
  body: string
): string {
  // SAFETY: Always addressed to the user's own email, never to a founder.
  const to = encodeURIComponent(userEmail || "you@example.com");
  const sub = encodeURIComponent(`[KOALA DRAFT] ${subject}`);
  const b = encodeURIComponent(body);
  return `mailto:${to}?subject=${sub}&body=${b}`;
}

export function buildEmlContent(
  userEmail: string,
  subject: string,
  body: string
): string {
  return [
    `To: ${userEmail || "you@example.com"}`,
    `Subject: [KOALA DRAFT] ${subject}`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    body,
  ].join("\r\n");
}
