PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS max_chase_player_stats (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  best_score INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0,
  unlocked_stage INTEGER NOT NULL DEFAULT 1,
  runs INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS max_chase_runs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage INTEGER NOT NULL CHECK(stage BETWEEN 1 AND 20),
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  elapsed_seconds INTEGER,
  score INTEGER,
  coins INTEGER,
  completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1))
);

CREATE INDEX IF NOT EXISTS idx_max_chase_leaderboard
  ON max_chase_player_stats(best_score DESC, updated_at ASC);
CREATE INDEX IF NOT EXISTS idx_max_chase_runs_user_time
  ON max_chase_runs(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS max_chase_config (
  config_key TEXT PRIMARY KEY NOT NULL,
  config_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS max_chase_admin_audit (
  id TEXT PRIMARY KEY NOT NULL,
  admin_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  target_id TEXT,
  reason TEXT,
  before_json TEXT,
  after_json TEXT,
  created_at INTEGER NOT NULL
);
