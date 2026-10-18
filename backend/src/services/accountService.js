const db = require('../config/db');

// Số dư = số dư ban đầu + (thu + tiền chuyển đến) - (chi + tiền chuyển đi)
const BALANCE_SQL = `
  SELECT a.id, a.name, a.type, a.initial_balance, a.created_at,
         a.initial_balance + COALESCE(SUM(
           CASE WHEN t.type IN ('income','transfer_in')  THEN t.amount
                WHEN t.type IN ('expense','transfer_out') THEN -t.amount
           END), 0) AS balance
  FROM accounts a
  LEFT JOIN transactions t ON t.account_id = a.id
  WHERE a.user_id = $1 AND ($2::int IS NULL OR a.id = $2)
  GROUP BY a.id
  ORDER BY a.id`;

async function listAccountsWithBalance(userId, accountId = null) {
  const { rows } = await db.query(BALANCE_SQL, [userId, accountId]);
  return rows;
}

module.exports = { listAccountsWithBalance };
