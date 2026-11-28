// Test API: giao dịch thu/chi và chuyển khoản giữa các ví.
const { createUser, api, category, createAccount, createTxn, balanceOf } = require('../helpers');

describe('Giao dịch thu / chi', () => {
  let u;
  let acc;
  let food;
  let salary;

  beforeAll(async () => {
    u = await createUser();
    acc = await createAccount(u, 'Ví chính', 1_000_000);
    food = await category(u, 'Ăn uống');
    salary = await category(u, 'Lương');
  });

  test('thêm khoản chi -> số dư ví giảm', async () => {
    const before = await balanceOf(u, acc.id);
    const res = await api(u).post('/api/transactions').send({
      account_id: acc.id, category_id: food.id, type: 'expense', amount: 45_000, txn_date: '2026-11-10', note: 'Phở bò',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ type: 'expense', amount: 45_000, txn_date: '2026-11-10', note: 'Phở bò' });
    expect(await balanceOf(u, acc.id)).toBe(before - 45_000);
  });

  test('thêm khoản thu -> số dư ví tăng', async () => {
    const before = await balanceOf(u, acc.id);
    await createTxn(u, { account_id: acc.id, category_id: salary.id, type: 'income', amount: 8_000_000 });
    expect(await balanceOf(u, acc.id)).toBe(before + 8_000_000);
  });

  test.each([
    ['số tiền bằng 0', { amount: 0 }],
    ['số tiền âm', { amount: -5000 }],
    ['số tiền lẻ', { amount: 1000.5 }],
    ['ngày không có thật (30/02)', { txn_date: '2026-02-30' }],
    ['ngày sai định dạng', { txn_date: '10/11/2026' }],
    ['loại giao dịch không hợp lệ', { type: 'transfer_in' }],
    ['ghi chú quá 500 ký tự', { note: 'x'.repeat(501) }],
  ])('%s -> 400', async (_, override) => {
    const res = await api(u).post('/api/transactions').send({
      account_id: acc.id, category_id: food.id, type: 'expense', amount: 10_000, txn_date: '2026-11-10', ...override,
    });
    expect(res.status).toBe(400);
  });

  test('khoản CHI nhưng chọn danh mục THU -> 400', async () => {
    const res = await api(u).post('/api/transactions').send({
      account_id: acc.id, category_id: salary.id, type: 'expense', amount: 10_000, txn_date: '2026-11-10',
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Danh mục không khớp với loại giao dịch');
  });

  test('sửa giao dịch: đổi số tiền -> số dư cập nhật theo', async () => {
    const t = await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 100_000 });
    const before = await balanceOf(u, acc.id);
    const res = await api(u).put(`/api/transactions/${t.id}`).send({
      account_id: acc.id, category_id: food.id, type: 'expense', amount: 60_000, txn_date: '2026-11-11',
    });
    expect(res.status).toBe(200);
    expect(res.body.amount).toBe(60_000);
    expect(await balanceOf(u, acc.id)).toBe(before + 40_000);
  });

  test('xóa giao dịch -> 204, số dư trả lại như cũ', async () => {
    const before = await balanceOf(u, acc.id);
    const t = await createTxn(u, { account_id: acc.id, category_id: food.id, amount: 77_000 });
    expect((await api(u).delete(`/api/transactions/${t.id}`)).status).toBe(204);
    expect(await balanceOf(u, acc.id)).toBe(before);
  });

  test('sửa / xóa giao dịch không tồn tại -> 404', async () => {
    expect((await api(u).delete('/api/transactions/999999')).status).toBe(404);
    const res = await api(u).put('/api/transactions/999999').send({
      account_id: acc.id, category_id: food.id, type: 'expense', amount: 1000, txn_date: '2026-11-11',
    });
    expect(res.status).toBe(404);
  });
});

describe('Danh sách giao dịch: lọc, sắp xếp, phân trang', () => {
  let u;
  let acc;
  let food;

  beforeAll(async () => {
    u = await createUser();
    acc = await createAccount(u, 'Ví', 0);
    food = await category(u, 'Ăn uống');
    const salary = await category(u, 'Lương');
    // 25 khoản chi trong tháng 10 và 1 khoản thu trong tháng 11
    for (let d = 1; d <= 25; d += 1) {
      await createTxn(u, { account_id: acc.id, category_id: food.id, amount: d * 1000, txn_date: `2026-10-${String(d).padStart(2, '0')}` });
    }
    await createTxn(u, { account_id: acc.id, category_id: salary.id, type: 'income', amount: 5_000_000, txn_date: '2026-11-05' });
  });

  test('mặc định 20 dòng/trang, mới nhất lên đầu, kèm tổng số', async () => {
    const res = await api(u).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(20);
    expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 26 });
    expect(res.body.data[0].txn_date).toBe('2026-11-05');
    expect(res.body.data[1].txn_date).toBe('2026-10-25');
    // mỗi dòng có sẵn tên ví, tên + màu + icon danh mục để app hiển thị
    expect(res.body.data[1]).toMatchObject({ account_name: 'Ví', category_name: 'Ăn uống', category_icon: 'restaurant' });
  });

  test('trang 2 chứa phần còn lại', async () => {
    const res = await api(u).get('/api/transactions?page=2');
    expect(res.body.data).toHaveLength(6);
  });

  test('lọc theo khoảng ngày (cả tháng 10)', async () => {
    const res = await api(u).get('/api/transactions?from=2026-10-01&to=2026-10-31&limit=100');
    expect(res.body.pagination.total).toBe(25);
    expect(res.body.data.every((t) => t.txn_date.startsWith('2026-10'))).toBe(true);
  });

  test('lọc theo loại giao dịch', async () => {
    const res = await api(u).get('/api/transactions?type=income');
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].amount).toBe(5_000_000);
  });

  test('limit vượt quá 100 hoặc page = 0 -> 400', async () => {
    expect((await api(u).get('/api/transactions?limit=101')).status).toBe(400);
    expect((await api(u).get('/api/transactions?page=0')).status).toBe(400);
  });
});

describe('Chuyển khoản giữa các ví', () => {
  let u;
  let a;
  let b;

  beforeAll(async () => {
    u = await createUser();
    a = await createAccount(u, 'Ngân hàng', 2_000_000, 'bank');
    b = await createAccount(u, 'Tiền mặt 2', 0);
  });

  test('chuyển tiền: ví nguồn giảm, ví đích tăng, tạo 2 dòng cùng mã nhóm', async () => {
    const res = await api(u).post('/api/transfers').send({
      from_account_id: a.id, to_account_id: b.id, amount: 500_000, txn_date: '2026-11-20', note: 'Rút ATM',
    });
    expect(res.status).toBe(201);
    expect(res.body.transfer_group_id).toEqual(expect.any(String));
    expect(await balanceOf(u, a.id)).toBe(1_500_000);
    expect(await balanceOf(u, b.id)).toBe(500_000);

    const list = await api(u).get('/api/transactions');
    const rows = list.body.data.filter((t) => t.transfer_group_id === res.body.transfer_group_id);
    expect(rows.map((t) => t.type).sort()).toEqual(['transfer_in', 'transfer_out']);
  });

  test('chuyển cho chính ví đó -> 400', async () => {
    const res = await api(u).post('/api/transfers').send({
      from_account_id: a.id, to_account_id: a.id, amount: 1000, txn_date: '2026-11-20',
    });
    expect(res.status).toBe(400);
  });

  test('không cho sửa trực tiếp giao dịch chuyển khoản -> 400', async () => {
    const list = await api(u).get('/api/transactions?type=transfer_out');
    const t = list.body.data[0];
    const res = await api(u).put(`/api/transactions/${t.id}`).send({
      account_id: a.id, category_id: (await category(u, 'Ăn uống')).id, type: 'expense', amount: 1000, txn_date: '2026-11-20',
    });
    expect(res.status).toBe(400);
  });

  test('xóa 1 dòng chuyển khoản thì xóa cả 2 dòng, số dư 2 ví trở về như cũ', async () => {
    const before = [await balanceOf(u, a.id), await balanceOf(u, b.id)];
    const tr = await api(u).post('/api/transfers').send({
      from_account_id: a.id, to_account_id: b.id, amount: 300_000, txn_date: '2026-11-21',
    });
    const list = await api(u).get('/api/transactions?limit=100');
    const inRow = list.body.data.find((t) => t.transfer_group_id === tr.body.transfer_group_id && t.type === 'transfer_in');

    expect((await api(u).delete(`/api/transactions/${inRow.id}`)).status).toBe(204);
    const after = await api(u).get('/api/transactions?limit=100');
    expect(after.body.data.some((t) => t.transfer_group_id === tr.body.transfer_group_id)).toBe(false);
    expect([await balanceOf(u, a.id), await balanceOf(u, b.id)]).toEqual(before);
  });
});
