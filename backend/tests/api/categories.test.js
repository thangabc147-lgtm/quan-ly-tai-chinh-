// Test API: danh mục thu/chi.
const { createUser, api, category, createAccount, createTxn } = require('../helpers');

describe('Danh mục', () => {
  let u;
  beforeAll(async () => { u = await createUser(); });

  test('lọc danh mục theo loại', async () => {
    const res = await api(u).get('/api/categories?type=income');
    expect(res.body.map((c) => c.name).sort()).toEqual(['Lương', 'Thu nhập khác', 'Thưởng']);
  });

  test('tạo danh mục với màu và icon', async () => {
    const res = await api(u).post('/api/categories')
      .send({ name: 'Cà phê', type: 'expense', color: '#8D6E63', icon: 'local_cafe' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Cà phê', type: 'expense', color: '#8D6E63', icon: 'local_cafe' });
  });

  test('không truyền màu/icon -> dùng mặc định', async () => {
    const res = await api(u).post('/api/categories').send({ name: 'Linh tinh', type: 'expense' });
    expect(res.body).toMatchObject({ color: '#607D8B', icon: 'category' });
  });

  test('trùng tên trong cùng loại -> 409; cùng tên nhưng khác loại thì được', async () => {
    expect((await api(u).post('/api/categories').send({ name: 'Ăn uống', type: 'expense' })).status).toBe(409);
    expect((await api(u).post('/api/categories').send({ name: 'Ăn uống', type: 'income' })).status).toBe(201);
  });

  test('2 người dùng khác nhau có thể đặt trùng tên danh mục', async () => {
    const other = await createUser();
    expect((await api(other).post('/api/categories').send({ name: 'Cà phê', type: 'expense' })).status).toBe(201);
  });

  test.each([
    ['màu sai định dạng', { name: 'A', type: 'expense', color: 'red' }],
    ['loại không hợp lệ', { name: 'A', type: 'saving' }],
    ['tên rỗng', { name: '', type: 'expense' }],
  ])('%s -> 400', async (_, body) => {
    expect((await api(u).post('/api/categories').send(body)).status).toBe(400);
  });

  test('sửa tên, màu, icon', async () => {
    const c = (await api(u).post('/api/categories').send({ name: 'Gym', type: 'expense' })).body;
    const res = await api(u).put(`/api/categories/${c.id}`)
      .send({ name: 'Thể thao', type: 'expense', color: '#26A69A', icon: 'fitness_center' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Thể thao', color: '#26A69A', icon: 'fitness_center' });
  });

  test('đổi chi -> thu khi danh mục CHƯA dùng thì được', async () => {
    const c = (await api(u).post('/api/categories').send({ name: 'Bán đồ cũ', type: 'expense' })).body;
    const res = await api(u).put(`/api/categories/${c.id}`).send({ name: 'Bán đồ cũ', type: 'income' });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe('income');
  });

  test('đổi chi -> thu khi danh mục ĐÃ có giao dịch -> 400 (tránh sai báo cáo)', async () => {
    const acc = await createAccount(u, 'Ví', 100_000);
    const c = (await api(u).post('/api/categories').send({ name: 'Điện nước', type: 'expense' })).body;
    await createTxn(u, { account_id: acc.id, category_id: c.id, amount: 20_000 });

    const res = await api(u).put(`/api/categories/${c.id}`).send({ name: 'Điện nước', type: 'income' });
    expect(res.status).toBe(400);
  });

  test('đổi chi -> thu khi danh mục ĐÃ có ngân sách -> 400', async () => {
    const c = (await api(u).post('/api/categories').send({ name: 'Quần áo', type: 'expense' })).body;
    await api(u).post('/api/budgets').send({ category_id: c.id, month: '2026-11', limit_amount: 500_000 });
    const res = await api(u).put(`/api/categories/${c.id}`).send({ name: 'Quần áo', type: 'income' });
    expect(res.status).toBe(400);
  });

  test('xóa danh mục: giao dịch cũ vẫn còn và thành "chưa phân loại"', async () => {
    const acc = await createAccount(u, 'Ví 2', 100_000);
    const c = (await api(u).post('/api/categories').send({ name: 'Sẽ xóa', type: 'expense' })).body;
    const t = await createTxn(u, { account_id: acc.id, category_id: c.id, amount: 15_000 });

    expect((await api(u).delete(`/api/categories/${c.id}`)).status).toBe(204);
    const list = await api(u).get('/api/transactions?limit=100');
    const row = list.body.data.find((x) => x.id === t.id);
    expect(row).toMatchObject({ amount: 15_000, category_id: null, category_name: null });
  });

  test('sửa / xóa danh mục không tồn tại hoặc của người khác -> 404', async () => {
    const other = await createUser();
    const otherCat = await category(other, 'Ăn uống');
    expect((await api(u).delete(`/api/categories/${otherCat.id}`)).status).toBe(404);
    expect((await api(u).put(`/api/categories/${otherCat.id}`).send({ name: 'X', type: 'expense' })).status).toBe(404);
  });
});
