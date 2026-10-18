// Tìm bản ghi thuộc về đúng user. Luôn lọc theo user_id để user này không đụng được dữ liệu user khác.
const ALLOWED = new Set(['accounts', 'categories', 'budgets', 'saving_goals']);

async function findOwned(db, table, id, userId) {
  if (!ALLOWED.has(table)) throw new Error(`Bảng không hợp lệ: ${table}`);
  const { rows } = await db.query(`SELECT * FROM ${table} WHERE id = $1 AND user_id = $2`, [id, userId]);
  return rows[0] || null;
}

module.exports = { findOwned };
