-- Keep account emails and each user's category names unique.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
  ON users(lower(email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_user_name_type
  ON categories(user_id, name, type);

CREATE INDEX IF NOT EXISTS idx_entries_user_type_occurred
  ON ledger_entries(user_id, type, occurred_at DESC)
  WHERE deleted_at IS NULL;
