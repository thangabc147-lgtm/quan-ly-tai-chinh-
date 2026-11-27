const express = require('express');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { scanReceipt } = require('../services/receiptScanner');

const router = express.Router();

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // giới hạn của API cho mỗi ảnh

const scanSchema = z.object({
  image: z.string().min(1, 'Thiếu ảnh hóa đơn'), // base64, không kèm tiền tố "data:..."
});

// Mỗi lần quét tốn phí -> giới hạn theo người dùng: 20 lần / 10 phút
const scanLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user-${req.user.id}`,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Bạn quét quá nhiều lần, vui lòng đợi vài phút' },
});

// POST /api/receipts/scan  { image: "<base64>" }
// -> { amount, txn_date, merchant, note, category_id } (trường nào không đọc được thì null)
// Không lưu ảnh, không tạo giao dịch: app dùng kết quả để điền sẵn form.
router.post('/scan', scanLimiter, validate(scanSchema), asyncHandler(async (req, res) => {
  const image = Buffer.from(req.body.image, 'base64');
  if (image.length === 0) throw new AppError(400, 'Ảnh không hợp lệ');
  if (image.length > MAX_IMAGE_BYTES) throw new AppError(413, 'Ảnh quá lớn (tối đa 5 MB)');

  const { rows: categories } = await db.query(
    "SELECT id, name FROM categories WHERE user_id = $1 AND type = 'expense' ORDER BY name",
    [req.user.id]
  );

  res.json(await scanReceipt(image, categories));
}));

module.exports = router;
