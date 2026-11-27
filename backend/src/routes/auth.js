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

module.exports = router;
