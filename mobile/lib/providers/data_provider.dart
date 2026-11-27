import 'dart:convert';
import 'package:flutter/foundation.dart' hide Category;
import '../models/account.dart';
import '../models/category.dart';
import '../models/transaction.dart';
import '../services/api_client.dart';
import '../utils/format.dart';

/// Dữ liệu chính của app: ví, danh mục, giao dịch theo tháng, tổng quan tháng.
/// Các hàm thêm/sửa/xóa có thể ném ApiException -> màn hình bắt lỗi và hiện SnackBar.
class DataProvider extends ChangeNotifier {
  final ApiClient _api = ApiClient.instance;
  static const int _limit = 20;

  List<Account> accounts = [];
  List<Category> categories = [];
  List<TransactionItem> transactions = [];
  Map<String, dynamic> summary = {};
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);

  bool loading = false;
  bool loadingMore = false;
  bool hasMore = true;
  String? error;
  int _page = 1;

  int get income => (summary['income'] as num?)?.toInt() ?? 0;
  int get expense => (summary['expense'] as num?)?.toInt() ?? 0;
  int get net => income - expense;
  int get totalBalance => accounts.fold(0, (sum, a) => sum + a.balance);

  void clear() {
    accounts = [];
    categories = [];
    transactions = [];
    summary = {};
    error = null;
    hasMore = true;
    _page = 1;
    notifyListeners();
  }

  /// Tải toàn bộ dữ liệu lần đầu (hiện vòng xoay toàn màn hình).
  Future<void> loadAll() async {
    accounts = [];
    categories = [];
    transactions = [];
    summary = {};
    loading = true;
    error = null;
    notifyListeners();
    try {
      await Future.wait([
        _loadAccounts(),
        _loadCategories(),
        _loadSummary(),
        _loadTransactions(reset: true),
      ]);
    } on ApiException catch (e) {
      error = e.message;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  /// Tải lại danh sách (kéo để làm mới, hoặc sau khi thêm/sửa/xóa).
  Future<void> reload() async {
    try {
      error = null;
      await Future.wait([_loadAccounts(), _loadSummary(), _loadTransactions(reset: true)]);
    } on ApiException catch (e) {
      error = e.message;
    }
    notifyListeners();
  }

  Future<void> changeMonth(int delta) async {
    month = DateTime(month.year, month.month + delta);
    notifyListeners();
    await reload();
  }

  /// Cuộn xuống cuối danh sách thì tải thêm trang tiếp theo.
  Future<void> loadMore() async {
    if (loading || loadingMore || !hasMore) return;
    loadingMore = true;
    notifyListeners();
    _page++;
    try {
      await _loadTransactions();
    } on ApiException {
      _page--;
    } finally {
      loadingMore = false;
      notifyListeners();
    }
  }

  // ---------- Giao dịch ----------

  Future<void> saveTransaction({int? id, required Map<String, dynamic> body}) async {
    if (id == null) {
      await _api.post('/api/transactions', body: body);
    } else {
      await _api.put('/api/transactions/$id', body: body);
    }
    _jumpToMonthOf(body['txn_date'] as String);
    await reload();
  }

  Future<void> deleteTransaction(TransactionItem t) async {
    // Bỏ khỏi danh sách ngay cho mượt (chuyển khoản thì bỏ cả 2 dòng cùng nhóm)
    transactions = transactions
        .where((x) =>
            x.id != t.id && (t.transferGroupId == null || x.transferGroupId != t.transferGroupId))
        .toList();
    notifyListeners();
    try {
      await _api.delete('/api/transactions/${t.id}');
    } finally {
      await reload(); // đồng bộ lại với server, kể cả khi xóa thất bại
    }
  }

  Future<void> createTransfer(Map<String, dynamic> body) async {
    await _api.post('/api/transfers', body: body);
    _jumpToMonthOf(body['txn_date'] as String);
    await reload();
  }

  // ---------- Ví ----------

  Future<void> saveAccount({
    int? id,
    required String name,
    required String type,
    required int initialBalance,
  }) async {
    final body = {'name': name, 'type': type, 'initial_balance': initialBalance};
    if (id == null) {
      await _api.post('/api/accounts', body: body);
    } else {
      await _api.put('/api/accounts/$id', body: body);
    }
    await reload();
  }

  Future<void> deleteAccount(int id) async {
    await _api.delete('/api/accounts/$id');
    await reload();
  }

  // ---------- Quét hóa đơn ----------

  /// Gửi ảnh hóa đơn lên server để đọc. Trả về các trường gợi ý (có thể null):
  /// amount, txn_date, merchant, note, category_id. Không tạo giao dịch nào.
  Future<Map<String, dynamic>> scanReceipt(Uint8List imageBytes) async {
    final res = await _api.post(
      '/api/receipts/scan',
      body: {'image': base64Encode(imageBytes)},
      timeout: const Duration(seconds: 60), // AI đọc ảnh lâu hơn request thường
    );
    return Map<String, dynamic>.from(res as Map);
  }

  // ---------- Danh mục ----------

  Future<void> saveCategory({int? id, required Map<String, dynamic> body}) async {
    if (id == null) {
      await _api.post('/api/categories', body: body);
    } else {
      await _api.put('/api/categories/$id', body: body);
    }
    await _reloadAfterCategoryChange();
  }

  Future<void> deleteCategory(int id) async {
    await _api.delete('/api/categories/$id');
    await _reloadAfterCategoryChange();
  }

  /// Tên/màu/icon danh mục hiện trong danh sách giao dịch nên tải lại cả hai.
  Future<void> _reloadAfterCategoryChange() async {
    await _loadCategories();
    await reload(); // reload() đã gọi notifyListeners()
  }

  // ---------- Nội bộ ----------

  void _jumpToMonthOf(String isoDate) {
    final d = DateTime.parse(isoDate);
    month = DateTime(d.year, d.month);
  }

  Future<void> _loadAccounts() async {
    final list = await _api.get('/api/accounts') as List;
    accounts = list.map((e) => Account.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> _loadCategories() async {
    final list = await _api.get('/api/categories') as List;
    categories = list.map((e) => Category.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> _loadSummary() async {
    final data = await _api.get('/api/reports/summary', query: {'month': monthKey(month)});
    summary = Map<String, dynamic>.from(data as Map);
  }

  Future<void> _loadTransactions({bool reset = false}) async {
    if (reset) {
      _page = 1;
      hasMore = true;
    }
    final lastDay = DateTime(month.year, month.month + 1, 0).day;
    final res = await _api.get('/api/transactions', query: {
      'from': '${monthKey(month)}-01',
      'to': '${monthKey(month)}-${lastDay.toString().padLeft(2, '0')}',
      'page': _page,
      'limit': _limit,
    }) as Map<String, dynamic>;

    final items = (res['data'] as List)
        .map((e) => TransactionItem.fromJson(e as Map<String, dynamic>))
        .toList();
    final total = (res['pagination']['total'] as num).toInt();

    transactions = reset ? items : [...transactions, ...items];
    hasMore = transactions.length < total;
  }
}
