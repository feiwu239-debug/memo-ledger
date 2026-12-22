-- Keep budget categories attached to stable category IDs instead of mutable names.
ALTER TABLE budgets ADD COLUMN category_id TEXT REFERENCES categories(id);

UPDATE budgets
SET category_id = (
  SELECT c.id
  FROM categories c
  WHERE c.user_id = budgets.user_id
    AND c.name = budgets.category_name
    AND c.type = 'expense'
  LIMIT 1
)
WHERE category_name <> '';

CREATE INDEX IF NOT EXISTS idx_budgets_user_month_category
  ON budgets(user_id, month, category_id);
