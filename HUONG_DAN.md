# Ứng dụng Flutter – Quản lý tài chính cá nhân (bản đầy đủ)

Chức năng:
- Đăng ký / đăng nhập (JWT, tự đăng nhập lại khi mở app)
- Giao dịch: danh sách theo tháng (nhóm theo ngày, cuộn tải thêm, kéo để làm mới, vuốt trái để xóa), thêm / sửa
- Ví: thêm / sửa / xóa, xem số dư, chuyển khoản giữa các ví
- Ngân sách: đặt hạn mức theo danh mục và theo tháng, thanh tiến độ, cảnh báo sắp hết / vượt mức
- Mục tiêu tiết kiệm: thêm / sửa / xóa, góp và rút tiền, hạn hoàn thành
- Thống kê: biểu đồ vành khuyên chi/thu theo danh mục, biểu đồ cột thu chi 12 tháng

## Cài đặt (làm một lần)

Yêu cầu: đã cài Flutter SDK và `flutter doctor` không còn lỗi đỏ ở mục Flutter + Chrome.
Mở terminal tại thư mục chứa `backend` (ví dụ C:\Users\Admin\Desktop), rồi:

```powershell
flutter create --project-name finance_app mobile
cd mobile
flutter pub add http provider shared_preferences
```

Sau đó:
1. Xóa thư mục `mobile\lib` mặc định, chép thư mục `lib` trong file zip vào `mobile\`.
   (Nếu đã chép bản trước đó rồi thì xóa `lib` cũ và chép đè bản này, vì bản này đã gồm tất cả.)
2. Xóa file `mobile\test\widget_test.dart` (file mẫu tham chiếu code cũ nên sẽ báo lỗi).

## Chạy

1. Bật backend trước (terminal khác, trong thư mục backend): `npm run dev`
2. Chạy app bằng Chrome (đơn giản nhất, không cần giả lập Android):

```powershell
flutter run -d chrome
```

Nếu báo lỗi, copy nguyên nội dung lỗi trong terminal gửi lại để được sửa.

## Chạy trên Android emulator / điện thoại thật

- Emulator: app tự dùng địa chỉ `10.0.2.2:3000`. Vì backend dùng http (không phải https), cần thêm
  `android:usesCleartextTraffic="true"` vào thẻ `<application ...>` trong
  `mobile/android/app/src/main/AndroidManifest.xml`.
- Điện thoại thật: sửa `lib/config.dart`, thay địa chỉ bằng IP LAN của máy tính
  (ví dụ `http://192.168.1.10:3000`); điện thoại và máy tính phải cùng Wi-Fi.

## Cấu trúc thư mục lib

| Thư mục | Vai trò |
|---|---|
| `services/api_client.dart` | Gọi API, tự gắn token, chuyển lỗi sang tiếng Việt |
| `providers/` | Quản lý trạng thái: Auth, Data (ví, giao dịch), Budget, Goal, Report |
| `models/` | Lớp dữ liệu khớp với JSON của backend |
| `screens/` | Các màn hình |
| `widgets/`, `utils/` | Thành phần dùng chung, hàm định dạng tiền/ngày |

## Luồng dữ liệu (để trả lời khi bảo vệ)

Màn hình (screens) -> gọi hàm của Provider -> Provider gọi ApiClient -> backend Express -> PostgreSQL.
Provider giữ dữ liệu và gọi `notifyListeners()`, các màn hình dùng `context.watch` nên tự vẽ lại.
