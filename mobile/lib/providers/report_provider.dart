import 'package:flutter/foundation.dart';
import '../models/report.dart';
import '../services/api_client.dart';
import '../utils/format.dart';

class ReportProvider extends ChangeNotifier {
  final ApiClient _api = ApiClient.instance;

  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  int year = DateTime.now().year;
  String type = 'expense'; // expense | income (cho biểu đồ theo danh mục)

  List<CategoryStat> stats = [];
  List<MonthlyFlow> flows = [];
  Map<String, dynamic> summary = {};
  bool loading = false;
  String? error;

  int get income => (summary['income'] as num?)?.toInt() ?? 0;
  int get expense => (summary['expense'] as num?)?.toInt() ?? 0;
  int get net => income - expense;

  Future<void> load({bool reset = false}) async {
    if (reset) {
      stats = [];
      flows = [];
      summary = {};
      loading = true;
    }
    error = null;
    notifyListeners();
    try {
      await Future.wait([_loadStats(), _loadFlows(), _loadSummary()]);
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

  Future<void> changeYear(int delta) async {
    year += delta;
    notifyListeners();
    await load();
  }

  Future<void> setType(String value) async {
    type = value;
    notifyListeners();
    await load();
  }

  Future<void> _loadStats() async {
    final list = await _api.get('/api/reports/by-category',
        query: {'month': monthKey(month), 'type': type}) as List;
    stats = list.map((e) => CategoryStat.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> _loadFlows() async {
    final list = await _api.get('/api/reports/cashflow', query: {'year': year}) as List;
    flows = list.map((e) => MonthlyFlow.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> _loadSummary() async {
    final data = await _api.get('/api/reports/summary', query: {'month': monthKey(month)});
    summary = Map<String, dynamic>.from(data as Map);
  }
}
