const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const auth = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');
const db = require('./config/db');

// Bản web của app Flutter (tạo bằng `npm run build:web`), được phục vụ cùng địa chỉ với API.
const WEB_DIR = path.join(__dirname, '..', 'public');

const app = express();

// Trên Render/Heroku... request đi qua 1 proxy: tin header X-Forwarded-For của proxy đó
// để lấy đúng IP người dùng (nếu không, giới hạn đăng nhập sai sẽ tính chung cho mọi người).
app.set('trust proxy', 1);

// Header bảo mật HTTP chuẩn. Tắt Content-Security-Policy mặc định vì nó chặn
// các script/WebAssembly mà Flutter web cần để chạy.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());

// Quét hóa đơn nhận ảnh base64 nên cần giới hạn body lớn hơn; phải đặt TRƯỚC express.json() chung (100 KB).
app.use('/api/receipts', express.json({ limit: '8mb' }), auth, require('./routes/receipts'));

app.use(express.json());

// Chống dò mật khẩu: mỗi IP tối đa 10 lần thử SAI trong 15 phút (lần đúng không bị tính).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Bạn thử quá nhiều lần, vui lòng đợi 15 phút rồi thử lại' },
});

// Gửi mã quên mật khẩu: mỗi IP tối đa 5 yêu cầu trong 15 phút (tính cả lần thành công)
// để không bị lợi dụng gửi email hàng loạt.
const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Bạn yêu cầu gửi mã quá nhiều lần, vui lòng đợi 15 phút rồi thử lại' },
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Kiểm tra cả kết nối database. Được GitHub Actions gọi định kỳ (.github/workflows/keep-alive.yml)
// để Supabase gói miễn phí không tự tạm dừng project khi lâu không có truy vấn.
app.get('/health/db', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch (err) {
    console.error('[health/db] database lỗi:', err.message);
    res.status(503).json({ status: 'error', db: 'unreachable' });
  }
});

// Đăng ký/đăng nhập/quên mật khẩu không cần token; mọi route còn lại đều qua middleware auth.
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/reset-password'], authLimiter);
app.use('/api/auth/forgot-password', forgotLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/accounts', auth, require('./routes/accounts'));
app.use('/api/categories', auth, require('./routes/categories'));
app.use('/api/transactions', auth, require('./routes/transactions'));
app.use('/api/transfers', auth, require('./routes/transfers'));
app.use('/api/budgets', auth, require('./routes/budgets'));
app.use('/api/goals', auth, require('./routes/goals'));
app.use('/api/reports', auth, require('./routes/reports'));

app.use('/api', (req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn' }));

// Mọi đường dẫn còn lại: trả về file của app web (nếu đã build)
if (fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  app.use(express.static(WEB_DIR));
  app.get('*', (req, res) => res.sendFile(path.join(WEB_DIR, 'index.html')));
}

app.use((req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn' }));
app.use(errorHandler);

module.exports = app;
