const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { idParam, dateStr, money, todayStr } = require('../utils/schemas');
const { findOwned } = require('../utils/ownership');
const { listAccountsWithBalance } = require('../services/accountService');

const router = express.Router();

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên mục tiêu').max(100),
  target_amount: money,
  deadline: dateStr.nullish(),
});
const contributionSchema = z.object({
  account_id: z.number({ required_error: 'Vui lòng chọn ví' }).int().positive(),
  amount: z.number().int().refine((n) => n !== 0, 'Số tiền không được bằng 0'), // âm = rút bớt
  contribution_date: dateStr.default(todayStr),
  note: z.string().trim().max(500).nullish(),
});

const SELECT_SQL = `
  SELECT g.id, g.name, g.target_amount, g.deadline,
         COALESCE(SUM(c.amount), 0) AS current_amount
  FROM saving_goals g
  LEFT JOIN goal_contributions c ON c.goal_id = g.id
  WHERE g.user_id = $1 AND ($2::int IS NULL OR g.id = $2)
  GROUP BY g.id
  ORDER BY g.id`;

const withProgress = (g) => ({
  ...g,
  percent: Math.round((g.current_amount / g.target_amount) * 100),
  completed: g.current_amount >= g.target_amount,
});

const getGoals = async (userId, goalId = null) =>
  (await db.query(SELECT_SQL, [userId, goalId])).rows.map(withProgress);

router.get('/', asyncHandler(async (req, res) => res.json(await getGoals(req.user.id))));

router.post('/', validate(goalSchema), asyncHandler(async (req, res) => {
  const { name, target_amount, deadline } = req.body;
  const { rows } = await db.query(
    'INSERT INTO saving_goals(user_id, name, target_amount, deadline) VALUES ($1,$2,$3,$4) RETURNING id',
    [req.user.id, name, target_amount, deadline ?? null]
  );
  res.status(201).json((await getGoals(req.user.id, rows[0].id))[0]);
}));

router.put('/:id', validate(idParam, 'params'), validate(goalSchema), asyncHandler(async (req, res) => {
  const { name, target_amount, deadline } = req.body;
  const result = await db.query(
    'UPDATE saving_goals SET name=$1, target_amount=$2, deadline=$3 WHERE id=$4 AND user_id=$5 RETURNING id',
    [name, target_amount, deadline ?? null, req.params.id, req.user.id]
  );
  if (!result.rows[0]) throw new AppError(404, 'Không tìm thấy mục tiêu');
  res.json((await getGoals(req.user.id, req.params.id))[0]);
}));

// Xóa mục tiêu kèm các giao dịch ví của nó -> số tiền đã góp trở về ví.
router.delete('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  if (!(await findOwned(db, 'saving_goals', req.params.id, req.user.id))) throw new AppError(404, 'Không tìm thấy mục tiêu');
  await db.withTransaction(async (client) => {
    await client.query(
      `DELETE FROM transactions WHERE user_id = $2 AND id IN
         (SELECT transaction_id FROM goal_contributions WHERE goal_id = $1)`,
      [req.params.id, req.user.id]
    );
    await client.query('DELETE FROM saving_goals WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  });
  res.status(204).end();
}));

// GET /api/goals/:id/contributions
router.get('/:id/contributions', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  if (!(await findOwned(db, 'saving_goals', req.params.id, req.user.id))) throw new AppError(404, 'Không tìm thấy mục tiêu');
  const { rows } = await db.query(
    `SELECT id, amount, contribution_date, note FROM goal_contributions
     WHERE goal_id = $1 ORDER BY contribution_date DESC, id DESC`, [req.params.id]
  );
  res.json(rows);
}));

// POST /api/goals/:id/contributions  { account_id: 1, amount: 500000 }
// Góp (amount > 0): trừ tiền ví (transfer_out). Rút (amount < 0): cộng tiền về ví (transfer_in).
// Không cho góp quá số dư ví, không cho rút quá số đã góp.
router.post('/:id/contributions', validate(idParam, 'params'), validate(contributionSchema), asyncHandler(async (req, res) => {
  const goal = await findOwned(db, 'saving_goals', req.params.id, req.user.id);
  if (!goal) throw new AppError(404, 'Không tìm thấy mục tiêu');

  const { account_id, amount, contribution_date, note } = req.body;
  const [account] = await listAccountsWithBalance(req.user.id, account_id);
  if (!account) throw new AppError(404, 'Không tìm thấy ví');
  if (amount > 0 && account.balance < amount) throw new AppError(400, 'Số dư ví không đủ');

  const { current } = (await db.query(
    'SELECT COALESCE(SUM(amount),0) AS current FROM goal_contributions WHERE goal_id = $1', [req.params.id]
  )).rows[0];
  if (current + amount < 0) throw new AppError(400, 'Số tiền rút vượt quá số đã tiết kiệm');

  const txnNote = note ?? `${amount > 0 ? 'Góp vào' : 'Rút từ'} mục tiêu: ${goal.name}`;
  await db.withTransaction(async (client) => {
    const txn = await client.query(
      `INSERT INTO transactions(user_id, account_id, type, amount, txn_date, note)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [req.user.id, account_id, amount > 0 ? 'transfer_out' : 'transfer_in', Math.abs(amount), contribution_date, txnNote]
    );
    await client.query(
      'INSERT INTO goal_contributions(goal_id, amount, contribution_date, note, transaction_id) VALUES ($1,$2,$3,$4,$5)',
      [req.params.id, amount, contribution_date, note ?? null, txn.rows[0].id]
    );
  });
  res.status(201).json((await getGoals(req.user.id, req.params.id))[0]);
}));

module.exports = router;
