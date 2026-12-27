CREATE TABLE IF NOT EXISTS waitlist (
  email TEXT PRIMARY KEY,
  plan TEXT NOT NULL CHECK (plan IN ('basic', 'premium', 'both')),
  lang TEXT NOT NULL DEFAULT 'id' CHECK (lang IN ('id', 'en')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
