-- ============================================================
-- Schema CSDL: Ứng dụng quản lý tài chính cá nhân (PostgreSQL)
-- Quy ước: số tiền lưu bằng BIGINT (đơn vị đồng), không dùng float.
-- ============================================================

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ví / tài khoản. Số dư hiện tại được TÍNH từ initial_balance + giao dịch.
CREATE TABLE accounts (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL,
  type            VARCHAR(20) NOT NULL DEFAULT 'cash'
                  CHECK (type IN ('cash','bank','ewallet','other')),
  initial_balance BIGINT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       VARCHAR(100) NOT NULL,
  type       VARCHAR(10) NOT NULL CHECK (type IN ('income','expense')),
  color      VARCHAR(9)  NOT NULL DEFAULT '#607D8B',
  icon       VARCHAR(50) NOT NULL DEFAULT 'category',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name, type)
);

-- Giao dịch. Chuyển khoản = 2 dòng (transfer_out + transfer_in) cùng transfer_group_id.
CREATE TABLE transactions (
  id                SERIAL PRIMARY KEY,
  user_id           INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id        INT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id       INT REFERENCES categories(id) ON DELETE SET NULL,
  type              VARCHAR(12) NOT NULL
                    CHECK (type IN ('income','expense','transfer_in','transfer_out')),
  amount            BIGINT NOT NULL CHECK (amount > 0),
  txn_date          DATE NOT NULL,
  note              VARCHAR(500),
  transfer_group_id UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_txn_user_date ON transactions(user_id, txn_date DESC);
CREATE INDEX idx_txn_account   ON transactions(account_id);
CREATE INDEX idx_txn_category  ON transactions(category_id);
CREATE INDEX idx_txn_group     ON transactions(transfer_group_id);

-- Ngân sách theo danh mục chi, theo tháng (month luôn là ngày 01).
CREATE TABLE budgets (
  id           SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id  INT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  month        DATE NOT NULL,
  limit_amount BIGINT NOT NULL CHECK (limit_amount > 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, category_id, month)
);

-- Mục tiêu tiết kiệm.
CREATE TABLE saving_goals (
  id            SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          VARCHAR(100) NOT NULL,
  target_amount BIGINT NOT NULL CHECK (target_amount > 0),
  deadline      DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Các lần góp (amount > 0) hoặc rút (amount < 0) của mục tiêu.
-- Mỗi lần góp/rút đi kèm 1 giao dịch ví (transfer_out khi góp, transfer_in khi rút) qua transaction_id.
-- Xóa giao dịch ví đó thì lần góp/rút cũng bị xóa theo.
CREATE TABLE goal_contributions (
  id                SERIAL PRIMARY KEY,
  goal_id           INT NOT NULL REFERENCES saving_goals(id) ON DELETE CASCADE,
  amount            BIGINT NOT NULL CHECK (amount <> 0),
  contribution_date DATE NOT NULL DEFAULT CURRENT_DATE,
  note              VARCHAR(500),
  transaction_id    INT REFERENCES transactions(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_contrib_goal ON goal_contributions(goal_id);
CREATE INDEX idx_contrib_txn  ON goal_contributions(transaction_id);

-- Mã OTP đặt lại mật khẩu (chức năng "Quên mật khẩu"). Mỗi người dùng tối đa 1 mã đang hiệu lực.
-- Chỉ lưu bản BĂM của mã; mã bị xóa ngay khi dùng xong, hết hạn hoặc nhập sai quá số lần cho phép.
CREATE TABLE password_resets (
  user_id    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
