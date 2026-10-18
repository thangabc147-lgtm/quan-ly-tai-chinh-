const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

// Yêu cầu header: Authorization: Bearer <token>. Thành công thì req.user.id có giá trị.
module.exports = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'Thiếu token đăng nhập'));
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id };
    next();
  } catch {
    next(new AppError(401, 'Token không hợp lệ hoặc đã hết hạn'));
  }
};
