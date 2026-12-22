CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('cash', 'bank', 'e_wallet', 'other')),
  opening_balance_minor INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance_minor >= 0),
  icon TEXT,
  color TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_accounts_user_active
  ON accounts(user_id, is_archived, sort_order, name);

ALTER TABLE ledger_entries ADD COLUMN account_id TEXT REFERENCES accounts(id);

-- Existing users receive one neutral account; historical entries remain intact.
INSERT INTO accounts (id, user_id, name, type, icon, color)
SELECT 'legacy-cash-' || id, id, '默认账户', 'cash', 'wallet', 'green'
FROM users;

UPDATE ledger_entries
SET account_id = (
  SELECT id FROM accounts WHERE accounts.user_id = ledger_entries.user_id AND accounts.name = '默认账户' LIMIT 1
)
WHERE account_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_entries_user_account
  ON ledger_entries(user_id, account_id, occurred_at DESC);
