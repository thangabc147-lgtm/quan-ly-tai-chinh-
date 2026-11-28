// Test API: ngân sách theo danh mục và theo tháng.
const { createUser, api, category, createAccount, createTxn } = require('../helpers');

describe('Ngân sách', () => {
  let u;
  let acc;
  let food;
  let transport;

  beforeAll(async () => {
    u = await createUser();
    acc = await createAccount(u, 'Ví', 10_000_000);
    food = await category(u, 'Ăn uống');
    transport = await category(u, 'Di chuyển');
  });

  test('đặt ngân sách tháng chưa chi gì -> ok, còn nguyên hạn mức', async () => {
    const res = await api(u).post('/api/budgets').send({ category_id: food.id, month: '2026-11', limit_amount: 2_000_000 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      category_name: 'Ăn uống', month: '2026-11', limit_amount: 2_000_000,
      spent: 0, remaining: 2_000_000, percent: 0, status: 'ok',
    });
  });

  test('chỉ tính khoản CHI của đúng danh mục, đúng tháng', async () => {
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 1_000_000, txn_date: '2026-11-03' });
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 700_000, txn_date: '2026-11-30' });
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 999_000, txn_date: '2026-10-31' }); // tháng khác
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 999_000, txn_date: '2026-12-01' }); // tháng khác
    await createTxn(u, { account_id: acc.id, category_id: transport.id, amount: 999_000, txn_date: '2026-11-10' }); // danh mục khác

    const res = await api(u).get('/api/budgets?month=2026-11');
    const b = res.body.find((x) => x.category_id === food.id);
    expect(b).toMatchObject({ spent: 1_700_000, remaining: 300_000, percent: 85, status: 'warning' });
  });

  test('chi vượt hạn mức -> exceeded, còn lại âm', async () => {
    await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 500_000, txn_date: '2026-11-15' });
    const res = await api(u).get('/api/budgets?month=2026-11');
    expect(res.body.find((x) => x.category_id === food.id))
      .toMatchObject({ spent: 2_200_000, remaining: -200_000, status: 'exceeded' });
  });

  test('đặt lại ngân sách cùng danh mục + tháng thì CẬP NHẬT hạn mức, không tạo bản trùng', async () => {
    const res = await api(u).post('/api/budgets').send({ category_id: food.id, month: '2026-11', limit_amount: 3_000_000 });
    expect(res.status).toBe(201);
    // 2,2 triệu / 3 triệu = 73% -> trở lại trạng thái ok
    expect(res.body).toMatchObject({ limit_amount: 3_000_000, spent: 2_200_000, percent: 73, status: 'ok' });
    const list = await api(u).get('/api/budgets?month=2026-11');
    expect(list.body.filter((x) => x.category_id === food.id)).toHaveLength(1);
  });

  test('không đặt ngân sách cho danh mục THU -> 400', async () => {
    const salary = await category(u, 'Lương');
    const res = await api(u).post('/api/budgets').send({ category_id: salary.id, month: '2026-11', limit_amount: 1_000_000 });
    expect(res.status).toBe(400);
  });

  test.each([
    ['hạn mức bằng 0', { limit_amount: 0 }],
    ['tháng sai định dạng', { month: '11-2026' }],
  ])('%s -> 400', async (_, override) => {
    const res = await api(u).post('/api/budgets').send({ category_id: transport.id, month: '2026-11', limit_amount: 1000, ...override });
    expect(res.status).toBe(400);
  });

  test('sửa hạn mức và xóa ngân sách', async () => {
    const b = (await api(u).post('/api/budgets').send({ category_id: transport.id, month: '2026-12', limit_amount: 500_000 })).body;
    const upd = await api(u).put(`/api/budgets/${b.id}`).send({ limit_amount: 800_000 });
    expect(upd.status).toBe(200);
    expect(upd.body.limit_amount).toBe(800_000);
    expect((await api(u).delete(`/api/budgets/${b.id}`)).status).toBe(204);
    expect((await api(u).get('/api/budgets?month=2026-12')).body).toHaveLength(0);
  });
});
