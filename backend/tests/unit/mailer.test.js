// Unit test: dịch vụ gửi email qua Gmail (Apps Script). fetch được giả lập, không gọi mạng thật.
const mailer = require('../../src/services/mailer');

const MAIL = { to: 'nguoidung@test.vn', subject: 'Tiêu đề', text: 'Nội dung', html: '<p>Nội dung</p>' };
const URL = 'https://script.google.com/macros/s/test/exec';
const reply = (status, body) => ({ ok: status < 400, status, text: async () => body });

describe('mailer (Gmail Apps Script)', () => {
  const realFetch = global.fetch;
  let errorSpy;

  beforeEach(() => {
    process.env.MAIL_SCRIPT_URL = URL;
    process.env.MAIL_SCRIPT_SECRET = 'bi-mat-gia';
    global.fetch = jest.fn();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    delete process.env.MAIL_SCRIPT_URL;
    delete process.env.MAIL_SCRIPT_SECRET;
    global.fetch = realFetch;
    errorSpy.mockRestore();
  });

  test('thiếu MAIL_SCRIPT_URL hoặc MAIL_SCRIPT_SECRET -> lỗi 503, không gọi script', async () => {
    delete process.env.MAIL_SCRIPT_SECRET;
    expect(() => mailer.assertConfigured()).toThrow(expect.objectContaining({ status: 503 }));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({ status: 503 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('gửi đúng URL, kèm secret và nội dung email', async () => {
    global.fetch.mockResolvedValue(reply(200, '{"ok":true}'));
    await mailer.sendMail(MAIL);

    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe(URL);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toMatchObject({
      secret: 'bi-mat-gia',
      to: 'nguoidung@test.vn',
      subject: 'Tiêu đề',
      text: 'Nội dung',
      html: '<p>Nội dung</p>',
    });
  });

  test('script báo lỗi (sai secret) hoặc trả trang HTML (chưa mở quyền truy cập) -> 502, không lộ chi tiết', async () => {
    global.fetch.mockResolvedValue(reply(200, '{"ok":false,"error":"unauthorized"}'));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({
      status: 502, message: 'Không gửi được email, vui lòng thử lại sau',
    });
    global.fetch.mockResolvedValue(reply(200, '<html>Sign in</html>'));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({ status: 502 });
  });

  test('mất kết nối tới Google -> 502', async () => {
    global.fetch.mockRejectedValue(new TypeError('fetch failed'));
    await expect(mailer.sendMail(MAIL)).rejects.toMatchObject({ status: 502 });
  });
});
