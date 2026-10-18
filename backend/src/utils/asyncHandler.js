// Bọc route async để lỗi tự chuyển vào error handler (không cần try/catch ở từng route).
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
