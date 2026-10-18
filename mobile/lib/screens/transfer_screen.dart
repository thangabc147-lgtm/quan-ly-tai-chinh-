import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/app_dropdown.dart';

/// Chuyển tiền giữa hai ví của chính mình.
class TransferScreen extends StatefulWidget {
  const TransferScreen({super.key});

  @override
  State<TransferScreen> createState() => _TransferScreenState();
}

class _TransferScreenState extends State<TransferScreen> {
  final _formKey = GlobalKey<FormState>();
  final _amountCtrl = TextEditingController();
  final _noteCtrl = TextEditingController();
  int? _fromId;
  int? _toId;
  DateTime _date = DateTime.now();
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final accounts = context.read<DataProvider>().accounts;
    if (accounts.length >= 2) {
      _fromId = accounts[0].id;
      _toId = accounts[1].id;
    }
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _date = picked);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.of(context);
    if (_fromId == null || _toId == null || _fromId == _toId) {
      messenger.showSnackBar(
          const SnackBar(content: Text('Hãy chọn hai ví khác nhau')));
      return;
    }
    final data = context.read<DataProvider>();
    final navigator = Navigator.of(context);
    setState(() => _saving = true);
    try {
      await data.createTransfer({
        'from_account_id': _fromId,
        'to_account_id': _toId,
        'amount': int.parse(_amountCtrl.text),
        'txn_date': toIsoDate(_date),
        'note': _noteCtrl.text.trim().isEmpty ? null : _noteCtrl.text.trim(),
      });
      navigator.pop();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final accounts = context.watch<DataProvider>().accounts;
    final amount = int.tryParse(_amountCtrl.text) ?? 0;

    return Scaffold(
      appBar: AppBar(title: const Text('Chuyển khoản')),
      body: accounts.length < 2
          ? const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text('Bạn cần có ít nhất 2 ví để chuyển khoản.\nHãy thêm ví mới ở tab Ví.',
                    textAlign: TextAlign.center),
              ),
            )
          : SafeArea(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AppDropdown<int>(
                          label: 'Từ ví',
                          value: _fromId,
                          items: [
                            for (final a in accounts)
                              DropdownMenuItem(
                                  value: a.id,
                                  child: Text('${a.name} (${formatMoney(a.balance)})')),
                          ],
                          onChanged: (v) => setState(() => _fromId = v),
                        ),
                        const SizedBox(height: 16),
                        AppDropdown<int>(
                          label: 'Đến ví',
                          value: _toId,
                          items: [
                            for (final a in accounts)
                              DropdownMenuItem(
                                  value: a.id,
                                  child: Text('${a.name} (${formatMoney(a.balance)})')),
                          ],
                          onChanged: (v) => setState(() => _toId = v),
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _amountCtrl,
                          keyboardType: TextInputType.number,
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                            LengthLimitingTextInputFormatter(12),
                          ],
                          decoration: InputDecoration(
                            labelText: 'Số tiền (₫)',
                            border: const OutlineInputBorder(),
                            helperText: amount > 0 ? formatMoney(amount) : null,
                          ),
                          onChanged: (_) => setState(() {}),
                          validator: (v) {
                            final n = int.tryParse(v ?? '');
                            if (n == null || n <= 0) return 'Nhập số tiền lớn hơn 0';
                            return null;
                          },
                        ),
                        const SizedBox(height: 16),
                        ListTile(
                          shape: RoundedRectangleBorder(
                            side: const BorderSide(color: Colors.grey),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          leading: const Icon(Icons.calendar_today),
                          title: Text(formatDate(toIsoDate(_date))),
                          onTap: _pickDate,
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _noteCtrl,
                          maxLength: 500,
                          decoration: const InputDecoration(
                              labelText: 'Ghi chú (không bắt buộc)',
                              border: OutlineInputBorder()),
                        ),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: _saving ? null : _save,
                          child: _saving
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2))
                              : const Text('Chuyển tiền'),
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
