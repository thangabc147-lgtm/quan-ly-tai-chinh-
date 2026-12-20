// Test API kiểm tra tình trạng máy chủ và database (dùng cho tác vụ giữ Supabase hoạt động).
const db = require('../../src/config/db');
const { app, request } = require('../helpers');

describe('GET /health/db', () => {
  test('database kết nối được -> 200', async () => {
    const res = await request(app).get('/health/db');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  test('database lỗi -> 503, không lộ chi tiết lỗi', async () => {
    const spy = jest.spyOn(db, 'query').mockRejectedValueOnce(new Error('password authentication failed'));
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/health/db');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', db: 'unreachable' });
    spy.mockRestore();
    errSpy.mockRestore();
  });

  test('/health (Render dùng để kiểm tra) không cần database', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
  });
});
