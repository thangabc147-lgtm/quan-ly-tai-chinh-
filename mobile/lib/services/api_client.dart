import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config.dart';

/// Lỗi trả về từ API hoặc lỗi kết nối, message đã là tiếng Việt để hiển thị thẳng cho người dùng.
class ApiException implements Exception {
  final String message;
  final int? status;
  ApiException(this.message, [this.status]);

  @override
  String toString() => message;
}

/// Gọi REST API của backend. Tự gắn token JWT vào mọi request.
class ApiClient {
  ApiClient._();
  static final ApiClient instance = ApiClient._();

  String? token;

  /// Được gọi khi server trả 401 lúc đang có token (token hết hạn) để app tự đăng xuất.
  void Function()? onUnauthorized;

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) =>
      _send('GET', path, query: query);
  Future<dynamic> post(String path, {Object? body, Duration? timeout}) =>
      _send('POST', path, body: body, timeout: timeout);
  Future<dynamic> put(String path, {Object? body}) => _send('PUT', path, body: body);
  Future<dynamic> delete(String path) => _send('DELETE', path);

  Future<dynamic> _send(
    String method,
    String path, {
    Map<String, dynamic>? query,
    Object? body,
    Duration? timeout,
  }) async {
    final params = <String, String>{};
    query?.forEach((k, v) {
      if (v != null) params[k] = v.toString();
    });
    final uri = Uri.parse('$apiBaseUrl$path')
        .replace(queryParameters: params.isEmpty ? null : params);

    final request = http.Request(method, uri);
    request.headers['Content-Type'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) request.body = jsonEncode(body);

    http.Response response;
    try {
      final streamed = await request.send().timeout(timeout ?? const Duration(seconds: 15));
      response = await http.Response.fromStream(streamed);
    } on TimeoutException {
      throw ApiException('Máy chủ phản hồi quá lâu, vui lòng thử lại.');
    } catch (_) {
      throw ApiException('Không kết nối được máy chủ. Hãy kiểm tra backend đã chạy chưa.');
    }

    dynamic data;
    if (response.bodyBytes.isNotEmpty) {
      try {
        data = jsonDecode(utf8.decode(response.bodyBytes));
      } catch (_) {
        data = null;
      }
    }

    if (response.statusCode >= 200 && response.statusCode < 300) return data;

    if (response.statusCode == 401 && token != null) onUnauthorized?.call();
    throw ApiException(_messageOf(data, response.statusCode), response.statusCode);
  }

  String _messageOf(dynamic data, int status) {
    if (data is Map) {
      var msg = (data['message'] ?? 'Đã xảy ra lỗi ($status)').toString();
      final errors = data['errors'];
      if (errors is List && errors.isNotEmpty && errors.first is Map) {
        final first = errors.first as Map;
        if (first['message'] != null) msg = '$msg: ${first['message']}';
      }
      return msg;
    }
    return 'Đã xảy ra lỗi ($status)';
  }
}
