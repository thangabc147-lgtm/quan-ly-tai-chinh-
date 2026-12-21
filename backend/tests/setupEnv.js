// Chạy trước mỗi file test, TRƯỚC khi app được require: đặt biến môi trường cho test.
const { testDatabaseUrl } = require('./testDb');

process.env.DATABASE_URL = testDatabaseUrl();
process.env.DB_SSL = 'false';
process.env.JWT_SECRET = 'jwt_secret_chi_dung_cho_test';
process.env.JWT_EXPIRES_IN = '1h';
process.env.APP_TZ = 'Asia/Ho_Chi_Minh';
// Test không bao giờ gọi Claude thật: file test quét hóa đơn tự mock SDK và tự đặt key giả.
delete process.env.ANTHROPIC_API_KEY;
// Test không bao giờ gửi email thật.
delete process.env.MAIL_SCRIPT_URL;
delete process.env.MAIL_SCRIPT_SECRET;
