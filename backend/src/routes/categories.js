const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { idParam } = require('../utils/schemas');

const router = express.Router();

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên danh mục').max(100),
  type: z.enum(['income', 'expense']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Màu phải có dạng #RRGGBB').default('#607D8B'),
  icon: z.string().trim().max(50).default('category'),
});
const listQuery = z.object({ type: z.enum(['income', 'expense']).optional() });

router.get('/', validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT id, name, type, color, icon FROM categories
     WHERE user_id = $1 AND ($2::text IS NULL OR type = $2) ORDER BY type, name`,
    [req.user.id, req.query.type || null]
  );
  res.json(rows);
}));

router.post('/', validate(categorySchema), asyncHandler(async (req, res) => {
  const { name, type, color, icon } = req.body;
  const { rows } = await db.query(
    'INSERT INTO categories(user_id, name, type, color, icon) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, type, color, icon',
    [req.user.id, name, type, color, icon]
  );
  res.status(201).json(rows[0]);
}));

router.put('/:id', validate(idParam, 'params'), validate(categorySchema), asyncHandler(async (req, res) => {
  const { name, type, color, icon } = req.body;

  const current = (await db.query(
    'SELECT type FROM categories WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]
  )).rows[0];
  if (!current) throw new AppError(404, 'Không tìm thấy danh mục');

  // Đổi chi <-> thu khi đã có giao dịch/ngân sách sẽ làm sai báo cáo (khoản chi nằm trong danh mục thu).
  if (current.type !== type) {
    const used = (await db.query(
      `SELECT EXISTS(SELECT 1 FROM transactions WHERE category_id=$1)
           OR EXISTS(SELECT 1 FROM budgets WHERE category_id=$1) AS used`,
      [req.params.id]
    )).rows[0].used;
    if (used) throw new AppError(400, 'Không thể đổi loại thu/chi của danh mục đã có giao dịch hoặc ngân sách');
  }

  const { rows } = await db.query(
    `UPDATE categories SET name=$1, type=$2, color=$3, icon=$4
     WHERE id=$5 AND user_id=$6 RETURNING id, name, type, color, icon`,
    [name, type, color, icon, req.params.id, req.user.id]
  );
  if (!rows[0]) throw new AppError(404, 'Không tìm thấy danh mục');
  res.json(rows[0]);
}));

// Xóa danh mục: giao dịch cũ giữ lại nhưng category_id thành NULL; ngân sách của danh mục bị xóa theo.
router.delete('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const result = await db.query('DELETE FROM categories WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  if (result.rowCount === 0) throw new AppError(404, 'Không tìm thấy danh mục');
  res.status(204).end();
}));

module.exports = router;
