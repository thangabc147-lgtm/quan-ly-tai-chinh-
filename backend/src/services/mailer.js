// Gửi email qua Brevo (API HTTP, gói miễn phí ~300 email/ngày).
// Cấu hình: BREVO_API_KEY và MAIL_FROM (địa chỉ người gửi đã xác minh trong Brevo -> Senders).
const AppError = require('../utils/AppError');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/** Ném 503 nếu máy chủ chưa cấu hình gửi email. */
function assertConfigured() {
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) {
    throw new AppError(503, 'Máy chủ chưa cấu hình gửi email (thiếu BREVO_API_KEY hoặc MAIL_FROM)');
  }
}

/**
 * @param {{to: string, subject: string, text: string, html: string}} mail
 */
async function sendMail({ to, subject, text, html }) {
  assertConfigured();
  let res;
  try {
    res = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM, name: process.env.MAIL_FROM_NAME || 'Quản lý tài chính' },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10 * 1000),
    });
  } catch (err) {
    console.error('Brevo: không kết nối được', err.message);
    throw new AppError(502, 'Không gửi được email, vui lòng thử lại sau');
  }
  if (!res.ok) {
    // Ghi log chi tiết cho người quản trị (sai API key, người gửi chưa xác minh...), không trả cho client
    console.error(`Brevo: lỗi ${res.status}`, await res.text().catch(() => ''));
    throw new AppError(502, 'Không gửi được email, vui lòng thử lại sau');
  }
}

module.exports = { assertConfigured, sendMail };
