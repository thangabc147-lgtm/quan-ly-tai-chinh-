const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { seedDefaultCategories } = require('../services/defaultCategories');
const mailer = require('../services/mailer');

const router = express.Router();

const registerSchema = z.object({
  email: z.string().email('Email không hợp lệ').max(255).transform((s) => s.toLowerCase()),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(100),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100),
});

const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ').transform((s) => s.toLowerCase()),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  new_password: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự').max(100),
}).refine((d) => d.current_password !== d.new_password, {
  message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  path: ['new_password'],
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Email không hợp lệ').transform((s) => s.toLowerCase()),
});

const resetPasswordSchema = z.object({
  email: z.string().email('Email không hợp lệ').transform((s) => s.toLowerCase()),
  code: z.string().trim().regex(/^\d{6}$/, 'Mã xác nhận gồm 6 chữ số'),
  new_password: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự').max(100),
});

// Quy tắc mã OTP đặt lại mật khẩu
const RESET_CODE_TTL_MIN = 15; // mã có hiệu lực 15 phút
const RESET_MAX_ATTEMPTS = 5; // nhập sai 5 lần thì mã bị hủy
const RESET_RESEND_SEC = 60; // phải chờ 60 giây mới được gửi mã mới

const FORGOT_MESSAGE = 'Nếu email đã được đăng ký, mã xác nhận đã được gửi tới hộp thư của bạn';
const INVALID_CODE_MESSAGE = 'Mã xác nhận không đúng hoặc đã hết hạn, vui lòng yêu cầu mã mới';

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function resetCodeMail(fullName, code) {
  const text = `Xin chào ${fullName},\n\n`
    + `Mã xác nhận đặt lại mật khẩu của bạn là: ${code}\n`
    + `Mã có hiệu lực trong ${RESET_CODE_TTL_MIN} phút và chỉ dùng được 1 lần.\n\n`
    + 'Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này - mật khẩu của bạn vẫn giữ nguyên.';
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">
<p>Xin chào ${escapeHtml(fullName)},</p>
<p>Mã xác nhận đặt lại mật khẩu của bạn là:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>Mã có hiệu lực trong ${RESET_CODE_TTL_MIN} phút và chỉ dùng được 1 lần.</p>
<p style="color:#666">Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này - mật khẩu của bạn vẫn giữ nguyên.</p>
</div>`;
  return { subject: `${code} là mã đặt lại mật khẩu của bạn`, text, html };
}

const signToken = (user) =>
  jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

// POST /api/auth/register
router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { email, password, full_name } = req.body;

  const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (exists.rowCount > 0) throw new AppError(409, 'Email đã được đăng ký');

  const passwordHash = await bcrypt.hash(password, 10); // không bao giờ lưu mật khẩu gốc

  const user = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO users(email, password_hash, full_name) VALUES ($1,$2,$3) RETURNING id, email, full_name',
      [email, passwordHash, full_name]
    );
    await seedDefaultCategories(client, rows[0].id);
    await client.query(
      "INSERT INTO accounts(user_id, name, type, initial_balance) VALUES ($1, 'Tiền mặt', 'cash', 0)",
      [rows[0].id]
    );
    return rows[0];
  });

  res.status(201).json({ token: signToken(user), user });
}));

// POST /api/auth/login
router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await db.query(
    'SELECT id, email, full_name, password_hash FROM users WHERE email = $1', [email]
  );
  const user = rows[0];
  // Cùng một thông báo cho cả "sai email" và "sai mật khẩu" để không lộ email nào đã tồn tại
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw new AppError(401, 'Email hoặc mật khẩu không đúng');

  delete user.password_hash;
  res.json({ token: signToken(user), user });
}));

// GET /api/auth/me
router.get('/me', auth, asyncHandler(async (req, res) => {
  const { rows } = await db.query('SELECT id, email, full_name FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw new AppError(404, 'Không tìm thấy người dùng');
  res.json(rows[0]);
}));

// PUT /api/auth/password -> đổi mật khẩu (phải nhập đúng mật khẩu hiện tại)
router.put('/password', auth, validate(changePasswordSchema), asyncHandler(async (req, res) => {
  const { current_password, new_password } = req.body;
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw new AppError(404, 'Không tìm thấy người dùng');

  // Trả 400 (không phải 401) để app không hiểu nhầm là phiên đăng nhập hết hạn rồi tự đăng xuất.
  if (!(await bcrypt.compare(current_password, rows[0].password_hash))) {
    throw new AppError(400, 'Mật khẩu hiện tại không đúng');
  }

  const passwordHash = await bcrypt.hash(new_password, 10);
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, req.user.id]);
  res.json({ message: 'Đổi mật khẩu thành công' });
}));

// POST /api/auth/forgot-password -> gửi mã OTP 6 số qua email để đặt lại mật khẩu
router.post('/forgot-password', validate(forgotPasswordSchema), asyncHandler(async (req, res) => {
  mailer.assertConfigured(); // kiểm tra TRƯỚC khi tra email để lỗi cấu hình không lộ email nào tồn tại

  const { rows } = await db.query('SELECT id, full_name FROM users WHERE email = $1', [req.body.email]);
  const user = rows[0];
  // Email không tồn tại vẫn trả cùng thông báo -> không dò được email nào đã đăng ký
  if (!user) return res.json({ message: FORGOT_MESSAGE });

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 10);

  // Tạo/thay mã mới, trừ khi vừa gửi mã trong vòng 60 giây (chống spam hộp thư người khác).
  const saved = await db.query(
    `INSERT INTO password_resets(user_id, code_hash, expires_at)
     VALUES ($1, $2, now() + make_interval(mins => $3))
     ON CONFLICT (user_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, created_at = now()
       WHERE password_resets.created_at < now() - make_interval(secs => $4)
     RETURNING user_id`,
    [user.id, codeHash, RESET_CODE_TTL_MIN, RESET_RESEND_SEC]
  );
  if (saved.rowCount === 0) return res.json({ message: FORGOT_MESSAGE });

  try {
    await mailer.sendMail({ to: req.body.email, ...resetCodeMail(user.full_name, code) });
  } catch (err) {
    // Gửi thất bại thì hủy mã để người dùng gửi lại được ngay, không phải chờ 60 giây
    await db.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);
    throw err;
  }
  res.json({ message: FORGOT_MESSAGE });
}));

// POST /api/auth/reset-password -> nhập mã OTP + mật khẩu mới
router.post('/reset-password', validate(resetPasswordSchema), asyncHandler(async (req, res) => {
  const { email, code, new_password } = req.body;

  // Tăng số lần thử NGAY trong câu UPDATE (nguyên tử) để gửi nhiều request song song
  // cũng không thử được quá RESET_MAX_ATTEMPTS lần.
  const { rows } = await db.query(
    `UPDATE password_resets pr SET attempts = pr.attempts + 1
     FROM users u
     WHERE u.id = pr.user_id AND u.email = $1 AND pr.expires_at > now() AND pr.attempts < $2
     RETURNING pr.user_id, pr.code_hash, pr.attempts`,
    [email, RESET_MAX_ATTEMPTS]
  );
  const reset = rows[0];
  if (!reset) throw new AppError(400, INVALID_CODE_MESSAGE);

  if (!(await bcrypt.compare(code, reset.code_hash))) {
    const left = RESET_MAX_ATTEMPTS - reset.attempts;
    if (left <= 0) {
      await db.query('DELETE FROM password_resets WHERE user_id = $1', [reset.user_id]);
      throw new AppError(400, 'Bạn đã nhập sai mã quá nhiều lần, vui lòng yêu cầu mã mới');
    }
    throw new AppError(400, `Mã xác nhận không đúng (còn ${left} lần thử)`);
  }

  const passwordHash = await bcrypt.hash(new_password, 10);
  await db.withTransaction(async (client) => {
    // DELETE ... RETURNING đảm bảo mỗi mã chỉ dùng được đúng 1 lần
    const used = await client.query('DELETE FROM password_resets WHERE user_id = $1 RETURNING 1', [reset.user_id]);
    if (used.rowCount === 0) throw new AppError(400, INVALID_CODE_MESSAGE);
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
  });
  res.json({ message: 'Đặt lại mật khẩu thành công, vui lòng đăng nhập bằng mật khẩu mới' });
}));

module.exports = router;
