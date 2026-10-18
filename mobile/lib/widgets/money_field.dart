import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../utils/format.dart';

/// Ô nhập số tiền: chỉ cho nhập chữ số, hiện số đã định dạng (1.500.000 ₫) ngay bên dưới.
class MoneyField extends StatelessWidget {
  final TextEditingController controller;
  final String label;
  final bool required;

  const MoneyField({
    super.key,
    required this.controller,
    this.label = 'Số tiền (₫)',
    this.required = true,
  });

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (context, value, _) {
        final n = int.tryParse(value.text) ?? 0;
        return TextFormField(
          controller: controller,
          keyboardType: TextInputType.number,
          inputFormatters: [
            FilteringTextInputFormatter.digitsOnly,
            LengthLimitingTextInputFormatter(12),
          ],
          decoration: InputDecoration(
            labelText: label,
            border: const OutlineInputBorder(),
            helperText: n > 0 ? formatMoney(n) : null,
          ),
          validator: (s) {
            if (!required && (s == null || s.isEmpty)) return null;
            final x = int.tryParse(s ?? '');
            if (x == null || x <= 0) return 'Nhập số tiền lớn hơn 0';
            return null;
          },
        );
      },
    );
  }
}
