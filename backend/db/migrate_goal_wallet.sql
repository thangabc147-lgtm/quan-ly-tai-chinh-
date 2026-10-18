-- Chạy 1 lần cho database đã tạo từ schema.sql cũ:
-- liên kết mỗi lần góp/rút mục tiêu với giao dịch ví tương ứng.
ALTER TABLE goal_contributions
  ADD COLUMN IF NOT EXISTS transaction_id INT REFERENCES transactions(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_contrib_txn ON goal_contributions(transaction_id);
