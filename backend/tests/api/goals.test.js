// Test API: mục tiêu tiết kiệm, góp và rút tiền (liên kết với số dư ví).
const { createUser, api, createAccount, balanceOf } = require('../helpers');

describe('Mục tiêu tiết kiệm', () => {
  let u;
  let acc;

  beforeAll(async () => {
    u = await createUser();
    acc = await createAccount(u, 'Ví lương', 5_000_000);
  });

  const newGoal = async (body = {}) =>
    (await api(u).post('/api/goals').send({ name: 'Mua laptop', target_amount: 2_000_000, ...body })).body;

  test('tạo mục tiêu -> tiến độ 0%', async () => {
    const res = await api(u).post('/api/goals').send({ name: 'Du lịch Đà Lạt', target_amount: 3_000_000, deadline: '2027-06-30' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Du lịch Đà Lạt', target_amount: 3_000_000, deadline: '2027-06-30', current_amount: 0, percent: 0, completed: false });
  });

  test('góp tiền: tiến độ tăng, ví bị trừ đúng số tiền', async () => {
    const g = await newGoal();
    const before = await balanceOf(u, acc.id);
    const res = await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 500_000, contribution_date: '2026-11-20' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ current_amount: 500_000, percent: 25, completed: false });
    expect(await balanceOf(u, acc.id)).toBe(before - 500_000);
  });

  test('góp đủ -> completed = true', async () => {
    const g = await newGoal({ target_amount: 1_000_000 });
    const res = await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 1_000_000 });
    expect(res.body).toMatchObject({ percent: 100, completed: true });
  });

  test('rút tiền (số âm): tiến độ giảm, tiền về lại ví', async () => {
    const g = await newGoal();
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 800_000 });
    const before = await balanceOf(u, acc.id);
    const res = await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: -300_000 });
    expect(res.status).toBe(201);
    expect(res.body.current_amount).toBe(500_000);
    expect(await balanceOf(u, acc.id)).toBe(before + 300_000);
  });

  test('góp quá số dư ví -> 400, không có gì thay đổi', async () => {
    const poor = await createAccount(u, 'Ví ít tiền', 100_000);
    const g = await newGoal();
    const res = await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: poor.id, amount: 100_001 });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Số dư ví không đủ');
    expect(await balanceOf(u, poor.id)).toBe(100_000);
  });

  test('rút nhiều hơn số đã góp -> 400', async () => {
    const g = await newGoal();
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 200_000 });
    const res = await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: -200_001 });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Số tiền rút vượt quá số đã tiết kiệm');
  });

  test('số tiền góp bằng 0 hoặc thiếu ví -> 400', async () => {
    const g = await newGoal();
    expect((await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 0 })).status).toBe(400);
    expect((await api(u).post(`/api/goals/${g.id}/contributions`).send({ amount: 1000 })).status).toBe(400);
  });

  test('lịch sử góp/rút được ghi lại, mới nhất lên đầu', async () => {
    const g = await newGoal();
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 100_000, contribution_date: '2026-11-01' });
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: -40_000, contribution_date: '2026-11-05' });
    const res = await api(u).get(`/api/goals/${g.id}/contributions`);
    expect(res.body.map((c) => c.amount)).toEqual([-40_000, 100_000]);
  });

  test('góp tiền không bị tính là khoản CHI trong báo cáo tháng', async () => {
    const fresh = await createUser();
    const a = await createAccount(fresh, 'Ví', 1_000_000);
    const g = (await api(fresh).post('/api/goals').send({ name: 'Quỹ', target_amount: 500_000 })).body;
    await api(fresh).post(`/api/goals/${g.id}/contributions`).send({ account_id: a.id, amount: 300_000, contribution_date: '2026-11-10' });
    const summary = await api(fresh).get('/api/reports/summary?month=2026-11');
    expect(summary.body).toMatchObject({ income: 0, expense: 0 });
    // Tổng số dư = ví "Tiền mặt" mặc định 0đ + ví "Ví" còn 700.000đ (tiền góp nằm trong quỹ, không còn trong ví)
    expect(summary.body.total_balance).toBe(700_000);
  });

  test('xóa mục tiêu -> toàn bộ tiền đã góp trở về ví', async () => {
    const before = await balanceOf(u, acc.id);
    const g = await newGoal();
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 250_000 });
    await api(u).post(`/api/goals/${g.id}/contributions`).send({ account_id: acc.id, amount: 150_000 });
    expect(await balanceOf(u, acc.id)).toBe(before - 400_000);

    expect((await api(u).delete(`/api/goals/${g.id}`)).status).toBe(204);
    expect(await balanceOf(u, acc.id)).toBe(before);
    expect((await api(u).get(`/api/goals/${g.id}/contributions`)).status).toBe(404);
  });

  test('sửa mục tiêu', async () => {
    const g = await newGoal();
    const res = await api(u).put(`/api/goals/${g.id}`).send({ name: 'Mua MacBook', target_amount: 30_000_000, deadline: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Mua MacBook', target_amount: 30_000_000, deadline: null });
  });
});
