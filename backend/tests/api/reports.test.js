// Test API: báo cáo thống kê (tổng quan tháng, theo danh mục, dòng tiền 12 tháng).
const { createUser, api, category, createAccount, createTxn } = require('../helpers');

describe('Báo cáo', () => {
  let u;
  let food;

  beforeAll(async () => {
    u = await createUser();
    const a = await createAccount(u, 'Ngân hàng', 1_000_000, 'bank');
    const b = await createAccount(u, 'Ví', 0);
    food = await category(u, 'Ăn uống');
    const transport = await category(u, 'Di chuyển');
    const salary = await category(u, 'Lương');
    const bonus = await category(u, 'Thưởng');

    // Tháng 11/2026
    await createTxn(u, { account_id: a.id, category_id: salary.id, type: 'income', amount: 10_000_000, txn_date: '2026-11-05' });
    await createTxn(u, { account_id: a.id, category_id: bonus.id, type: 'income', amount: 2_000_000, txn_date: '2026-11-25' });
    await createTxn(u, { account_id: a.id, category_id: food.id, amount: 3_000_000, txn_date: '2026-11-01' });
    await createTxn(u, { account_id: a.id, category_id: food.id, amount: 1_500_000, txn_date: '2026-11-30' });
    await createTxn(u, { account_id: b.id, category_id: transport.id, amount: 500_000, txn_date: '2026-11-15' });
    // Chuyển khoản giữa 2 ví của mình -> không phải thu hay chi
    await api(u).post('/api/transfers').send({ from_account_id: a.id, to_account_id: b.id, amount: 2_000_000, txn_date: '2026-11-10' });
    // Tháng khác
    await createTxn(u, { account_id: a.id, category_id: food.id, amount: 400_000, txn_date: '2026-10-31' });
    await createTxn(u, { account_id: a.id, category_id: salary.id, type: 'income', amount: 9_000_000, txn_date: '2026-01-10' });
    // Giao dịch chưa phân loại (danh mục bị xóa sau đó)
    const temp = (await api(u).post('/api/categories').send({ name: 'Tạm', type: 'expense' })).body;
    await createTxn(u, { account_id: a.id, category_id: temp.id, amount: 1_000_000, txn_date: '2026-11-20' });
    await api(u).delete(`/api/categories/${temp.id}`);
  });

  test('tổng quan tháng: thu, chi, chênh lệch; KHÔNG tính chuyển khoản', async () => {
    const res = await api(u).get('/api/reports/summary?month=2026-11');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      month: '2026-11',
      income: 12_000_000,
      expense: 3_000_000 + 1_500_000 + 500_000 + 1_000_000,
      net: 12_000_000 - 6_000_000,
    });
  });

  test('tổng số dư = tổng số dư mọi ví (tính trên toàn bộ thời gian)', async () => {
    const res = await api(u).get('/api/reports/summary?month=2026-11');
    // ban đầu 1tr + thu (10tr + 2tr + 9tr) - chi (3tr + 1,5tr + 0,5tr + 0,4tr + 1tr); chuyển khoản không làm đổi tổng
    expect(res.body.total_balance).toBe(1_000_000 + 21_000_000 - 6_400_000);
  });

  test('chi theo danh mục: sắp xếp giảm dần, có phần trăm, gom "Chưa phân loại"', async () => {
    const res = await api(u).get('/api/reports/by-category?month=2026-11&type=expense');
    expect(res.body.map((r) => [r.name, r.total, r.percent])).toEqual([
      ['Ăn uống', 4_500_000, 75],
      ['Chưa phân loại', 1_000_000, 17],
      ['Di chuyển', 500_000, 8],
    ]);
  });

  test('thu theo danh mục', async () => {
    const res = await api(u).get('/api/reports/by-category?month=2026-11&type=income');
    expect(res.body.map((r) => [r.name, r.total])).toEqual([['Lương', 10_000_000], ['Thưởng', 2_000_000]]);
  });

  test('dòng tiền cả năm: luôn đủ 12 tháng, tháng không có giao dịch = 0', async () => {
    const res = await api(u).get('/api/reports/cashflow?year=2026');
    expect(res.body).toHaveLength(12);
    expect(res.body[0]).toEqual({ month: '2026-01', income: 9_000_000, expense: 0, net: 9_000_000 });
    expect(res.body[1]).toEqual({ month: '2026-02', income: 0, expense: 0, net: 0 });
    expect(res.body[9]).toEqual({ month: '2026-10', income: 0, expense: 400_000, net: -400_000 });
    expect(res.body[10]).toEqual({ month: '2026-11', income: 12_000_000, expense: 6_000_000, net: 6_000_000 });
  });

  test('tháng / năm không hợp lệ -> 400', async () => {
    expect((await api(u).get('/api/reports/summary?month=2026-13')).status).toBe(400);
    expect((await api(u).get('/api/reports/cashflow?year=1999')).status).toBe(400);
    expect((await api(u).get('/api/reports/by-category?type=transfer_in')).status).toBe(400);
  });

  test('người dùng khác không thấy số liệu của người này', async () => {
    const other = await createUser();
    const res = await api(other).get('/api/reports/summary?month=2026-11');
    expect(res.body).toMatchObject({ income: 0, expense: 0, total_balance: 0 });
  });
});
