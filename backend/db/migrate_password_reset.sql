-- Chạy 1 lần cho database đã tạo từ schema.sql cũ (vd Supabase -> SQL Editor):
-- thêm bảng lưu mã OTP cho chức năng "Quên mật khẩu".
CREATE TABLE IF NOT EXISTS password_resets (
  user_id    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
