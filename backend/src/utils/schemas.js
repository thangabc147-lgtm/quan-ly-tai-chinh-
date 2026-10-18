const { z } = require('zod');

// Kiểm tra cả ngày có thật (vd 2026-02-30 bị từ chối), tránh lỗi 500 từ PostgreSQL.
const isRealDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const dateStr = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
  .refine(isRealDate, 'Ngày không hợp lệ');
const monthStr = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải có dạng YYYY-MM');
const idParam = z.object({ id: z.coerce.number().int().positive() });
const money = z.number().int('Số tiền phải là số nguyên').positive('Số tiền phải lớn hơn 0');

const todayStr = () => new Date().toISOString().slice(0, 10);

module.exports = { dateStr, monthStr, idParam, money, todayStr };
