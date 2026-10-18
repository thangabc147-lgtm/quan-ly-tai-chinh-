# Quản lý tài chính cá nhân

Ứng dụng quản lý tài chính cá nhân gồm:

- `mobile/`: app Flutter (giao dịch, ví, ngân sách, mục tiêu tiết kiệm, thống kê)
- `backend/`: API Node.js (Express) + PostgreSQL

## Chạy nhanh

```powershell
# 1. Backend
cd backend
copy .env.example .env
docker compose up -d db   # hoặc tự cài PostgreSQL
npm install
npm run dev

# 2. App (terminal khác)
cd mobile
flutter pub get
flutter run -d chrome
```

Hướng dẫn chi tiết: xem [HUONG_DAN.md](HUONG_DAN.md).
