import 'package:flutter/foundation.dart';
import '../models/goal.dart';
import '../services/api_client.dart';
import '../utils/format.dart';

class GoalProvider extends ChangeNotifier {
  final ApiClient _api = ApiClient.instance;

  List<SavingGoal> goals = [];
  bool loading = false;
  String? error;

  Future<void> load({bool reset = false}) async {
    if (reset) {
      goals = [];
      loading = true;
    }
    error = null;
    notifyListeners();
    try {
      final list = await _api.get('/api/goals') as List;
      goals = list.map((e) => SavingGoal.fromJson(e as Map<String, dynamic>)).toList();
    } on ApiException catch (e) {
      error = e.message;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> save({
    int? id,
    required String name,
    required int target,
    String? deadline,
  }) async {
    final body = {'name': name, 'target_amount': target, 'deadline': deadline};
    if (id == null) {
      await _api.post('/api/goals', body: body);
    } else {
      await _api.put('/api/goals/$id', body: body);
    }
    await load();
  }

  Future<void> remove(int id) async {
    await _api.delete('/api/goals/$id');
    await load();
  }

  /// [amount] > 0: góp thêm (trừ tiền ví [accountId]); < 0: rút bớt (cộng tiền về ví).
  Future<void> contribute(int id, int amount, {required int accountId}) async {
    await _api.post('/api/goals/$id/contributions', body: {
      'account_id': accountId,
      'amount': amount,
      'contribution_date': toIsoDate(DateTime.now()),
    });
    await load();
  }
}
