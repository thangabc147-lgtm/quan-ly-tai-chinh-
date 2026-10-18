const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { monthStr } = require('../utils/schemas');
const { listAccountsWithBalance } = require('../services/accountService');

const router = express.Router();

const currentMonth = () => new Date().toISOString().slice(0, 7);
const monthQuery = z.object({ month: monthStr.default(currentMonth) });
const categoryQuery = z.object({
  month: monthStr.default(currentMonth),
  type: z.enum(['income', 'expense']).default('expense'),
});
const yearQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).default(() => new Date().getFullYear()),
});

// Báo cáo thu/chi KHÔNG tính chuyển khoản (chuyển giữa ví của mình không phải thu hay chi).

// GET /api/reports/summary?month=2026-10 -> tổng thu, tổng chi, chênh lệch, tổng số dư các ví
router.get('/summary', validate(monthQuery, 'query'), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)  AS income,
            COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expense
     FROM transactions
     WHERE user_id = $1 AND txn_date >= $2::date AND txn_date < ($2::date + INTERVAL '1 month')`,
    [req.user.id, `${req.query.month}-01`]
  );
  const { income, expense } = rows[0];
  const accounts = await listAccountsWithBalance(req.user.id);
  const total_balance = accounts.reduce((sum, a) => sum + a.balance, 0);
  res.json({ month: req.query.month, income, expense, net: income - expense, total_balance });
}));

// GET /api/reports/by-category?month=2026-10&type=expense -> dùng cho biểu đồ tròn
router.get('/by-category', validate(categoryQuery, 'query'), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.id AS category_id, COALESCE(c.name, 'Chưa phân loại') AS name,
            COALESCE(c.color, '#9E9E9E') AS color, SUM(t.amount) AS total
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND t.type = $3
       AND t.txn_date >= $2::date AND t.txn_date < ($2::date + INTERVAL '1 month')
     GROUP BY c.id, c.name, c.color
     ORDER BY total DESC`,
    [req.user.id, `${req.query.month}-01`, req.query.type]
  );
  const grand = rows.reduce((s, r) => s + r.total, 0);
  res.json(rows.map((r) => ({ ...r, percent: grand ? Math.round((r.total / grand) * 100) : 0 })));
}));

// GET /api/reports/cashflow?year=2026 -> thu/chi từng tháng trong năm (đủ 12 tháng), dùng cho biểu đồ cột
router.get('/cashflow', validate(yearQuery, 'query'), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT to_char(m, 'YYYY-MM') AS month,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)  AS income,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0) AS expense
     FROM generate_series(make_date($2::int, 1, 1)::timestamp, make_date($2::int, 12, 1)::timestamp, interval '1 month') m
     LEFT JOIN transactions t
       ON t.user_id = $1 AND date_trunc('month', t.txn_date::timestamp) = m
     GROUP BY m ORDER BY m`,
    [req.user.id, req.query.year]
  );
  res.json(rows.map((r) => ({ ...r, net: r.income - r.expense })));
}));

module.exports = router;
