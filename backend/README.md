# Backend – Ứng dụng quản lý tài chính cá nhân

Express.js + PostgreSQL + JWT.

## Chạy nhanh bằng Docker (khuyên dùng)

```bash
docker compose up --build
```
API chạy tại http://localhost:3000 (kiểm tra: http://localhost:3000/health).
Bảng CSDL được tạo tự động từ `db/schema.sql` ở lần chạy đầu.
Nếu sửa schema và muốn tạo lại từ đầu: `docker compose down -v` rồi chạy lại.

## Chạy API trên máy (DB vẫn bằng Docker) – tiện khi debug trong VS Code

```bash
docker compose up -d db
cp .env.example .env        # Windows: copy .env.example .env
npm install
npm run dev
```

## Các API (trừ register, login, forgot-password, reset-password, đều cần header `Authorization: Bearer <token>`)

| Nhóm | Endpoint |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/password` |
| Quên mật khẩu | `POST /api/auth/forgot-password` (gửi mã OTP qua email, gửi qua Gmail bằng Google Apps Script, cần `MAIL_SCRIPT_URL` + `MAIL_SCRIPT_SECRET`), `POST /api/auth/reset-password` |
| Ví | `GET/POST /api/accounts`, `GET/PUT/DELETE /api/accounts/:id` |
| Danh mục | `GET(?type=)/POST /api/categories`, `PUT/DELETE /api/categories/:id` |
| Giao dịch | `GET(?from&to&account_id&category_id&type&page&limit)/POST /api/transactions`, `PUT/DELETE /api/transactions/:id` |
| Chuyển khoản | `POST /api/transfers` |
| Ngân sách | `GET(?month=YYYY-MM)/POST /api/budgets`, `PUT/DELETE /api/budgets/:id` |
| Mục tiêu tiết kiệm | `GET/POST /api/goals`, `PUT/DELETE /api/goals/:id`, `GET/POST /api/goals/:id/contributions` |
| Báo cáo | `GET /api/reports/summary?month=`, `/by-category?month=&type=`, `/cashflow?year=` |

## Thử nhanh bằng curl

```bash
# Đăng ký (trả về token)
curl -X POST localhost:3000/api/auth/register -H "Content-Type: application/json" \
  -d '{"email":"a@gmail.com","password":"123456","full_name":"Thang"}'

# Xem danh sách ví (thay TOKEN)
curl localhost:3000/api/accounts -H "Authorization: Bearer TOKEN"

# Thêm giao dịch chi 50.000đ (account_id, category_id lấy từ API ví/danh mục)
curl -X POST localhost:3000/api/transactions -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"account_id":1,"category_id":1,"type":"expense","amount":50000,"txn_date":"2026-10-15","note":"Ăn trưa"}'
```

## Quy ước thiết kế

- Số tiền là số nguyên (đồng), lưu BIGINT.
- Số dư ví được tính từ `initial_balance` và các giao dịch, không lưu cứng nên không bị lệch.
- Chuyển khoản = 2 dòng giao dịch (`transfer_out`, `transfer_in`) cùng `transfer_group_id`, tạo trong một transaction DB; báo cáo thu/chi bỏ qua hai loại này.
- Mọi truy vấn đều lọc theo `user_id` lấy từ JWT.
- Lỗi trả JSON dạng `{ "message": "...", "errors": [...] }`.

## Kiểm thử tự động (Jest + Supertest)

```powershell
npm test                 # chạy toàn bộ test
npm run test:coverage    # chạy test + báo cáo độ phủ (mở coverage/lcov-report/index.html)
npx jest tests/api/goals # chỉ chạy 1 nhóm
```

- Cần PostgreSQL **trên máy** (đọc `DATABASE_URL` trong `.env`). Mỗi lần chạy, test xóa và tạo lại
  schema riêng `test_api` từ `db/schema.sql`; dữ liệu thật trong schema `public` không bị đụng tới.
- Test **từ chối chạy** nếu `DATABASE_URL` không phải localhost (tránh chạy nhầm lên Supabase).
  Muốn dùng database khác thì đặt `TEST_DATABASE_URL`.
- Tính năng quét hóa đơn được test với Claude **giả lập** (mock): không tốn phí, không cần API key.
- Quên mật khẩu được test với dịch vụ email **giả lập**: không gửi email thật qua Brevo.

| Nhóm | File | Nội dung chính |
|---|---|---|
| Unit | `tests/unit/budgetStatus.test.js` | Ngưỡng ok / cảnh báo 80% / vượt ngân sách |
| Unit | `tests/unit/schemas.test.js` | Kiểm tra ngày, tháng, số tiền; "hôm nay" theo giờ Việt Nam |
| Unit | `tests/unit/mailer.test.js` | Gửi email qua Apps Script (giả lập), xử lý lỗi cấu hình / lỗi script / mất kết nối |
| API | `tests/api/auth.test.js` | Đăng ký, đăng nhập, token, đổi mật khẩu, chặn dò mật khẩu |
| API | `tests/api/passwordReset.test.js` | Quên mật khẩu: gửi mã, mã hết hạn / sai quá 5 lần / dùng 1 lần, chống spam |
| API | `tests/api/health.test.js` | `/health/db` kiểm tra database (dùng cho tác vụ giữ Supabase hoạt động) |
| API | `tests/api/accounts.test.js` | Ví, cách tính số dư, phân quyền giữa người dùng |
| API | `tests/api/transactions.test.js` | Thu/chi, kiểm tra dữ liệu, lọc + phân trang, chuyển khoản |
| API | `tests/api/categories.test.js` | Danh mục, chặn đổi loại khi đã dùng, xóa danh mục |
| API | `tests/api/budgets.test.js` | Ngân sách theo tháng, số đã chi, trạng thái |
| API | `tests/api/goals.test.js` | Mục tiêu tiết kiệm, góp/rút liên kết số dư ví |
| API | `tests/api/reports.test.js` | Tổng quan tháng, theo danh mục, dòng tiền 12 tháng |
| API | `tests/api/receipts.test.js` | Quét hóa đơn: kiểm tra ảnh, xử lý mọi kiểu kết quả AI |
