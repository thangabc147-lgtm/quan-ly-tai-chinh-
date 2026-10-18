import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../models/account.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/app_dropdown.dart';
import '../widgets/error_view.dart';
import 'transfer_screen.dart';

class AccountsScreen extends StatelessWidget {
  const AccountsScreen({super.key});

  Future<void> _delete(BuildContext context, Account a) async {
    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Xóa ví "${a.name}"?'),
        content: const Text('Chỉ xóa được ví chưa có giao dịch nào.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await data.deleteAccount(a.id);
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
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

    return RefreshIndicator(
      onRefresh: data.reload,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 88),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  Text('Tổng số dư', style: Theme.of(context).textTheme.bodySmall),
                  Text(
                    formatMoney(data.totalBalance),
                    style: Theme.of(context)
                        .textTheme
                        .headlineSmall
                        ?.copyWith(fontWeight: FontWeight.bold),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: () => Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const TransferScreen())),
            icon: const Icon(Icons.swap_horiz),
            label: const Text('Chuyển khoản giữa các ví'),
          ),
          const SizedBox(height: 8),
          for (final a in data.accounts)
            Card(
              child: ListTile(
                leading: CircleAvatar(child: Icon(accountTypeIcon(a.type))),
                title: Text(a.name),
                subtitle: Text(accountTypeLabels[a.type] ?? a.type),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      formatMoney(a.balance),
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        color: a.balance < 0 ? Colors.red.shade600 : null,
                      ),
                    ),
                    PopupMenuButton<String>(
                      onSelected: (v) {
                        if (v == 'edit') showAccountDialog(context, account: a);
                        if (v == 'delete') _delete(context, a);
                      },
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'edit', child: Text('Sửa')),
                        PopupMenuItem(value: 'delete', child: Text('Xóa')),
                      ],
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Mở hộp thoại thêm ví mới, hoặc sửa ví (khi truyền [account]).
Future<void> showAccountDialog(BuildContext context, {Account? account}) async {
  final data = context.read<DataProvider>();
  final messenger = ScaffoldMessenger.of(context);

  final result = await showDialog<Map<String, dynamic>>(
    context: context,
    builder: (_) => _AccountDialog(account: account),
  );
  if (result == null) return;

  try {
    await data.saveAccount(
      id: account?.id,
      name: result['name'] as String,
      type: result['type'] as String,
      initialBalance: result['initial_balance'] as int,
    );
  } on ApiException catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(e.message)));
  }
}

class _AccountDialog extends StatefulWidget {
  final Account? account;
  const _AccountDialog({this.account});

  @override
  State<_AccountDialog> createState() => _AccountDialogState();
}

class _AccountDialogState extends State<_AccountDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late final TextEditingController _balanceCtrl;
  late String _type;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.account?.name ?? '');
    _balanceCtrl = TextEditingController(
        text: widget.account != null ? widget.account!.initialBalance.toString() : '');
    _type = widget.account?.type ?? 'cash';
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _balanceCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, {
      'name': _nameCtrl.text.trim(),
      'type': _type,
      'initial_balance': int.tryParse(_balanceCtrl.text) ?? 0,
    });
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.account == null ? 'Thêm ví' : 'Sửa ví'),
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
                    labelText: 'Tên ví', border: OutlineInputBorder()),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tên ví' : null,
              ),
              const SizedBox(height: 16),
              AppDropdown<String>(
                label: 'Loại ví',
                value: _type,
                items: [
                  for (final e in accountTypeLabels.entries)
                    DropdownMenuItem(value: e.key, child: Text(e.value)),
                ],
                onChanged: (v) => setState(() => _type = v ?? 'cash'),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _balanceCtrl,
                keyboardType: TextInputType.number,
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(12),
                ],
                decoration: const InputDecoration(
                    labelText: 'Số dư ban đầu (₫)', border: OutlineInputBorder()),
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
