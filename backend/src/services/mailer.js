// Gửi email qua Gmail bằng Google Apps Script (Web App), gọi bằng HTTPS.
// Không dùng SMTP vì Render gói miễn phí chặn các cổng SMTP. Gmail cá nhân cho gửi ~100 email/ngày.
// Cấu hình: MAIL_SCRIPT_URL (URL Web App, dạng https://script.google.com/macros/s/.../exec)
//           MAIL_SCRIPT_SECRET (chuỗi bí mật, trùng với SECRET trong script; chặn người lạ gọi script).
// Mã nguồn script: backend/scripts/gmail-mailer.gs
const AppError = require('../utils/AppError');

/** Ném 503 nếu máy chủ chưa cấu hình gửi email. */
function assertConfigured() {
  if (!process.env.MAIL_SCRIPT_URL || !process.env.MAIL_SCRIPT_SECRET) {
    throw new AppError(503, 'Máy chủ chưa cấu hình gửi email (thiếu MAIL_SCRIPT_URL hoặc MAIL_SCRIPT_SECRET)');
  }
}

/**
 * @param {{to: string, subject: string, text: string, html: string}} mail
 */
async function sendMail({ to, subject, text, html }) {
  assertConfigured();
  let res;
  try {
    // Apps Script trả 302 sang script.googleusercontent.com; fetch tự đi theo và đọc kết quả JSON.
    res = await fetch(process.env.MAIL_SCRIPT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.MAIL_SCRIPT_SECRET,
        to,
        subject,
        text,
        html,
        name: process.env.MAIL_FROM_NAME || 'Quản lý tài chính',
      }),
      redirect: 'follow',
      signal: AbortSignal.timeout(20 * 1000),
    });
  } catch (err) {
    console.error('Gmail script: không kết nối được', err.message);
    throw new AppError(502, 'Không gửi được email, vui lòng thử lại sau');
  }

  const body = await res.text().catch(() => '');
  let result = null;
  try {
    result = JSON.parse(body);
  } catch {
    // Không phải JSON: thường do Web App chưa đặt quyền truy cập "Bất kỳ ai" (Google trả trang đăng nhập)
  }
  if (!res.ok || !result || result.ok !== true) {
    // Ghi log chi tiết cho người quản trị (sai secret, hết hạn mức gửi...), không trả cho client
    console.error(`Gmail script: lỗi ${res.status}`, result ? result.error : body.slice(0, 300));
    throw new AppError(502, 'Không gửi được email, vui lòng thử lại sau');
  }
}

module.exports = { assertConfigured, sendMail };
