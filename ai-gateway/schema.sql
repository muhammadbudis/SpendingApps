CREATE TABLE IF NOT EXISTS ai_wallets (
  uid TEXT PRIMARY KEY,
  coins INTEGER NOT NULL CHECK (coins >= 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_ledger (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  delta INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('grant', 'spend', 'refund', 'topup')),
  ref_id TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_ledger_uid_time ON ai_ledger (uid, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_daily_usage (
  day TEXT PRIMARY KEY,
  calls INTEGER NOT NULL DEFAULT 0
);

-- Apply to the existing ragad-ai D1 only; additive, no ledger contents changed.
CREATE TABLE IF NOT EXISTS ai_neuron_daily (
  day TEXT PRIMARY KEY,
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0)
);
