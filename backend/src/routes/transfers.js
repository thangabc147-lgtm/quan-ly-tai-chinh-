const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { dateStr, money } = require('../utils/schemas');
const { findOwned } = require('../utils/ownership');

const router = express.Router();

const transferSchema = z.object({
  from_account_id: z.number().int().positive(),
  to_account_id: z.number().int().positive(),
  amount: money,
  txn_date: dateStr,
  note: z.string().trim().max(500).nullish(),
});

// POST /api/transfers  -> tạo 2 dòng giao dịch liên kết nhau trong 1 transaction DB
router.post('/', validate(transferSchema), asyncHandler(async (req, res) => {
  const { from_account_id, to_account_id, amount, txn_date, note } = req.body;
  if (from_account_id === to_account_id) throw new AppError(400, 'Ví nguồn và ví đích phải khác nhau');

  const from = await findOwned(db, 'accounts', from_account_id, req.user.id);
  const to = await findOwned(db, 'accounts', to_account_id, req.user.id);
  if (!from || !to) throw new AppError(404, 'Không tìm thấy ví');

  const groupId = crypto.randomUUID();
  await db.withTransaction(async (client) => {
    const sql = `INSERT INTO transactions(user_id, account_id, type, amount, txn_date, note, transfer_group_id)
                 VALUES ($1,$2,$3,$4,$5,$6,$7)`;
    await client.query(sql, [req.user.id, from_account_id, 'transfer_out', amount, txn_date, note ?? null, groupId]);
    await client.query(sql, [req.user.id, to_account_id, 'transfer_in', amount, txn_date, note ?? null, groupId]);
  });

  res.status(201).json({ transfer_group_id: groupId, from_account_id, to_account_id, amount, txn_date, note: note ?? null });
}));

module.exports = router;
