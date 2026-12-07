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

const IDB_NAME = "koala_db_v1";
const IDB_STORE = "state";

function openKoalaIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function idbLoadState(): Promise<KoalaLocalState> {
  const db = await openKoalaIdb();
  if (!db) return loadLocalState();
  return new Promise((resolve) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get("app");
    req.onsuccess = () => {
      if (req.result) resolve({ ...DEFAULT_STATE, ...req.result });
      else resolve(loadLocalState());
    };
    req.onerror = () => resolve(loadLocalState());
  });
}

export async function idbSaveState(state: KoalaLocalState): Promise<void> {
  saveLocalState(state);
  const db = await openKoalaIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(state, "app");
  } catch {
    // ignore
  }
}

export async function idbClearState(): Promise<void> {
  clearLocalState();
  const db = await openKoalaIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete("app");
  } catch {
    // ignore
  }
}

export function buildGmailComposeUrl(to: string, subject: string, body: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildDirectMailtoLink(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
