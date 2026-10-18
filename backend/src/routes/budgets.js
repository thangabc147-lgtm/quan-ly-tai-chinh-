const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { idParam, monthStr, money } = require('../utils/schemas');
const { findOwned } = require('../utils/ownership');
const { calcBudgetStatus } = require('../services/budgetService');

const router = express.Router();

const currentMonth = () => new Date().toISOString().slice(0, 7);

const listQuery = z.object({ month: monthStr.default(currentMonth) });
const upsertSchema = z.object({
  category_id: z.number().int().positive(),
  month: monthStr,
  limit_amount: money,
});
const updateSchema = z.object({ limit_amount: money });

const SELECT_SQL = `
  SELECT b.id, b.category_id, c.name AS category_name, c.color AS category_color,
         to_char(b.month, 'YYYY-MM') AS month, b.limit_amount,
         COALESCE((
           SELECT SUM(t.amount) FROM transactions t
           WHERE t.user_id = b.user_id AND t.category_id = b.category_id AND t.type = 'expense'
             AND t.txn_date >= b.month AND t.txn_date < (b.month + INTERVAL '1 month')
         ), 0) AS spent
  FROM budgets b JOIN categories c ON c.id = b.category_id`;

const withStatus = (row) => ({ ...row, ...calcBudgetStatus(row.limit_amount, row.spent) });

// GET /api/budgets?month=2026-10  -> mỗi ngân sách kèm: spent, remaining, percent, status
router.get('/', validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `${SELECT_SQL} WHERE b.user_id = $1 AND b.month = $2::date ORDER BY c.name`,
    [req.user.id, `${req.query.month}-01`]
  );
  res.json(rows.map(withStatus));
}));

// POST: tạo mới hoặc cập nhật hạn mức nếu danh mục + tháng đã có ngân sách
router.post('/', validate(upsertSchema), asyncHandler(async (req, res) => {
  const { category_id, month, limit_amount } = req.body;
  const category = await findOwned(db, 'categories', category_id, req.user.id);
  if (!category) throw new AppError(404, 'Không tìm thấy danh mục');
  if (category.type !== 'expense') throw new AppError(400, 'Chỉ đặt ngân sách cho danh mục chi tiêu');

  const { rows } = await db.query(
    `INSERT INTO budgets(user_id, category_id, month, limit_amount) VALUES ($1,$2,$3::date,$4)
     ON CONFLICT (user_id, category_id, month) DO UPDATE SET limit_amount = EXCLUDED.limit_amount
     RETURNING id`,
    [req.user.id, category_id, `${month}-01`, limit_amount]
  );
  const result = await db.query(`${SELECT_SQL} WHERE b.id = $1`, [rows[0].id]);
  res.status(201).json(withStatus(result.rows[0]));
}));

router.put('/:id', validate(idParam, 'params'), validate(updateSchema), asyncHandler(async (req, res) => {
  const result = await db.query(
    'UPDATE budgets SET limit_amount=$1 WHERE id=$2 AND user_id=$3 RETURNING id',
    [req.body.limit_amount, req.params.id, req.user.id]
  );
  if (!result.rows[0]) throw new AppError(404, 'Không tìm thấy ngân sách');
  const { rows } = await db.query(`${SELECT_SQL} WHERE b.id = $1`, [req.params.id]);
  res.json(withStatus(rows[0]));
}));

router.delete('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const result = await db.query('DELETE FROM budgets WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  if (result.rowCount === 0) throw new AppError(404, 'Không tìm thấy ngân sách');
  res.status(204).end();
}));

module.exports = router;
