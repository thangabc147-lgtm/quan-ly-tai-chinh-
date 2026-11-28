// Chạy 1 lần trước toàn bộ test: tạo lại schema test sạch từ db/schema.sql.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { TEST_SCHEMA, testDatabaseUrl } = require('./testDb');

module.exports = async () => {
  const client = new Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
    await client.query(`CREATE SCHEMA ${TEST_SCHEMA}`);
    const schemaSql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
    await client.query(schemaSql); // search_path = test_api nên mọi bảng được tạo trong schema test
  } finally {
    await client.end();
  }
};
