import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().default("you@localhost"),
  targetRole: text("target_role").notNull().default(""),
  interests: text("interests").notNull().default(""),
  offer: text("offer").notNull().default(""),
  location: text("location").notNull().default(""),
  rawCvText: text("raw_cv_text").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const userFacts = sqliteTable("user_facts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // education | company | skill | project | interest | location
  value: text("value").notNull(),
  source: text("source").notNull(), // e.g. "CV line 3" or "form:targetRole"
  createdAt: text("created_at").notNull(),
});

export const startups = sqliteTable("startups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  website: text("website").notNull(),
  description: text("description").notNull(),
  sector: text("sector").notNull(), // Fintech | SaaS | AI/ML | DevTools | Consumer | HealthTech | Climate | EdTech | Logistics
  stage: text("stage").notNull(), // Pre-Seed | Seed | Series A | Series B | Growth
  fundingPublic: text("funding_public").notNull().default("Undisclosed"),
  city: text("city").notNull(), // Bengaluru | Mumbai | Delhi NCR | Hyderabad | Pune | Chennai | Remote
  techStack: text("tech_stack").notNull().default("[]"), // JSON string[]
  links: text("links").notNull().default("{}"), // JSON { github?, linkedin?, careers? }
  provenance: text("provenance").notNull(),
  createdAt: text("created_at").notNull(),
});

export const founders = sqliteTable("founders", {
  id: text("id").primaryKey(),
  startupId: text("startup_id")
    .notNull()
    .references(() => startups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role").notNull(),
  roleType: text("role_type").notNull(), // founder | cto | engineering | product | growth
  bio: text("bio").notNull(),
  timeline: text("timeline").notNull().default("[]"), // JSON array of { period, title, org }
  linkedinUrl: text("linkedin_url").notNull().default(""),
  githubUrl: text("github_url").notNull().default(""),
  twitterUrl: text("twitter_url").notNull().default(""),
  provenance: text("provenance").notNull(),
  createdAt: text("created_at").notNull(),
});

export const founderFacts = sqliteTable("founder_facts", {
  id: text("id").primaryKey(),
  founderId: text("founder_id")
    .notNull()
    .references(() => founders.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // education | company | skill | interest | location
  value: text("value").notNull(),
  source: text("source").notNull(),
});

export const emailCandidates = sqliteTable("email_candidates", {
  id: text("id").primaryKey(),
  founderId: text("founder_id")
    .notNull()
    .references(() => founders.id, { onDelete: "cascade" }),
  address: text("address").notNull(),
  status: text("status").notNull(), // verified | likely | guessed | unknown
  confidence: integer("confidence").notNull().default(0),
  method: text("method").notNull(), // public_source | mx_pattern | mx_catchall | syntax_only
  mxValid: integer("mx_valid", { mode: "boolean" }).notNull().default(false),
  catchAll: integer("catch_all", { mode: "boolean" }).notNull().default(false),
  checkedAt: text("checked_at").notNull(),
});

export const matches = sqliteTable("matches", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  founderId: text("founder_id")
    .notNull()
    .references(() => founders.id, { onDelete: "cascade" }),
  score: real("score").notNull(),
  reasons: text("reasons").notNull().default("[]"), // JSON ReasonChip[]
  semanticBonus: real("semantic_bonus").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const drafts = sqliteTable("drafts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  founderId: text("founder_id")
    .notNull()
    .references(() => founders.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  usedFactIds: text("used_fact_ids").notNull().default("[]"), // JSON string[]
  unsupportedClaims: text("unsupported_claims").notNull().default("[]"), // JSON string[]
  wordCount: integer("word_count").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const outreachItems = sqliteTable("outreach_items", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  founderId: text("founder_id")
    .notNull()
    .references(() => founders.id, { onDelete: "cascade" }),
  draftId: text("draft_id"),
  status: text("status").notNull().default("drafted"), // drafted | test_sent | marked_sent | replied | call_booked | closed
  notes: text("notes").notNull().default(""),
  followUpDays: integer("follow_up_days").notNull().default(4),
  nextFollowUpAt: text("next_follow_up_at").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
});

export const outreachEvents = sqliteTable("outreach_events", {
  id: text("id").primaryKey(),
  outreachItemId: text("outreach_item_id")
    .notNull()
    .references(() => outreachItems.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(), // created | status_changed | note_updated | test_sent
  payload: text("payload").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
