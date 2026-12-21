// Google Apps Script: nhận yêu cầu từ máy chủ API và gửi email bằng tài khoản Gmail chủ sở hữu script.
// Cách cài: https://script.google.com -> Dự án mới -> dán toàn bộ tệp này -> đổi SECRET bên dưới
// -> Triển khai -> Tùy chọn triển khai mới -> Loại: Ứng dụng web,
//    Thực thi với tư cách: Tôi, Người có quyền truy cập: Bất kỳ ai -> Triển khai -> cấp quyền.
// Chép URL ứng dụng web vào MAIL_SCRIPT_URL và SECRET vào MAIL_SCRIPT_SECRET (backend/.env và Render).

const SECRET = 'DOI_THANH_CHUOI_BI_MAT_CUA_BAN';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (!data.secret || data.secret !== SECRET) return reply({ ok: false, error: 'unauthorized' });
    if (!data.to || !data.subject || !data.text) return reply({ ok: false, error: 'missing fields' });

    MailApp.sendEmail({
      to: data.to,
      subject: data.subject,
      body: data.text,
      htmlBody: data.html || undefined,
      name: data.name || 'Quản lý tài chính',
    });
    return reply({ ok: true, remainingQuota: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
