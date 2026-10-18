const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { idParam } = require('../utils/schemas');
const { findOwned } = require('../utils/ownership');
const { listAccountsWithBalance } = require('../services/accountService');

const router = express.Router();

const accountSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên ví').max(100),
  type: z.enum(['cash', 'bank', 'ewallet', 'other']).default('cash'),
  initial_balance: z.number().int('Số dư phải là số nguyên').default(0),
});

// GET /api/accounts  -> danh sách ví kèm số dư hiện tại
router.get('/', asyncHandler(async (req, res) => {
  res.json(await listAccountsWithBalance(req.user.id));
}));

router.get('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const [account] = await listAccountsWithBalance(req.user.id, req.params.id);
  if (!account) throw new AppError(404, 'Không tìm thấy ví');
  res.json(account);
}));

router.post('/', validate(accountSchema), asyncHandler(async (req, res) => {
  const { name, type, initial_balance } = req.body;
  const { rows } = await db.query(
    'INSERT INTO accounts(user_id, name, type, initial_balance) VALUES ($1,$2,$3,$4) RETURNING id',
    [req.user.id, name, type, initial_balance]
  );
  const [account] = await listAccountsWithBalance(req.user.id, rows[0].id);
  res.status(201).json(account);
}));

router.put('/:id', validate(idParam, 'params'), validate(accountSchema), asyncHandler(async (req, res) => {
  if (!(await findOwned(db, 'accounts', req.params.id, req.user.id))) throw new AppError(404, 'Không tìm thấy ví');
  const { name, type, initial_balance } = req.body;
  await db.query(
    'UPDATE accounts SET name=$1, type=$2, initial_balance=$3 WHERE id=$4 AND user_id=$5',
    [name, type, initial_balance, req.params.id, req.user.id]
  );
  const [account] = await listAccountsWithBalance(req.user.id, req.params.id);
  res.json(account);
}));

// Ví đã có giao dịch thì không xóa được (khóa ngoại RESTRICT -> errorHandler trả 409)
router.delete('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const result = await db.query('DELETE FROM accounts WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  if (result.rowCount === 0) throw new AppError(404, 'Không tìm thấy ví');
  res.status(204).end();
}));

module.exports = router;
