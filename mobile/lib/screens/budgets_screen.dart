import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/budget.dart';
import '../models/category.dart';
import '../providers/budget_provider.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/app_dropdown.dart';
import '../widgets/error_view.dart';
import '../widgets/money_field.dart';
import '../widgets/month_bar.dart';

Color _statusColor(String status) {
  switch (status) {
    case 'exceeded':
      return Colors.red.shade600;
    case 'warning':
      return Colors.orange.shade700;
    default:
      return Colors.green.shade600;
  }
}

class BudgetsScreen extends StatefulWidget {
  const BudgetsScreen({super.key});

  @override
  State<BudgetsScreen> createState() => _BudgetsScreenState();
}

class _BudgetsScreenState extends State<BudgetsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<BudgetProvider>().load(reset: true);
    });
  }

  Future<void> _delete(Budget b) async {
    final provider = context.read<BudgetProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Xóa ngân sách "${b.categoryName}"?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await provider.remove(b.id);
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.watch<BudgetProvider>();

    if (p.loading && p.budgets.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (p.error != null && p.budgets.isEmpty) {
      return ErrorView(message: p.error!, onRetry: () => p.load(reset: true));
    }

    return Column(
      children: [
        MonthBar(month: p.month, onChange: p.changeMonth),
        if (p.exceededCount > 0 || p.warningCount > 0)
          _AlertBanner(exceeded: p.exceededCount, warning: p.warningCount),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => p.load(),
            child: p.budgets.isEmpty
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 120),
                      Center(
                        child: Text(
                          'Chưa đặt ngân sách cho tháng này.\nBấm "Đặt ngân sách" để bắt đầu.',
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  )
                : ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 88),
                    children: [
                      for (final b in p.budgets)
                        _BudgetCard(
                          budget: b,
                          onEdit: () => showBudgetDialog(context, budget: b),
                          onDelete: () => _delete(b),
                        ),
                    ],
                  ),
          ),
        ),
      ],
    );
  }
}

class _AlertBanner extends StatelessWidget {
  final int exceeded;
  final int warning;
  const _AlertBanner({required this.exceeded, required this.warning});

  @override
  Widget build(BuildContext context) {
    final parts = <String>[
      if (exceeded > 0) '$exceeded danh mục đã vượt ngân sách',
      if (warning > 0) '$warning danh mục sắp hết ngân sách',
    ];
    final color = exceeded > 0 ? Colors.red.shade600 : Colors.orange.shade700;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withAlpha(30),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color),
      ),
      child: Row(
        children: [
          Icon(Icons.warning_amber_rounded, color: color),
          const SizedBox(width: 8),
          Expanded(child: Text(parts.join(' · '), style: TextStyle(color: color))),
        ],
      ),
    );
  }
}

class _BudgetCard extends StatelessWidget {
  final Budget budget;
  final VoidCallback onEdit;
  final VoidCallback onDelete;
  const _BudgetCard({required this.budget, required this.onEdit, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    final b = budget;
    final color = _statusColor(b.status);
    final progress = math.min(b.percent, 100) / 100.0;
    final catColor = parseHexColor(b.categoryColor);

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 4, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(radius: 6, backgroundColor: catColor),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(b.categoryName, style: Theme.of(context).textTheme.titleMedium),
                ),
                PopupMenuButton<String>(
                  onSelected: (v) => v == 'edit' ? onEdit() : onDelete(),
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'edit', child: Text('Sửa hạn mức')),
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
                      Text('${formatMoney(b.spent)} / ${formatMoney(b.limitAmount)}'),
                      Text('${b.percent}%',
                          style: TextStyle(color: color, fontWeight: FontWeight.bold)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    b.status == 'exceeded'
                        ? 'Vượt ${formatMoney(-b.remaining)}'
                        : 'Còn lại ${formatMoney(b.remaining)}',
                    style: TextStyle(color: color),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Hộp thoại đặt ngân sách mới, hoặc sửa hạn mức (khi truyền [budget]).
Future<void> showBudgetDialog(BuildContext context, {Budget? budget}) async {
  final provider = context.read<BudgetProvider>();
  final messenger = ScaffoldMessenger.of(context);
  final categories =
      context.read<DataProvider>().categories.where((c) => c.type == 'expense').toList();

  final result = await showDialog<Map<String, dynamic>>(
    context: context,
    builder: (_) => _BudgetDialog(
      budget: budget,
      categories: categories,
      month: provider.month,
    ),
  );
  if (result == null) return;

  try {
    if (budget == null) {
      await provider.save(
          categoryId: result['category_id'] as int, limit: result['limit'] as int);
    } else {
      await provider.updateLimit(budget.id, result['limit'] as int);
    }
  } on ApiException catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(e.message)));
  }
}

class _BudgetDialog extends StatefulWidget {
  final Budget? budget;
  final List<Category> categories;
  final DateTime month;
  const _BudgetDialog({this.budget, required this.categories, required this.month});

  @override
  State<_BudgetDialog> createState() => _BudgetDialogState();
}

class _BudgetDialogState extends State<_BudgetDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _limitCtrl;
  int? _categoryId;
  String? _categoryError;

  @override
  void initState() {
    super.initState();
    _limitCtrl = TextEditingController(text: widget.budget?.limitAmount.toString() ?? '');
  }

  @override
  void dispose() {
    _limitCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    final valid = _formKey.currentState!.validate();
    if (widget.budget == null && _categoryId == null) {
      setState(() => _categoryError = 'Vui lòng chọn danh mục');
      return;
    }
    if (!valid) return;
    Navigator.pop(context, {
      'category_id': widget.budget?.categoryId ?? _categoryId,
      'limit': int.parse(_limitCtrl.text),
    });
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text('Ngân sách tháng ${widget.month.month}/${widget.month.year}'),
      content: SizedBox(
        width: 400,
        child: SingleChildScrollView(
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (widget.budget != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Text(widget.budget!.categoryName,
                        style: Theme.of(context).textTheme.titleMedium),
                  )
                else ...[
                  AppDropdown<int>(
                    label: 'Danh mục chi tiêu',
                    value: _categoryId,
                    items: [
                      for (final c in widget.categories)
                        DropdownMenuItem(value: c.id, child: Text(c.name)),
                    ],
                    onChanged: (v) => setState(() {
                      _categoryId = v;
                      _categoryError = null;
                    }),
                  ),
                  if (_categoryError != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4, left: 12),
                      child: Text(_categoryError!,
                          style: TextStyle(
                              color: Theme.of(context).colorScheme.error, fontSize: 12)),
                    ),
                  const SizedBox(height: 16),
                ],
                MoneyField(controller: _limitCtrl, label: 'Hạn mức chi (₫)'),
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
