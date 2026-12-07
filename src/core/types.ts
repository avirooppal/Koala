export type FactKind =
  | "education"
  | "company"
  | "skill"
  | "project"
  | "interest"
  | "location"
  | "open_role";

export interface Fact {
  id: string;
  kind: FactKind;
  value: string;
  source: string;
}

export interface UserProfile {
  name: string;
  email: string;
  targetRole: string;
  interests: string;
  offer: string;
  location: string;
  rawCvText: string;
}

export interface OpenRole {
  externalId: string;
  source: string;
  title: string;
  team: string;
  location: string;
  url: string;
  postedAt: string;
  firstSeen: string;
  lastSeen: string;
  status: "open" | "closed";
  snippet?: string;
  normalizedFamily?: string;
  experienceLevel?: "intern" | "entry" | "mid" | "senior" | "lead";
  extractedSkills?: string[];
  isRemote?: boolean;
}

export interface StaticFounder {
  id: string;
  name: string;
  role: string;
  roleType: string;
  bio: string;
  provenance: string;
  sourceUrl: string;
  retrievedAt: string;
  supportingSnippet: string;
  facts: Fact[];
  email: {
    address: string;
    status: "published" | "verified" | "likely" | "guessed" | "unknown";
    confidence: number;
    method: string;
    trace?: {
      mxValid: boolean;
      mxExchange: string | null;
      mailProvider: string;
      hasSpf: boolean;
      hasDmarc: boolean;
      gravatarMatch: string | null;
      observedPattern: string | null;
      observedSource: string | null;
      smtpProbe: string;
      candidates: Array<{
        address: string;
        pattern: string;
        status: string;
        confidence: number;
        signals: string[];
      }>;
    };
  };
}

export interface StaticStartup {
  id: string;
  name: string;
  domain: string;
  website: string;
  description: string;
  companyHook?: string;
  sector: string;
  stage: string;
  fundingPublic: string;
  city: string;
  techStack: string[];
  atsBoard?: { provider: string; boardId: string };
  openRoles?: OpenRole[];
  provenance: string;
  sourceUrl: string;
  retrievedAt: string;
  supportingSnippet: string;
  founders: StaticFounder[];
}

export interface DraftRecord {
  founderId: string;
  subject: string;
  body: string;
  usedFactIds: string[];
  unsupportedClaims: string[];
  bannedPhrases: string[];
  wordCount: number;
  updatedAt: string;
}

export type ResponseStatus =
  | "Not yet"
  | "Yes, replied"
  | "No reply"
  | "Meeting booked";

export interface HrCompany {
  id: string;
  name: string;
  domain: string;
  website: string;
  sector: string;
  city: string;
  foundedYear: string;
  description: string;
  contacts: Array<{
    id: string;
    name: string;
    title: string;
    email: string;
    status: string;
  }>;
}

export interface KoalaLocalState {
  step: number; // 1..6
  profile: UserProfile;
  facts: Fact[];
  selectedFounderId: string;
  drafts: Record<string, DraftRecord>;
  tracker: Record<string, ResponseStatus>;
  hiddenIds?: string[];
  localHrUnmask?: Record<string, { name: string; email: string }>;
}
