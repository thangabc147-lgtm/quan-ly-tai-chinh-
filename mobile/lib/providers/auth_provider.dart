 import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/api_client.dart';

enum AuthStatus { unknown, authenticated, unauthenticated }

/// Quản lý đăng nhập: lưu token vào máy để lần sau mở app không phải đăng nhập lại.
class AuthProvider extends ChangeNotifier {
  static const _tokenKey = 'token';

  AuthStatus status = AuthStatus.unknown;
  Map<String, dynamic>? user;
  bool busy = false;
  String? error;

  AuthProvider() {
    ApiClient.instance.onUnauthorized = _expireSession;
  }

  String get displayName => (user?['full_name'] ?? user?['email'] ?? '') as String;

  /// Gọi khi mở app: nếu có token đã lưu thì xác thực lại với server.
  Future<void> tryAutoLogin() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString(_tokenKey);
    if (token == null) {
      status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }
    ApiClient.instance.token = token;
    try {
      user = Map<String, dynamic>.from(await ApiClient.instance.get('/api/auth/me'));
      status = AuthStatus.authenticated;
    } on ApiException {
      // Token hết hạn hoặc server không phản hồi -> quay về màn hình đăng nhập
      ApiClient.instance.token = null;
      status = AuthStatus.unauthenticated;
    }
    notifyListeners();
  }

  Future<bool> login(String email, String password) =>
      _authenticate('/api/auth/login', {'email': email, 'password': password});

  Future<bool> register(String fullName, String email, String password) => _authenticate(
      '/api/auth/register', {'full_name': fullName, 'email': email, 'password': password});

  Future<bool> _authenticate(String path, Map<String, dynamic> body) async {
    busy = true;
    error = null;
    notifyListeners();
    try {
      final data = await ApiClient.instance.post(path, body: body);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, data['token'] as String);
      ApiClient.instance.token = data['token'] as String;
      user = Map<String, dynamic>.from(data['user'] as Map);
      busy = false;
      status = AuthStatus.authenticated; // MyApp tự chuyển sang màn hình chính
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      error = e.message;
      busy = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    ApiClient.instance.token = null;
    user = null;
    status = AuthStatus.unauthenticated;
    notifyListeners();
  }

  /// Đổi mật khẩu. Ném ApiException (vd sai mật khẩu hiện tại) để màn hình hiển thị.
  Future<void> changePassword(String currentPassword, String newPassword) async {
    await ApiClient.instance.put('/api/auth/password', body: {
      'current_password': currentPassword,
      'new_password': newPassword,
    });
  }

  /// Quên mật khẩu bước 1: yêu cầu server gửi mã OTP 6 số tới email.
  Future<void> requestPasswordReset(String email) async {
    await ApiClient.instance.post('/api/auth/forgot-password', body: {'email': email});
  }

  /// Quên mật khẩu bước 2: nhập mã OTP và mật khẩu mới.
  Future<void> resetPassword(String email, String code, String newPassword) async {
    await ApiClient.instance.post('/api/auth/reset-password', body: {
      'email': email,
      'code': code,
      'new_password': newPassword,
    });
  }

  void _expireSession() {
    if (status == AuthStatus.unauthenticated) return;
    logout();
  }

  void clearError() {
    error = null;
    notifyListeners();
  }
}
