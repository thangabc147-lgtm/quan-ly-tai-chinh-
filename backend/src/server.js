require('dotenv').config();
const app = require('./app');

if (!process.env.JWT_SECRET || !process.env.DATABASE_URL) {
  console.error('Thiếu JWT_SECRET hoặc DATABASE_URL trong file .env');
  process.exit(1);
}

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API đang chạy tại http://localhost:${port}`));
