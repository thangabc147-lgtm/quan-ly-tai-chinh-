const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { idParam, dateStr, money } = require('../utils/schemas');
const { findOwned } = require('../utils/ownership');

const router = express.Router();

const txnSchema = z.object({
  account_id: z.number().int().positive(),
  category_id: z.number().int().positive(),
  type: z.enum(['income', 'expense']),
  amount: money,
  txn_date: dateStr,
  note: z.string().trim().max(500).nullish(),
});

const listQuery = z.object({
  from: dateStr.optional(),
  to: dateStr.optional(),
  account_id: z.coerce.number().int().positive().optional(),
  category_id: z.coerce.number().int().positive().optional(),
  type: z.enum(['income', 'expense', 'transfer_in', 'transfer_out']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Kiểm tra ví và danh mục có thuộc về user không, và danh mục khớp loại giao dịch.
async function assertRefs(userId, { account_id, category_id, type }) {
  if (!(await findOwned(db, 'accounts', account_id, userId))) throw new AppError(404, 'Không tìm thấy ví');
  const category = await findOwned(db, 'categories', category_id, userId);
  if (!category) throw new AppError(404, 'Không tìm thấy danh mục');
  if (category.type !== type) throw new AppError(400, 'Danh mục không khớp với loại giao dịch');
}

// GET /api/transactions?from=&to=&account_id=&category_id=&type=&page=&limit=
router.get('/', validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const { from, to, account_id, category_id, type, page, limit } = req.query;

  const conds = ['t.user_id = $1'];
  const params = [req.user.id];
  const add = (sql, value) => { params.push(value); conds.push(sql.replace('?', `$${params.length}`)); };

  if (from) add('t.txn_date >= ?', from);
  if (to) add('t.txn_date <= ?', to);
  if (account_id) add('t.account_id = ?', account_id);
  if (category_id) add('t.category_id = ?', category_id);
  if (type) add('t.type = ?', type);
  const where = conds.join(' AND ');

  const total = (await db.query(`SELECT COUNT(*) AS n FROM transactions t WHERE ${where}`, params)).rows[0].n;

  const { rows } = await db.query(
    `SELECT t.id, t.account_id, a.name AS account_name,
            t.category_id, c.name AS category_name, c.color AS category_color,
            c.icon AS category_icon, t.type, t.amount, t.txn_date, t.note, t.transfer_group_id
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${where}
     ORDER BY t.txn_date DESC, t.id DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );
  res.json({ data: rows, pagination: { page, limit, total } });
}));

router.post('/', validate(txnSchema), asyncHandler(async (req, res) => {
  await assertRefs(req.user.id, req.body);
  const { account_id, category_id, type, amount, txn_date, note } = req.body;
  const { rows } = await db.query(
    `INSERT INTO transactions(user_id, account_id, category_id, type, amount, txn_date, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, account_id, category_id, type, amount, txn_date, note`,
    [req.user.id, account_id, category_id, type, amount, txn_date, note ?? null]
  );
  res.status(201).json(rows[0]);
}));

// Chỉ sửa được giao dịch thu/chi. Chuyển khoản muốn đổi thì xóa rồi tạo lại.
router.put('/:id', validate(idParam, 'params'), validate(txnSchema), asyncHandler(async (req, res) => {
  const current = (await db.query(
    'SELECT type FROM transactions WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]
  )).rows[0];
  if (!current) throw new AppError(404, 'Không tìm thấy giao dịch');
  if (current.type.startsWith('transfer')) throw new AppError(400, 'Không sửa trực tiếp giao dịch chuyển khoản');

  await assertRefs(req.user.id, req.body);
  const { account_id, category_id, type, amount, txn_date, note } = req.body;
  const { rows } = await db.query(
    `UPDATE transactions SET account_id=$1, category_id=$2, type=$3, amount=$4, txn_date=$5, note=$6
     WHERE id=$7 AND user_id=$8
     RETURNING id, account_id, category_id, type, amount, txn_date, note`,
    [account_id, category_id, type, amount, txn_date, note ?? null, req.params.id, req.user.id]
  );
  res.json(rows[0]);
}));

// Xóa giao dịch chuyển khoản thì xóa cả 2 dòng cùng nhóm để số dư 2 ví không bị lệch.
router.delete('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const row = (await db.query(
    'SELECT transfer_group_id FROM transactions WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]
  )).rows[0];
  if (!row) throw new AppError(404, 'Không tìm thấy giao dịch');

  if (row.transfer_group_id) {
    await db.query('DELETE FROM transactions WHERE transfer_group_id=$1 AND user_id=$2', [row.transfer_group_id, req.user.id]);
  } else {
    await db.query('DELETE FROM transactions WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  }
  res.status(204).end();
}));

module.exports = router;
