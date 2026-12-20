// Unit test: dịch vụ gửi email qua Brevo (fetch được giả lập, không gọi mạng thật).
const mailer = require('../../src/services/mailer');

const MAIL = { to: 'nguoidung@test.vn', subject: 'Tiêu đề', text: 'Nội dung', html: '<p>Nội dung</p>' };

describe('mailer (Brevo)', () => {
  const realFetch = global.fetch;
  let errorSpy;

  beforeEach(() => {
    process.env.BREVO_API_KEY = 'khoa-gia';
    process.env.MAIL_FROM = 'noreply@test.vn';
    global.fetch = jest.fn();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.MAIL_FROM;
    global.fetch = realFetch;
    errorSpy.mockRestore();
  });

  test('thiếu BREVO_API_KEY hoặc MAIL_FROM -> lỗi 503, không gọi Brevo', async () => {
    delete process.env.MAIL_FROM;
    expect(() => mailer.assertConfigured()).toThrow(expect.objectContaining({ status: 503 }));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({ status: 503 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('gửi đúng API, đúng header và nội dung email', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 201 });
    await mailer.sendMail(MAIL);

    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(opts.method).toBe('POST');
    expect(opts.headers['api-key']).toBe('khoa-gia');
    expect(JSON.parse(opts.body)).toMatchObject({
      sender: { email: 'noreply@test.vn' },
      to: [{ email: 'nguoidung@test.vn' }],
      subject: 'Tiêu đề',
      textContent: 'Nội dung',
      htmlContent: '<p>Nội dung</p>',
    });
  });

  test('Brevo trả lỗi (vd sai API key) -> 502, không lộ chi tiết cho client', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 401, text: async () => '{"code":"unauthorized"}' });
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({
      status: 502, message: 'Không gửi được email, vui lòng thử lại sau',
    });
  });

  test('mất kết nối tới Brevo -> 502', async () => {
    global.fetch.mockRejectedValue(new TypeError('fetch failed'));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({ status: 502 });
  });
});
