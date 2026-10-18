const { Pool, types } = require('pg');

// pg mặc định trả BIGINT / NUMERIC / DATE dưới dạng chuỗi hoặc Date.
// Ép về dạng dễ dùng: số nguyên cho tiền, chuỗi 'YYYY-MM-DD' cho ngày.
types.setTypeParser(20, (v) => Number(v));    // BIGINT, COUNT
types.setTypeParser(1700, (v) => Number(v));  // NUMERIC (kết quả SUM)
types.setTypeParser(1082, (v) => v);          // DATE giữ nguyên chuỗi

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const query = (text, params) => pool.query(text, params);

// Chạy nhiều câu lệnh trong 1 transaction: lỗi ở đâu thì rollback tất cả.
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
