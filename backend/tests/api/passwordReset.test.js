// Test API: quên mật khẩu (gửi mã OTP qua email, đặt lại mật khẩu bằng mã).
// Dịch vụ gửi email được GIẢ LẬP (mock): không gửi email thật, đọc mã từ nội dung email giả.

jest.mock('../../src/services/mailer', () => ({
  assertConfigured: jest.fn(),
  sendMail: jest.fn(),
}));

const bcrypt = require('bcryptjs');
const mailer = require('../../src/services/mailer');
const db = require('../../src/config/db');
const AppError = require('../../src/utils/AppError');
const { app, request, createUser } = require('../helpers');

const forgot = (email) => request(app).post('/api/auth/forgot-password').send({ email });
const reset = (body) => request(app).post('/api/auth/reset-password').send(body);
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

/** Mã OTP trong email giả gửi gần nhất. */
const lastCode = () => mailer.sendMail.mock.calls.at(-1)[0].text.match(/\b(\d{6})\b/)[1];

/** Ghi thẳng 1 mã OTP vào database (để test hết hạn / số lần thử mà không tốn lượt gửi mã). */
async function plantCode(userId, code, { expiresInMin = 15, attempts = 0 } = {}) {
  await db.query(
    `INSERT INTO password_resets(user_id, code_hash, expires_at, attempts)
     VALUES ($1, $2, now() + make_interval(mins => $3), $4)
     ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash,
       expires_at = EXCLUDED.expires_at, attempts = EXCLUDED.attempts`,
    [userId, await bcrypt.hash(code, 4), expiresInMin, attempts]
  );
}

const resetRow = async (userId) =>
  (await db.query('SELECT * FROM password_resets WHERE user_id = $1', [userId])).rows[0];

beforeEach(() => {
  mailer.sendMail.mockReset();
  mailer.assertConfigured.mockReset();
});

// Lưu ý: cả file dùng chung giới hạn 5 lần gửi mã / IP -> mỗi test chỉ gọi forgot-password khi thật cần.
describe('POST /api/auth/forgot-password - Gửi mã', () => {
  test('email chưa đăng ký: trả cùng thông báo như email có thật, không gửi email', async () => {
    const res = await forgot('khongtontai@test.vn');
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Nếu email đã được đăng ký/);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  test('máy chủ chưa cấu hình Brevo -> 503', async () => {
    mailer.assertConfigured.mockImplementationOnce(() => {
      throw new AppError(503, 'Máy chủ chưa cấu hình gửi email');
    });
    const res = await forgot('ai.do@test.vn');
    expect(res.status).toBe(503);
  });

  test('gửi email thất bại -> 502 và hủy mã để gửi lại được ngay', async () => {
    const u = await createUser();
    mailer.sendMail.mockRejectedValueOnce(new AppError(502, 'Không gửi được email, vui lòng thử lại sau'));
    const res = await forgot(u.email);
    expect(res.status).toBe(502);
    expect(await resetRow(u.user.id)).toBeUndefined();
  });
});

describe('Quên mật khẩu - toàn bộ luồng', () => {
  test('nhận mã qua email -> nhập sai -> nhập đúng -> đăng nhập bằng mật khẩu mới', async () => {
    const u = await createUser({ full_name: 'Phạm Văn C' });
    const res = await forgot(u.email.toUpperCase()); // email không phân biệt hoa thường
    expect(res.status).toBe(200);
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);

    const mail = mailer.sendMail.mock.calls[0][0];
    expect(mail.to).toBe(u.email.toLowerCase());
    expect(mail.text).toContain('Phạm Văn C');
    const code = lastCode();

    // Database chỉ lưu bản băm, không lưu mã gốc
    const row = await resetRow(u.user.id);
    expect(row.code_hash).not.toContain(code);

    // Gửi lại trong vòng 60 giây: vẫn trả 200 nhưng không gửi thêm email, mã cũ vẫn dùng được
    const again = await forgot(u.email);
    expect(again.status).toBe(200);
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);

    const wrongCode = code === '000000' ? '111111' : '000000';
    const wrong = await reset({ email: u.email, code: wrongCode, new_password: 'matkhaumoi1' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.message).toMatch(/còn 4 lần thử/);

    const ok = await reset({ email: u.email, code, new_password: 'matkhaumoi1' });
    expect(ok.status).toBe(200);

    expect((await login(u.email, u.password)).status).toBe(401);
    expect((await login(u.email, 'matkhaumoi1')).status).toBe(200);

    // Mỗi mã chỉ dùng được 1 lần
    const reuse = await reset({ email: u.email, code, new_password: 'matkhaukhac2' });
    expect(reuse.status).toBe(400);
    expect(await resetRow(u.user.id)).toBeUndefined();
  });
});

describe('POST /api/auth/reset-password - Đặt lại mật khẩu', () => {
  test('mã đã hết hạn -> 400, mật khẩu không đổi', async () => {
    const u = await createUser();
    await plantCode(u.user.id, '123456', { expiresInMin: -1 });
    const res = await reset({ email: u.email, code: '123456', new_password: 'matkhaumoi1' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/hết hạn/);
    expect((await login(u.email, u.password)).status).toBe(200);
  });

  test('nhập sai lần thứ 5 -> mã bị hủy, nhập đúng sau đó cũng không được', async () => {
    const u = await createUser();
    await plantCode(u.user.id, '123456', { attempts: 4 }); // đã sai 4 lần
    const fifth = await reset({ email: u.email, code: '654321', new_password: 'matkhaumoi1' });
    expect(fifth.status).toBe(400);
    expect(fifth.body.message).toMatch(/quá nhiều lần/);
    expect(await resetRow(u.user.id)).toBeUndefined();

    const late = await reset({ email: u.email, code: '123456', new_password: 'matkhaumoi1' });
    expect(late.status).toBe(400);
  });

  test.each([
    ['mã không đủ 6 số', { code: '123', new_password: 'matkhaumoi1' }, 'code'],
    ['mật khẩu mới quá ngắn', { code: '123456', new_password: '123' }, 'new_password'],
  ])('%s -> 400 và chỉ ra trường lỗi', async (_, body, field) => {
    const res = await reset({ email: 'a@test.vn', ...body });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
  });
});

describe('Chống spam gửi mã (rate limit)', () => {
  // Đặt cuối file: các test trên đã dùng 5 lượt gửi mã của IP này.
  test('quá 5 yêu cầu gửi mã trong 15 phút -> 429', async () => {
    const res = await forgot('ai.khac@test.vn');
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/quá nhiều lần/);
  });
});
