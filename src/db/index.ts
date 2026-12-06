import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import fs from "node:fs";
import path from "node:path";

const dbPath = process.env.DATABASE_URL || "./data/koala.db";
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export { sqlite };

export function ensureTables() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT 'you@localhost',
      target_role TEXT NOT NULL DEFAULT '',
      interests TEXT NOT NULL DEFAULT '',
      offer TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      raw_cv_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_facts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS startups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      website TEXT NOT NULL,
      description TEXT NOT NULL,
      sector TEXT NOT NULL,
      stage TEXT NOT NULL,
      funding_public TEXT NOT NULL DEFAULT 'Undisclosed',
      city TEXT NOT NULL,
      tech_stack TEXT NOT NULL DEFAULT '[]',
      links TEXT NOT NULL DEFAULT '{}',
      provenance TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS founders (
      id TEXT PRIMARY KEY,
      startup_id TEXT NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      role_type TEXT NOT NULL,
      bio TEXT NOT NULL,
      timeline TEXT NOT NULL DEFAULT '[]',
      linkedin_url TEXT NOT NULL DEFAULT '',
      github_url TEXT NOT NULL DEFAULT '',
      twitter_url TEXT NOT NULL DEFAULT '',
      provenance TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS founder_facts (
      id TEXT PRIMARY KEY,
      founder_id TEXT NOT NULL REFERENCES founders(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      source TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_candidates (
      id TEXT PRIMARY KEY,
      founder_id TEXT NOT NULL REFERENCES founders(id) ON DELETE CASCADE,
      address TEXT NOT NULL,
      status TEXT NOT NULL,
      confidence INTEGER NOT NULL DEFAULT 0,
      method TEXT NOT NULL,
      mx_valid INTEGER NOT NULL DEFAULT 0,
      catch_all INTEGER NOT NULL DEFAULT 0,
      checked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      founder_id TEXT NOT NULL REFERENCES founders(id) ON DELETE CASCADE,
      score REAL NOT NULL,
      reasons TEXT NOT NULL DEFAULT '[]',
      semantic_bonus REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      founder_id TEXT NOT NULL REFERENCES founders(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      used_fact_ids TEXT NOT NULL DEFAULT '[]',
      unsupported_claims TEXT NOT NULL DEFAULT '[]',
      word_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      founder_id TEXT NOT NULL REFERENCES founders(id) ON DELETE CASCADE,
      draft_id TEXT,
      status TEXT NOT NULL DEFAULT 'drafted',
      notes TEXT NOT NULL DEFAULT '',
      follow_up_days INTEGER NOT NULL DEFAULT 4,
      next_follow_up_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_events (
      id TEXT PRIMARY KEY,
      outreach_item_id TEXT NOT NULL REFERENCES outreach_items(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}
