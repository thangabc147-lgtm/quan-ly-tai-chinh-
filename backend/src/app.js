const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const auth = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

const app = express();
app.use(helmet()); // thêm các header bảo mật HTTP chuẩn
app.use(cors());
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

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Đăng ký/đăng nhập không cần token; mọi route còn lại đều qua middleware auth.
app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/accounts', auth, require('./routes/accounts'));
app.use('/api/categories', auth, require('./routes/categories'));
app.use('/api/transactions', auth, require('./routes/transactions'));
app.use('/api/transfers', auth, require('./routes/transfers'));
app.use('/api/budgets', auth, require('./routes/budgets'));
app.use('/api/goals', auth, require('./routes/goals'));
app.use('/api/reports', auth, require('./routes/reports'));

app.use((req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn' }));
app.use(errorHandler);

module.exports = app;
