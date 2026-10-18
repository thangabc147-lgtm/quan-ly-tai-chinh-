import 'package:flutter/foundation.dart';
import '../models/budget.dart';
import '../services/api_client.dart';
import '../utils/format.dart';

class BudgetProvider extends ChangeNotifier {
  final ApiClient _api = ApiClient.instance;

  List<Budget> budgets = [];
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  bool loading = false;
  String? error;

  int get exceededCount => budgets.where((b) => b.status == 'exceeded').length;
  int get warningCount => budgets.where((b) => b.status == 'warning').length;

  /// [reset] = true: xóa dữ liệu cũ và hiện vòng xoay (dùng khi mở màn hình).
  Future<void> load({bool reset = false}) async {
    if (reset) {
      budgets = [];
      loading = true;
    }
    error = null;
    notifyListeners();
    try {
      final list = await _api.get('/api/budgets', query: {'month': monthKey(month)}) as List;
      budgets = list.map((e) => Budget.fromJson(e as Map<String, dynamic>)).toList();
    } on ApiException catch (e) {
      error = e.message;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> changeMonth(int delta) async {
    month = DateTime(month.year, month.month + delta);
    notifyListeners();
    await load();
  }

  /// Tạo mới, hoặc cập nhật hạn mức nếu danh mục đã có ngân sách tháng này.
  Future<void> save({required int categoryId, required int limit}) async {
    await _api.post('/api/budgets', body: {
      'category_id': categoryId,
      'month': monthKey(month),
      'limit_amount': limit,
    });
    await load();
  }

  Future<void> updateLimit(int id, int limit) async {
    await _api.put('/api/budgets/$id', body: {'limit_amount': limit});
    await load();
  }

  Future<void> remove(int id) async {
    await _api.delete('/api/budgets/$id');
    await load();
  }
}
