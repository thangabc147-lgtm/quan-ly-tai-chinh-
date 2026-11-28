// Cấu hình database cho test: dùng schema riêng "test_api" trong database local,
// tách biệt hoàn toàn với dữ liệu thật (schema "public").
require('dotenv').config({ quiet: true });

const TEST_SCHEMA = 'test_api';

function testDatabaseUrl() {
  const base = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!base) throw new Error('Thiếu DATABASE_URL (hoặc TEST_DATABASE_URL) trong backend/.env');
  if (base.includes(encodeURIComponent(`search_path=${TEST_SCHEMA}`))) return base; // đã cấu hình rồi

  // Rào chắn: không bao giờ chạy test (sẽ XÓA schema test) trên database ngoài máy local,
  // trừ khi chủ động chỉ định TEST_DATABASE_URL.
  const host = new URL(base).hostname;
  if (!process.env.TEST_DATABASE_URL && !['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error(`Từ chối chạy test trên database "${host}". Hãy đặt TEST_DATABASE_URL trỏ tới database local.`);
  }

  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}options=${encodeURIComponent(`-c search_path=${TEST_SCHEMA}`)}`;
}

module.exports = { TEST_SCHEMA, testDatabaseUrl };
