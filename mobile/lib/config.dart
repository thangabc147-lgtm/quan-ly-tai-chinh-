import 'package:flutter/foundation.dart';

/// Địa chỉ backend, có thể đổi lúc chạy mà không cần sửa code:
///   flutter run --dart-define=API_URL=http://192.168.1.10:3000
///
/// Nếu không truyền API_URL thì tự chọn theo nền tảng:
/// - Chrome / Windows desktop: http://localhost:3000
/// - Android emulator: http://10.0.2.2:3000 (địa chỉ máy tính nhìn từ emulator)
/// - Điện thoại thật: bắt buộc truyền API_URL là IP LAN của máy tính (cùng Wi-Fi)
const String _apiUrlFromEnv = String.fromEnvironment('API_URL');

String get apiBaseUrl {
  if (_apiUrlFromEnv.isNotEmpty) {
    // Bỏ dấu "/" ở cuối để ghép với path dạng "/api/..." không bị "//"
    return _apiUrlFromEnv.endsWith('/')
        ? _apiUrlFromEnv.substring(0, _apiUrlFromEnv.length - 1)
        : _apiUrlFromEnv;
  }
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000';
  }
  return 'http://localhost:3000';
}
