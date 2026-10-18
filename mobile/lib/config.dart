import 'package:flutter/foundation.dart';

/// Địa chỉ backend.
/// - Chrome / Windows desktop: localhost
/// - Android emulator: 10.0.2.2 (địa chỉ máy tính nhìn từ emulator)
/// - Điện thoại thật: đổi thành IP LAN của máy tính, ví dụ 'http://192.168.1.10:3000'
String get apiBaseUrl {
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000';
  }
  return 'http://localhost:3000';
}
