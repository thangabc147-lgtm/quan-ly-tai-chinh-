// Test API: ví / tài khoản và phân quyền dữ liệu giữa các người dùng.
const { createUser, api, category, createAccount, createTxn, balanceOf } = require('../helpers');

describe('Ví - thêm / sửa / xóa', () => {
  let u;
  beforeAll(async () => { u = await createUser(); });

  test('tạo ví với số dư ban đầu -> số dư hiện tại bằng số dư ban đầu', async () => {
    const res = await api(u).post('/api/accounts')
      .send({ name: 'Vietcombank', type: 'bank', initial_balance: 5_000_000 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Vietcombank', type: 'bank', initial_balance: 5_000_000, balance: 5_000_000 });
  });

  test.each([
    ['tên rỗng', { name: '  ', type: 'cash' }],
    ['loại ví không hợp lệ', { name: 'X', type: 'crypto' }],
    ['số dư lẻ', { name: 'X', type: 'cash', initial_balance: 100.5 }],
  ])('%s -> 400', async (_, body) => {
    const res = await api(u).post('/api/accounts').send(body);
    expect(res.status).toBe(400);
  });

  test('sửa ví: đổi tên và số dư ban đầu, số dư hiện tại tính lại', async () => {
    const acc = await createAccount(u, 'Momo', 100_000, 'ewallet');
    const food = await category(u, 'Ăn uống');
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 30_000 });

    const res = await api(u).put(`/api/accounts/${acc.id}`)
      .send({ name: 'Ví MoMo', type: 'ewallet', initial_balance: 200_000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Ví MoMo', initial_balance: 200_000, balance: 170_000 });
  });

  test('xóa ví chưa có giao dịch -> 204', async () => {
    const acc = await createAccount(u, 'Ví tạm');
    expect((await api(u).delete(`/api/accounts/${acc.id}`)).status).toBe(204);
    expect((await api(u).get(`/api/accounts/${acc.id}`)).status).toBe(404);
  });

  test('xóa ví đã có giao dịch -> 409, ví vẫn còn', async () => {
    const acc = await createAccount(u, 'Ví có giao dịch', 50_000);
    const food = await category(u, 'Ăn uống');
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 10_000 });

    const res = await api(u).delete(`/api/accounts/${acc.id}`);
    expect(res.status).toBe(409);
    expect(await balanceOf(u, acc.id)).toBe(40_000);
  });
});

describe('Số dư ví được tính đúng', () => {
  test('số dư = ban đầu + thu - chi + chuyển đến - chuyển đi', async () => {
    const u = await createUser();
    const a = await createAccount(u, 'A', 1_000_000);
    const b = await createAccount(u, 'B', 0);
    const salary = await category(u, 'Lương');
    const food = await category(u, 'Ăn uống');

    await createTxn(u, { account_id: a.id, category_id: salary.id, type: 'income', amount: 10_000_000 });
    await createTxn(u, { account_id: a.id, category_id: food.id, type: 'expense', amount: 250_000 });
    await api(u).post('/api/transfers')
      .send({ from_account_id: a.id, to_account_id: b.id, amount: 3_000_000, txn_date: '2026-11-20' });

    expect(await balanceOf(u, a.id)).toBe(1_000_000 + 10_000_000 - 250_000 - 3_000_000);
    expect(await balanceOf(u, b.id)).toBe(3_000_000);
  });
});

describe('Phân quyền: người dùng này không đụng được dữ liệu của người khác', () => {
  let owner;
  let stranger;
  let acc;
  let txn;

  beforeAll(async () => {
    owner = await createUser();
    stranger = await createUser();
    acc = await createAccount(owner, 'Ví riêng', 1_000_000);
    const food = await category(owner, 'Ăn uống');
    txn = await createTxn(owner, { account_id: acc.id, category_id: food.id, amount: 50_000 });
  });

  test('không xem được ví của người khác (404, không phải 403, để không lộ là ví có tồn tại)', async () => {
    expect((await api(stranger).get(`/api/accounts/${acc.id}`)).status).toBe(404);
  });

  test('danh sách ví chỉ chứa ví của chính mình', async () => {
    const res = await api(stranger).get('/api/accounts');
    expect(res.body.map((a) => a.id)).not.toContain(acc.id);
  });

  test('không sửa / xóa được ví và giao dịch của người khác', async () => {
    expect((await api(stranger).put(`/api/accounts/${acc.id}`).send({ name: 'Hack', type: 'cash', initial_balance: 0 })).status).toBe(404);
    expect((await api(stranger).delete(`/api/accounts/${acc.id}`)).status).toBe(404);
    expect((await api(stranger).delete(`/api/transactions/${txn.id}`)).status).toBe(404);
    // dữ liệu của chủ ví không bị ảnh hưởng
    expect(await balanceOf(owner, acc.id)).toBe(950_000);
  });

  test('không ghi giao dịch vào ví của người khác', async () => {
    const strangerFood = await category(stranger, 'Ăn uống');
    const res = await api(stranger).post('/api/transactions').send({
      account_id: acc.id, category_id: strangerFood.id, type: 'expense', amount: 1000, txn_date: '2026-11-20',
    });
    expect(res.status).toBe(404);
  });

  test('không dùng danh mục của người khác', async () => {
    const strangerAcc = (await api(stranger).get('/api/accounts')).body[0];
    const ownerFood = await category(owner, 'Ăn uống');
    const res = await api(stranger).post('/api/transactions').send({
      account_id: strangerAcc.id, category_id: ownerFood.id, type: 'expense', amount: 1000, txn_date: '2026-11-20',
    });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Không tìm thấy danh mục');
  });

  test('không chuyển tiền từ ví của người khác sang ví mình', async () => {
    const strangerAcc = (await api(stranger).get('/api/accounts')).body[0];
    const res = await api(stranger).post('/api/transfers').send({
      from_account_id: acc.id, to_account_id: strangerAcc.id, amount: 100_000, txn_date: '2026-11-20',
    });
    expect(res.status).toBe(404);
    expect(await balanceOf(owner, acc.id)).toBe(950_000);
  });
});
