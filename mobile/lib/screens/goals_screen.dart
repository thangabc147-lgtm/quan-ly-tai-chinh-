import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/goal.dart';
import '../providers/data_provider.dart';
import '../providers/goal_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/app_dropdown.dart';
import '../widgets/error_view.dart';
import '../widgets/money_field.dart';

class GoalsScreen extends StatefulWidget {
  const GoalsScreen({super.key});

  @override
  State<GoalsScreen> createState() => _GoalsScreenState();
}

class _GoalsScreenState extends State<GoalsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<GoalProvider>().load(reset: true);
    });
  }

  Future<void> _delete(SavingGoal g) async {
    final provider = context.read<GoalProvider>();
    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Xóa mục tiêu "${g.name}"?'),
        content: const Text(
            'Toàn bộ lịch sử góp tiền của mục tiêu này cũng sẽ bị xóa, số tiền đã góp được trả lại về ví.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await provider.remove(g.id);
      await data.reload();
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _contribute(SavingGoal g, {required bool withdraw}) async {
    final provider = context.read<GoalProvider>();
    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final result = await showDialog<({int accountId, int amount})>(
      context: context,
      builder: (_) => _ContributionDialog(goal: g, withdraw: withdraw),
    );
    if (result == null) return;
    try {
      await provider.contribute(g.id, withdraw ? -result.amount : result.amount,
          accountId: result.accountId);
      await data.reload(); // cập nhật số dư ví và danh sách giao dịch
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  String? _deadlineText(SavingGoal g) {
    if (g.deadline == null) return null;
    final base = 'Hạn: ${formatDate(g.deadline!)}';
    if (g.completed) return base;
    final days = DateTime.parse(g.deadline!).difference(DateTime.now()).inDays;
    return days < 0 ? '$base · đã quá hạn' : '$base · còn $days ngày';
  }

  @override
  Widget build(BuildContext context) {
    final p = context.watch<GoalProvider>();

    if (p.loading && p.goals.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (p.error != null && p.goals.isEmpty) {
      return ErrorView(message: p.error!, onRetry: () => p.load(reset: true));
    }

    return RefreshIndicator(
      onRefresh: () => p.load(),
      child: p.goals.isEmpty
          ? ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: const [
                SizedBox(height: 120),
                Center(
                  child: Text(
                    'Chưa có mục tiêu tiết kiệm nào.\nBấm "Thêm mục tiêu" để bắt đầu.',
                    textAlign: TextAlign.center,
                  ),
                ),
              ],
            )
          : ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 88),
              children: [
                for (final g in p.goals) _goalCard(context, g),
              ],
            ),
    );
  }

  Widget _goalCard(BuildContext context, SavingGoal g) {
    final progress = (g.currentAmount / g.targetAmount).clamp(0.0, 1.0).toDouble();
    final color = g.completed ? Colors.green.shade600 : Theme.of(context).colorScheme.primary;
    final deadline = _deadlineText(g);

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 4, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(g.completed ? Icons.emoji_events : Icons.savings, color: color),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(g.name, style: Theme.of(context).textTheme.titleMedium),
                ),
                PopupMenuButton<String>(
                  onSelected: (v) =>
                      v == 'edit' ? showGoalDialog(context, goal: g) : _delete(g),
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'edit', child: Text('Sửa')),
                    PopupMenuItem(value: 'delete', child: Text('Xóa')),
                  ],
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  LinearProgressIndicator(
                    value: progress,
                    minHeight: 10,
                    color: color,
                    backgroundColor: Colors.grey.shade300,
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${formatMoney(g.currentAmount)} / ${formatMoney(g.targetAmount)}'),
                      Text('${g.percent}%',
                          style: TextStyle(color: color, fontWeight: FontWeight.bold)),
                    ],
                  ),
                  if (deadline != null) ...[
                    const SizedBox(height: 4),
                    Text(deadline, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ],
              ),
            ),
            Row(
              children: [
                TextButton.icon(
                  onPressed: () => _contribute(g, withdraw: false),
                  icon: const Icon(Icons.add),
                  label: const Text('Góp tiền'),
                ),
                TextButton.icon(
                  onPressed: g.currentAmount > 0
                      ? () => _contribute(g, withdraw: true)
                      : null,
                  icon: const Icon(Icons.remove),
                  label: const Text('Rút'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Hộp thoại thêm mục tiêu mới, hoặc sửa mục tiêu (khi truyền [goal]).
Future<void> showGoalDialog(BuildContext context, {SavingGoal? goal}) async {
  final provider = context.read<GoalProvider>();
  final messenger = ScaffoldMessenger.of(context);

  final result = await showDialog<Map<String, dynamic>>(
    context: context,
    builder: (_) => _GoalDialog(goal: goal),
  );
  if (result == null) return;

  try {
    await provider.save(
      id: goal?.id,
      name: result['name'] as String,
      target: result['target'] as int,
      deadline: result['deadline'] as String?,
    );
  } on ApiException catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(e.message)));
  }
}

class _GoalDialog extends StatefulWidget {
  final SavingGoal? goal;
  const _GoalDialog({this.goal});

  @override
  State<_GoalDialog> createState() => _GoalDialogState();
}

class _GoalDialogState extends State<_GoalDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late final TextEditingController _targetCtrl;
  String? _deadline; // "YYYY-MM-DD"

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.goal?.name ?? '');
    _targetCtrl = TextEditingController(text: widget.goal?.targetAmount.toString() ?? '');
    _deadline = widget.goal?.deadline;
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _targetCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _deadline != null ? DateTime.parse(_deadline!) : now,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _deadline = toIsoDate(picked));
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, {
      'name': _nameCtrl.text.trim(),
      'target': int.parse(_targetCtrl.text),
      'deadline': _deadline,
    });
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.goal == null ? 'Thêm mục tiêu' : 'Sửa mục tiêu'),
      content: SizedBox(
        width: 400,
        child: SingleChildScrollView(
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: _nameCtrl,
                  decoration: const InputDecoration(
                      labelText: 'Tên mục tiêu (ví dụ: Mua laptop)',
                      border: OutlineInputBorder()),
                  validator: (v) =>
                      (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tên mục tiêu' : null,
                ),
                const SizedBox(height: 16),
                MoneyField(controller: _targetCtrl, label: 'Số tiền cần tiết kiệm (₫)'),
                const SizedBox(height: 16),
                ListTile(
                  shape: RoundedRectangleBorder(
                    side: const BorderSide(color: Colors.grey),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  leading: const Icon(Icons.event),
                  title: Text(
                      _deadline == null ? 'Hạn hoàn thành (không bắt buộc)' : formatDate(_deadline!)),
                  trailing: _deadline == null
                      ? null
                      : IconButton(
                          icon: const Icon(Icons.clear),
                          onPressed: () => setState(() => _deadline = null),
                        ),
                  onTap: _pickDeadline,
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Hủy')),
        FilledButton(onPressed: _submit, child: const Text('Lưu')),
      ],
    );
  }
}

/// Chọn ví và nhập số tiền góp (hoặc rút). Trả về ví + số tiền dương; màn hình gọi tự đổi dấu khi rút.
/// Góp: tiền chuyển từ ví sang mục tiêu. Rút: tiền chuyển từ mục tiêu về ví.
class _ContributionDialog extends StatefulWidget {
  final SavingGoal goal;
  final bool withdraw;
  const _ContributionDialog({required this.goal, required this.withdraw});

  @override
  State<_ContributionDialog> createState() => _ContributionDialogState();
}

class _ContributionDialogState extends State<_ContributionDialog> {
  final _formKey = GlobalKey<FormState>();
  final _amountCtrl = TextEditingController();
  int? _accountId;

  @override
  void initState() {
    super.initState();
    final accounts = context.read<DataProvider>().accounts;
    if (accounts.isNotEmpty) _accountId = accounts.first.id;
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.of(context);
    final accounts = context.read<DataProvider>().accounts;
    final account = accounts.where((a) => a.id == _accountId).firstOrNull;
    if (account == null) {
      messenger.showSnackBar(const SnackBar(content: Text('Vui lòng chọn ví')));
      return;
    }
    final amount = int.parse(_amountCtrl.text);
    if (widget.withdraw && amount > widget.goal.currentAmount) {
      messenger.showSnackBar(const SnackBar(
          content: Text('Số tiền rút vượt quá số đã tiết kiệm')));
      return;
    }
    if (!widget.withdraw && amount > account.balance) {
      messenger.showSnackBar(const SnackBar(content: Text('Số dư ví không đủ')));
      return;
    }
    Navigator.pop(context, (accountId: account.id, amount: amount));
  }

  @override
  Widget build(BuildContext context) {
    final accounts = context.watch<DataProvider>().accounts;
    return AlertDialog(
      title: Text(widget.withdraw ? 'Rút bớt' : 'Góp tiền'),
      content: SizedBox(
        width: 400,
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(widget.goal.name, style: Theme.of(context).textTheme.titleSmall),
              if (widget.withdraw)
                Text('Hiện có: ${formatMoney(widget.goal.currentAmount)}',
                    style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 16),
              AppDropdown<int>(
                label: widget.withdraw ? 'Rút về ví' : 'Lấy tiền từ ví',
                value: _accountId,
                items: [
                  for (final a in accounts)
                    DropdownMenuItem(
                        value: a.id, child: Text('${a.name} (${formatMoney(a.balance)})')),
                ],
                onChanged: (v) => setState(() => _accountId = v),
              ),
              const SizedBox(height: 16),
              MoneyField(controller: _amountCtrl),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Hủy')),
        FilledButton(onPressed: _submit, child: Text(widget.withdraw ? 'Rút' : 'Góp')),
      ],
    );
  }
}
