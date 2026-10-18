// Lỗi có mã HTTP, dùng để trả thông báo rõ ràng cho client.
class AppError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}
module.exports = AppError;
