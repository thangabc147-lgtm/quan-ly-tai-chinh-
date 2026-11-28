// Hàm dùng chung cho các test API.
const request = require('supertest');
const app = require('../src/app');

let seq = 0;

/** Đăng ký 1 người dùng mới (email không trùng) và trả về token + header Authorization. */
async function createUser(overrides = {}) {
  seq += 1;
  const body = {
    full_name: 'Người dùng test',
    email: `user${Date.now()}_${seq}_${Math.random().toString(36).slice(2, 7)}@test.vn`,
    password: 'matkhau123',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`Đăng ký thất bại: ${res.status} ${JSON.stringify(res.body)}`);
  return {
    ...body,
    user: res.body.user,
    token: res.body.token,
    auth: { Authorization: `Bearer ${res.body.token}` },
  };
}

/** Client gọi API đã gắn sẵn token: api(u).get('/api/accounts') ... */
function api(u) {
  const wrap = (method) => (url) => request(app)[method](url).set(u.auth);
  return { get: wrap('get'), post: wrap('post'), put: wrap('put'), delete: wrap('delete') };
}

/** Lấy danh mục mặc định theo tên (vd 'Ăn uống', 'Lương'). */
async function category(u, name) {
  const res = await api(u).get('/api/categories');
  const c = res.body.find((x) => x.name === name);
  if (!c) throw new Error(`Không có danh mục "${name}"`);
  return c;
}

/** Tạo ví mới và trả về object ví. */
async function createAccount(u, name = 'Ví test', initialBalance = 0, type = 'cash') {
  const res = await api(u).post('/api/accounts').send({ name, type, initial_balance: initialBalance });
  if (res.status !== 201) throw new Error(`Tạo ví thất bại: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Tạo giao dịch thu/chi. */
async function createTxn(u, { account_id, category_id, type = 'expense', amount = 10000, txn_date = '2026-11-15', note }) {
  const res = await api(u).post('/api/transactions').send({ account_id, category_id, type, amount, txn_date, note });
  if (res.status !== 201) throw new Error(`Tạo giao dịch thất bại: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Số dư hiện tại của 1 ví. */
async function balanceOf(u, accountId) {
  const res = await api(u).get(`/api/accounts/${accountId}`);
  return res.body.balance;
}

module.exports = { app, request, createUser, api, category, createAccount, createTxn, balanceOf };
