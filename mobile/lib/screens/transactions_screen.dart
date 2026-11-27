import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/transaction.dart';
import '../models/category.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/error_view.dart';
import 'transaction_form_screen.dart';

final Color _incomeColor = Colors.green.shade700;
final Color _expenseColor = Colors.red.shade600;
final Color _transferColor = Colors.blue.shade600;

class TransactionsScreen extends StatefulWidget {
  const TransactionsScreen({super.key});

  @override
  State<TransactionsScreen> createState() => _TransactionsScreenState();
}

class _TransactionsScreenState extends State<TransactionsScreen> {
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels >= _scroll.position.maxScrollExtent - 200) {
        context.read<DataProvider>().loadMore();
      }
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final data = context.watch<DataProvider>();

    if (data.loading && data.accounts.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (data.error != null && data.accounts.isEmpty) {
      return ErrorView(message: data.error!, onRetry: data.loadAll);
    }

    // Gộp tiêu đề ngày (String) và giao dịch (TransactionItem) vào một danh sách phẳng
    final rows = <Object>[];
    String? lastDate;
    for (final t in data.transactions) {
      if (t.date != lastDate) {
        rows.add(t.date);
        lastDate = t.date;
      }
      rows.add(t);
    }

    return Column(
      children: [
        _MonthBar(data: data),
        _SummaryCard(data: data),
        Expanded(
          child: RefreshIndicator(
            onRefresh: data.reload,
            child: rows.isEmpty
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 120),
                      Center(child: Text('Chưa có giao dịch trong tháng này')),
                    ],
                  )
                : ListView.builder(
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.only(bottom: 88),
                    itemCount: rows.length + (data.loadingMore ? 1 : 0),
                    itemBuilder: (context, i) {
                      if (i >= rows.length) {
                        return const Padding(
                          padding: EdgeInsets.all(16),
                          child: Center(child: CircularProgressIndicator()),
                        );
                      }
                      final row = rows[i];
                      if (row is String) return _DateHeader(date: row);
                      return _TxnTile(t: row as TransactionItem);
                    },
                  ),
          ),
        ),
      ],
    );
  }
}

class _MonthBar extends StatelessWidget {
  final DataProvider data;
  const _MonthBar({required this.data});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        IconButton(
          icon: const Icon(Icons.chevron_left),
          onPressed: () => data.changeMonth(-1),
        ),
        Text('Tháng ${data.month.month}/${data.month.year}',
            style: Theme.of(context).textTheme.titleMedium),
        IconButton(
          icon: const Icon(Icons.chevron_right),
          onPressed: () => data.changeMonth(1),
        ),
      ],
    );
  }
}

class _SummaryCard extends StatelessWidget {
  final DataProvider data;
  const _SummaryCard({required this.data});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            Text('Tổng số dư các ví', style: Theme.of(context).textTheme.bodySmall),
            Text(formatMoney(data.totalBalance),
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            Row(
              children: [
                _Stat(label: 'Thu', value: formatMoney(data.income), color: _incomeColor),
                _Stat(label: 'Chi', value: formatMoney(data.expense), color: _expenseColor),
                _Stat(
                  label: 'Chênh lệch',
                  value: formatMoney(data.net),
                  color: data.net >= 0 ? _incomeColor : _expenseColor,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _Stat({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        children: [
          Text(label, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(value, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
  }
}

class _DateHeader extends StatelessWidget {
  final String date;
  const _DateHeader({required this.date});

  @override
  Widget build(BuildContext context) {
    final d = DateTime.parse(date);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
      child: Text('${weekdayVi(d)}, ${formatDate(date)}',
          style: Theme.of(context)
              .textTheme
              .labelLarge
              ?.copyWith(color: Theme.of(context).colorScheme.primary)),
    );
  }
}

class _TxnTile extends StatelessWidget {
  final TransactionItem t;
  const _TxnTile({required this.t});

  Color get _color {
    if (t.isTransfer) return _transferColor;
    return t.type == 'income' ? _incomeColor : _expenseColor;
  }

  String get _title {
    if (t.categoryName != null) return t.categoryName!;
    if (t.isTransfer) return t.type == 'transfer_out' ? 'Chuyển đi' : 'Chuyển đến';
    return 'Chưa phân loại';
  }

  IconData get _icon {
    if (t.isTransfer) return Icons.swap_horiz;
    if (t.categoryIcon != null) return categoryIcon(t.categoryIcon);
    return t.type == 'income' ? Icons.arrow_downward : Icons.arrow_upward;
  }

  Future<bool> _confirmDelete(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Xóa giao dịch?'),
        content: Text(t.isTransfer
            ? 'Giao dịch chuyển khoản sẽ bị xóa ở cả hai ví.'
            : 'Giao dịch này sẽ bị xóa vĩnh viễn.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    return ok ?? false;
  }

  Future<void> _delete(BuildContext context) async {
    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);
    try {
      await data.deleteTransaction(t);
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final avatarColor = t.categoryColor != null ? parseHexColor(t.categoryColor) : _color;
    final subtitle = [
      t.accountName,
      if (t.note != null && t.note!.isNotEmpty) t.note!,
    ].join(' · ');

    return Dismissible(
      key: ValueKey('txn-${t.id}'),
      direction: DismissDirection.endToStart,
      background: Container(
        color: Colors.red,
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: 20),
        child: const Icon(Icons.delete, color: Colors.white),
      ),
      confirmDismiss: (_) => _confirmDelete(context),
      onDismissed: (_) => _delete(context),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: avatarColor.withAlpha(40),
          child: Icon(_icon, color: avatarColor),
        ),
        title: Text(_title),
        subtitle: Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis),
        trailing: Text(
          '${t.isOutflow ? '-' : '+'}${formatMoney(t.amount)}',
          style: TextStyle(color: _color, fontWeight: FontWeight.w600),
        ),
        // Chuyển khoản không sửa trực tiếp (xóa rồi tạo lại)
        onTap: t.isTransfer
            ? null
            : () => Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => TransactionFormScreen(existing: t))),
      ),
    );
  }
}
