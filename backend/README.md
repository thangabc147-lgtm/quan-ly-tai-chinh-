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

## Các API (trừ /api/auth/register và /login, đều cần header `Authorization: Bearer <token>`)

| Nhóm | Endpoint |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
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
