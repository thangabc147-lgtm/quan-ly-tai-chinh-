const AppError = require('../utils/AppError');

// validate(schema, 'body' | 'query' | 'params'): kiểm tra bằng Zod, gán lại dữ liệu đã làm sạch.
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, 'Dữ liệu không hợp lệ', errors));
  }
  req[source] = result.data;
  next();
};
