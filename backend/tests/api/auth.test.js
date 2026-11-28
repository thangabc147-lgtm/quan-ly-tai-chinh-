// Test API: đăng ký, đăng nhập, xác thực token, đổi mật khẩu, chống dò mật khẩu.
const jwt = require('jsonwebtoken');
const { app, request, createUser, api } = require('../helpers');

describe('POST /api/auth/register - Đăng ký', () => {
  test('đăng ký thành công: trả token, không trả mật khẩu, tạo sẵn danh mục và ví', async () => {
    const email = `Moi_${Date.now()}@Test.VN`;
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Trần Văn A', email, password: 'matkhau123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ full_name: 'Trần Văn A', email: email.toLowerCase() });
    expect(res.body.user).not.toHaveProperty('password_hash');

    const u = { auth: { Authorization: `Bearer ${res.body.token}` } };
    const cats = await api(u).get('/api/categories');
    expect(cats.body).toHaveLength(11);
    expect(cats.body.filter((c) => c.type === 'expense')).toHaveLength(8);
    expect(cats.body.filter((c) => c.type === 'income')).toHaveLength(3);

    const accounts = await api(u).get('/api/accounts');
    expect(accounts.body).toEqual([expect.objectContaining({ name: 'Tiền mặt', type: 'cash', balance: 0 })]);
  });

  test('email đã tồn tại (không phân biệt hoa thường) -> 409', async () => {
    const u = await createUser();
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Khác', email: u.email.toUpperCase(), password: 'matkhau123' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Email đã được đăng ký');
  });

  test.each([
    ['email sai định dạng', { full_name: 'A', email: 'khong-phai-email', password: 'matkhau123' }, 'email'],
    ['mật khẩu dưới 6 ký tự', { full_name: 'A', email: 'a@test.vn', password: '123' }, 'password'],
    ['thiếu họ tên', { full_name: '   ', email: 'b@test.vn', password: 'matkhau123' }, 'full_name'],
  ])('%s -> 400 và chỉ ra trường lỗi', async (_, body, field) => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
  });

  test('JSON gửi lên bị hỏng -> 400', async () => {
    const res = await request(app).post('/api/auth/register')
      .set('Content-Type', 'application/json').send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('JSON gửi lên không hợp lệ');
  });
});

describe('POST /api/auth/login - Đăng nhập', () => {
  let u;
  beforeAll(async () => { u = await createUser(); });

  test('đúng email + mật khẩu -> 200 và token hợp lệ', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: u.email, password: u.password });
    expect(res.status).toBe(200);
    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(payload.id).toBe(u.user.id);
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('sai mật khẩu và email không tồn tại trả CÙNG một thông báo (không lộ email nào đã đăng ký)', async () => {
    const wrongPass = await request(app).post('/api/auth/login').send({ email: u.email, password: 'saimatkhau' });
    const noUser = await request(app).post('/api/auth/login').send({ email: 'khongco@test.vn', password: 'saimatkhau' });
    expect(wrongPass.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPass.body.message).toBe(noUser.body.message);
  });
});

describe('Xác thực token', () => {
  test('gọi API cần đăng nhập mà không có token -> 401', async () => {
    const res = await request(app).get('/api/accounts');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Thiếu token đăng nhập');
  });

  test.each([
    ['token giả', 'Bearer abc.def.ghi'],
    ['token ký bằng khóa khác', `Bearer ${jwt.sign({ id: 1 }, 'khoa-khac')}`],
    ['token đã hết hạn', `Bearer ${jwt.sign({ id: 1 }, 'jwt_secret_chi_dung_cho_test', { expiresIn: -10 })}`],
    ['sai kiểu header', 'Token abc'],
  ])('%s -> 401', async (_, header) => {
    const res = await request(app).get('/api/accounts').set('Authorization', header);
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me trả thông tin người dùng đang đăng nhập', async () => {
    const u = await createUser({ full_name: 'Lê Thị B' });
    const res = await api(u).get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: u.user.id, email: u.email.toLowerCase(), full_name: 'Lê Thị B' });
  });
});

describe('PUT /api/auth/password - Đổi mật khẩu', () => {
  test('sai mật khẩu hiện tại -> 400 (KHÔNG phải 401, để app không tự đăng xuất)', async () => {
    const u = await createUser();
    const res = await api(u).put('/api/auth/password')
      .send({ current_password: 'khongdung', new_password: 'moi123456' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Mật khẩu hiện tại không đúng');
  });

  test('mật khẩu mới trùng mật khẩu cũ -> 400', async () => {
    const u = await createUser();
    const res = await api(u).put('/api/auth/password')
      .send({ current_password: u.password, new_password: u.password });
    expect(res.status).toBe(400);
  });

  test('đổi thành công: mật khẩu mới đăng nhập được, mật khẩu cũ thì không', async () => {
    const u = await createUser();
    const res = await api(u).put('/api/auth/password')
      .send({ current_password: u.password, new_password: 'matkhaumoi789' });
    expect(res.status).toBe(200);

    const oldLogin = await request(app).post('/api/auth/login').send({ email: u.email, password: u.password });
    const newLogin = await request(app).post('/api/auth/login').send({ email: u.email, password: 'matkhaumoi789' });
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);
  });
});

describe('Chống dò mật khẩu (rate limit)', () => {
  // Đặt cuối file: sau test này IP của test bị khóa đăng nhập 15 phút (trong phạm vi file này).
  test('sau 10 lần đăng nhập SAI, lần thứ 11 bị chặn với 429 kể cả khi đúng mật khẩu', async () => {
    const u = await createUser();
    const statuses = [];
    for (let i = 0; i < 10; i += 1) {
      const r = await request(app).post('/api/auth/login').send({ email: u.email, password: `sai${i}` });
      statuses.push(r.status);
    }
    // Các lần sai trước đó trong file này cũng được tính -> chỉ cần thấy bị chặn trước hoặc tại lần cuối
    expect(statuses).toContain(401);

    const blocked = await request(app).post('/api/auth/login').send({ email: u.email, password: u.password });
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/quá nhiều lần/);
  });
});
