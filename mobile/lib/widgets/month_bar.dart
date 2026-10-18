import 'package:flutter/material.dart';

/// Thanh chọn tháng: < Tháng 10/2026 >
class MonthBar extends StatelessWidget {
  final DateTime month;
  final void Function(int delta) onChange;

  const MonthBar({super.key, required this.month, required this.onChange});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        IconButton(icon: const Icon(Icons.chevron_left), onPressed: () => onChange(-1)),
        Text('Tháng ${month.month}/${month.year}',
            style: Theme.of(context).textTheme.titleMedium),
        IconButton(icon: const Icon(Icons.chevron_right), onPressed: () => onChange(1)),
      ],
    );
  }
}
