-- Apply to the existing ragad-ai D1 only; additive, no ledger contents changed.
CREATE TABLE IF NOT EXISTS ai_neuron_daily (
  day TEXT PRIMARY KEY,
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0)
);
