import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import '../models/transaction.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';
import '../utils/format.dart';
import '../widgets/app_dropdown.dart';

/// Form thêm giao dịch mới, hoặc sửa giao dịch (khi truyền [existing]).
class TransactionFormScreen extends StatefulWidget {
  final TransactionItem? existing;
  const TransactionFormScreen({super.key, this.existing});

  @override
  State<TransactionFormScreen> createState() => _TransactionFormScreenState();
}

class _TransactionFormScreenState extends State<TransactionFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _amountCtrl;
  late final TextEditingController _noteCtrl;
  late String _type; // expense | income
  int? _accountId;
  int? _categoryId;
  late DateTime _date;
  bool _saving = false;
  bool _scanning = false;

  /// Ngày đọc từ hóa đơn không thuộc tháng hiện tại (hóa đơn cũ hoặc AI đọc nhầm năm)
  /// -> cảnh báo, vì giao dịch sẽ nằm ở tháng đó chứ không hiện trong tháng đang xem.
  bool _scannedDateOutsideMonth = false;

  bool get _isEdit => widget.existing != null;

  static bool _inCurrentMonth(DateTime d) {
    final now = DateTime.now();
    return d.year == now.year && d.month == now.month;
  }

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    final data = context.read<DataProvider>();
    _type = e?.type ?? 'expense';
    _amountCtrl = TextEditingController(text: e?.amount.toString() ?? '');
    _noteCtrl = TextEditingController(text: e?.note ?? '');
    _accountId = e?.accountId ?? (data.accounts.isNotEmpty ? data.accounts.first.id : null);
    _categoryId = e?.categoryId;
    _date = e != null ? DateTime.parse(e.date) : DateTime.now();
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
    if (picked != null) {
      setState(() {
        _date = picked;
        _scannedDateOutsideMonth = false; // người dùng đã tự chọn ngày
      });
    }
  }

  // ---------- Quét hóa đơn ----------

  Future<void> _scanReceipt() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_camera),
              title: const Text('Chụp ảnh hóa đơn'),
              onTap: () => Navigator.pop(ctx, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Chọn ảnh có sẵn'),
              onTap: () => Navigator.pop(ctx, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;

    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);

    final XFile? file;
    try {
      // Thu nhỏ trước khi gửi: đủ nét để đọc chữ, ảnh nhẹ hơn nhiều và chi phí AI thấp hơn
      file = await ImagePicker().pickImage(
        source: source,
        maxWidth: 1600,
        maxHeight: 1600,
        imageQuality: 85,
      );
    } catch (_) {
      messenger.showSnackBar(
          const SnackBar(content: Text('Không mở được camera / thư viện ảnh')));
      return;
    }
    if (file == null) return; // người dùng hủy

    setState(() => _scanning = true);
    try {
      final result = await data.scanReceipt(await file.readAsBytes());
      if (!mounted) return;
      _applyScanResult(result);
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _scanning = false);
    }
  }

  void _applyScanResult(Map<String, dynamic> r) {
    final amount = (r['amount'] as num?)?.toInt();
    final date = DateTime.tryParse(r['txn_date'] as String? ?? '');
    final categoryId = (r['category_id'] as num?)?.toInt();
    final note = (r['note'] as String?) ?? (r['merchant'] as String?);

    final missing = <String>[];
    setState(() {
      _type = 'expense'; // hóa đơn mua hàng luôn là khoản chi
      if (amount != null) {
        _amountCtrl.text = amount.toString();
      } else {
        missing.add('số tiền');
      }
      if (date != null) {
        _date = date;
        _scannedDateOutsideMonth = !_inCurrentMonth(date);
      } else {
        missing.add('ngày');
        _scannedDateOutsideMonth = false;
      }
      if (categoryId != null) {
        _categoryId = categoryId;
      } else {
        _categoryId = null;
        missing.add('danh mục');
      }
      if (note != null) _noteCtrl.text = note;
    });

    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      duration: const Duration(seconds: 5),
      content: Text(missing.isNotEmpty
          ? 'Đã điền từ hóa đơn, chưa đọc được: ${missing.join(', ')}. Vui lòng bổ sung.'
          : _scannedDateOutsideMonth
              ? 'Đã điền từ hóa đơn. Lưu ý: ngày trên hóa đơn không thuộc tháng này, hãy kiểm tra lại ngày.'
              : 'Đã điền từ hóa đơn. Hãy kiểm tra lại trước khi lưu.'),
    ));
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.of(context);
    if (_accountId == null) {
      messenger.showSnackBar(const SnackBar(content: Text('Vui lòng chọn ví')));
      return;
    }
    if (_categoryId == null) {
      messenger.showSnackBar(const SnackBar(content: Text('Vui lòng chọn danh mục')));
      return;
    }

    final data = context.read<DataProvider>();
    final navigator = Navigator.of(context);
    final viewedMonth = data.month; // tháng đang xem ở danh sách trước khi lưu
    setState(() => _saving = true);
    try {
      await data.saveTransaction(
        id: widget.existing?.id,
        body: {
          'account_id': _accountId,
          'category_id': _categoryId,
          'type': _type,
          'amount': int.parse(_amountCtrl.text),
          'txn_date': toIsoDate(_date),
          'note': _noteCtrl.text.trim().isEmpty ? null : _noteCtrl.text.trim(),
        },
      );
      // Giao dịch thuộc tháng khác tháng đang xem -> danh sách tự chuyển sang tháng đó; báo rõ
      // để người dùng không tưởng giao dịch bị mất (số dư ví vẫn thay đổi ngay).
      if (data.month != viewedMonth) {
        messenger.showSnackBar(SnackBar(
          duration: const Duration(seconds: 5),
          content: Text('Đã lưu vào tháng ${_date.month}/${_date.year}. '
              'Danh sách đã chuyển sang tháng này.'),
        ));
      }
      navigator.pop();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = context.watch<DataProvider>();
    final categories = data.categories.where((c) => c.type == _type).toList();
    final amount = int.tryParse(_amountCtrl.text) ?? 0;

    return Scaffold(
      appBar: AppBar(title: Text(_isEdit ? 'Sửa giao dịch' : 'Thêm giao dịch')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (!_isEdit) ...[
                    OutlinedButton.icon(
                      onPressed: _scanning || _saving ? null : _scanReceipt,
                      icon: _scanning
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.document_scanner),
                      label: Text(_scanning ? 'Đang đọc hóa đơn...' : 'Quét hóa đơn'),
                      style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 14)),
                    ),
                    const SizedBox(height: 16),
                  ],
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(
                          value: 'expense',
                          label: Text('Chi tiêu'),
                          icon: Icon(Icons.arrow_upward)),
                      ButtonSegment(
                          value: 'income',
                          label: Text('Thu nhập'),
                          icon: Icon(Icons.arrow_downward)),
                    ],
                    selected: {_type},
                    onSelectionChanged: (s) => setState(() {
                      _type = s.first;
                      _categoryId = null; // danh mục thu/chi khác nhau nên chọn lại
                    }),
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
                  AppDropdown<int>(
                    label: 'Ví',
                    value: data.accounts.any((a) => a.id == _accountId) ? _accountId : null,
                    items: [
                      for (final a in data.accounts)
                        DropdownMenuItem(value: a.id, child: Text(a.name)),
                    ],
                    onChanged: (v) => setState(() => _accountId = v),
                  ),
                  const SizedBox(height: 16),
                  AppDropdown<int>(
                    label: 'Danh mục',
                    value: categories.any((c) => c.id == _categoryId) ? _categoryId : null,
                    items: [
                      for (final c in categories)
                        DropdownMenuItem(
                          value: c.id,
                          child: Row(children: [
                            Icon(c.iconData, color: c.colorValue, size: 20),
                            const SizedBox(width: 8),
                            Text(c.name),
                          ]),
                        ),
                    ],
                    onChanged: (v) => setState(() => _categoryId = v),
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
                  if (_scannedDateOutsideMonth) ...[
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.fromLTRB(12, 8, 4, 8),
                      decoration: BoxDecoration(
                        color: Colors.orange.shade50,
                        border: Border.all(color: Colors.orange.shade300),
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Row(
                        children: [
                          Icon(Icons.warning_amber_rounded, color: Colors.orange.shade800),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Ngày trên hóa đơn không thuộc tháng này. Giao dịch sẽ được '
                              'lưu vào tháng ${_date.month}/${_date.year}.',
                              style: TextStyle(color: Colors.orange.shade900),
                            ),
                          ),
                          TextButton(
                            onPressed: () => setState(() {
                              _date = DateTime.now();
                              _scannedDateOutsideMonth = false;
                            }),
                            child: const Text('Dùng ngày\nhôm nay', textAlign: TextAlign.center),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _noteCtrl,
                    maxLength: 500,
                    decoration: const InputDecoration(
                        labelText: 'Ghi chú (không bắt buộc)', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _saving ? null : _save,
                    child: _saving
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(strokeWidth: 2))
                        : Text(_isEdit ? 'Lưu thay đổi' : 'Lưu giao dịch'),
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
