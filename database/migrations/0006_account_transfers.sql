CREATE TABLE IF NOT EXISTS account_transfers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  from_account_id TEXT NOT NULL REFERENCES accounts(id),
  to_account_id TEXT NOT NULL REFERENCES accounts(id),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  note TEXT NOT NULL DEFAULT '',
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  CHECK (from_account_id <> to_account_id)
);

CREATE INDEX IF NOT EXISTS idx_transfers_user_occurred
  ON account_transfers(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_transfers_from_account
  ON account_transfers(user_id, from_account_id, deleted_at);

CREATE INDEX IF NOT EXISTS idx_transfers_to_account
  ON account_transfers(user_id, to_account_id, deleted_at);
