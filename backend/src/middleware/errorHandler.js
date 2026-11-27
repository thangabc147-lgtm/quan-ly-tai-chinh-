const AppError = require('../utils/AppError');

module.exports = (err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof AppError) {
    return res.status(err.status).json({ message: err.message, errors: err.errors });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'JSON gửi lên không hợp lệ' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Dữ liệu gửi lên quá lớn' });
  }
  if (err.code === '23503') { // vi phạm khóa ngoại
    return res.status(409).json({ message: 'Không thể thực hiện: dữ liệu đang được sử dụng ở nơi khác' });
  }
  if (err.code === '23505') { // trùng giá trị UNIQUE
    return res.status(409).json({ message: 'Dữ liệu đã tồn tại' });
  }
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
};
