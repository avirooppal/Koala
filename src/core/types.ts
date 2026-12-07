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

export type ExpTier = "0-1 yr" | "1-3 yrs" | "3-5 yrs" | "5+ yrs";

export interface UserProfile {
  name: string;
  email: string;
  targetRole: string;
  interests: string;
  offer: string;
  location: string;
  rawCvText: string;
  expTier?: ExpTier;
  proofLink?: string;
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

export type PitchAngle = "role_sniper" | "project_proof" | "ultra_short";

export interface DraftRecord {
  founderId: string;
  contactName?: string;
  contactRole?: string;
  companyName?: string;
  domain?: string;
  email?: string;
  roleTitle?: string;
  roleUrl?: string;
  angle?: PitchAngle;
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
  | "Sent"
  | "Yes, replied"
  | "No reply"
  | "Meeting booked";

export interface OutreachEvent {
  type: string;
  at: string;
  note?: string;
}

export interface OutreachRecord {
  contactId: string;
  contactName: string;
  contactRole: string;
  companyName: string;
  domain: string;
  email: string;
  roleTitle: string;
  roleUrl: string;
  status: ResponseStatus;
  notes: string;
  draftedAt: string;
  sentAt?: string;
  events: OutreachEvent[];
}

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
  step: number; // 1..4 (1: Background, 2: Discover, 3: Email Studio, 4: Track)
  profile: UserProfile;
  facts: Fact[];
  selectedFounderId: string;
  shortlistIds: string[];
  drafts: Record<string, DraftRecord>;
  tracker: Record<string, ResponseStatus>;
  outreach: Record<string, OutreachRecord>;
  hiddenIds?: string[];
  localHrUnmask?: Record<string, { name: string; email: string }>;
}
