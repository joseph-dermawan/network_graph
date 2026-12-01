-- Cloudflare D1 Schema for Almanac Anki Spaced-Repetition Tracker
-- Deploy with: wrangler d1 execute almanac-db --file=./schema.sql

CREATE TABLE IF NOT EXISTS card_progress (
  card_id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  topic TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'new',          -- 'new' | 'learning' | 'review'
  ease_factor REAL NOT NULL DEFAULT 2.5,      -- SM-2 ease factor (min 1.3)
  interval_days REAL NOT NULL DEFAULT 0,      -- Current interval in days
  repetitions INTEGER NOT NULL DEFAULT 0,     -- Consecutive successful reviews
  lapses INTEGER NOT NULL DEFAULT 0,          -- Count of 'Again' ratings
  due_date TEXT NOT NULL,                     -- ISO timestamp (UTC)
  last_reviewed TEXT,                         -- ISO timestamp (UTC)
  updated_at TEXT NOT NULL                    -- ISO timestamp for conflict resolution
);

CREATE INDEX IF NOT EXISTS idx_card_progress_module ON card_progress(module);
CREATE INDEX IF NOT EXISTS idx_card_progress_due ON card_progress(due_date);

CREATE TABLE IF NOT EXISTS review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL,
  module TEXT NOT NULL,
  rating TEXT NOT NULL,                       -- 'again' | 'hard' | 'good' | 'easy'
  prev_interval REAL NOT NULL,
  new_interval REAL NOT NULL,
  reviewed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_review_logs_date ON review_logs(reviewed_at);
