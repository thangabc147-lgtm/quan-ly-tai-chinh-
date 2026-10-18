import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/category.dart';
import '../models/report.dart';
import '../providers/report_provider.dart';
import '../utils/format.dart';
import '../widgets/error_view.dart';
import '../widgets/month_bar.dart';

final Color _incomeColor = Colors.green.shade600;
final Color _expenseColor = Colors.red.shade500;

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<ReportProvider>().load(reset: true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final r = context.watch<ReportProvider>();

    if (r.loading && r.summary.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (r.error != null && r.summary.isEmpty) {
      return ErrorView(message: r.error!, onRetry: () => r.load(reset: true));
    }

    return RefreshIndicator(
      onRefresh: () => r.load(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(12, 0, 12, 24),
        children: [
          MonthBar(month: r.month, onChange: r.changeMonth),
          _TotalsCard(r: r),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'expense', label: Text('Chi tiêu')),
              ButtonSegment(value: 'income', label: Text('Thu nhập')),
            ],
            selected: {r.type},
            onSelectionChanged: (s) => r.setType(s.first),
          ),
          const SizedBox(height: 8),
          _CategoryCard(r: r),
          const SizedBox(height: 8),
          _YearCard(r: r),
        ],
      ),
    );
  }
}

class _TotalsCard extends StatelessWidget {
  final ReportProvider r;
  const _TotalsCard({required this.r});

  @override
  Widget build(BuildContext context) {
    Widget stat(String label, int value, Color color) => Expanded(
          child: Column(
            children: [
              Text(label, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 2),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(formatMoney(value),
                    style: TextStyle(color: color, fontWeight: FontWeight.w600)),
              ),
            ],
          ),
        );

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            stat('Thu', r.income, _incomeColor),
            stat('Chi', r.expense, _expenseColor),
            stat('Chênh lệch', r.net, r.net >= 0 ? _incomeColor : _expenseColor),
          ],
        ),
      ),
    );
  }
}

class _CategoryCard extends StatelessWidget {
  final ReportProvider r;
  const _CategoryCard({required this.r});

  @override
  Widget build(BuildContext context) {
    final total = r.stats.fold<int>(0, (s, e) => s + e.total);
    final title = r.type == 'expense' ? 'Chi tiêu theo danh mục' : 'Thu nhập theo danh mục';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 12),
            if (r.stats.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Center(child: Text('Không có dữ liệu trong tháng này')),
              )
            else ...[
              Center(
                child: SizedBox(
                  width: 200,
                  height: 200,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      CustomPaint(size: const Size(200, 200), painter: _DonutPainter(r.stats)),
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text('Tổng', style: Theme.of(context).textTheme.bodySmall),
                          Text(formatMoney(total),
                              style: const TextStyle(fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              for (final s in r.stats)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      CircleAvatar(radius: 6, backgroundColor: parseHexColor(s.color)),
                      const SizedBox(width: 8),
                      Expanded(child: Text(s.name)),
                      Text('${s.percent}%  ', style: Theme.of(context).textTheme.bodySmall),
                      Text(formatMoney(s.total),
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Vẽ biểu đồ vành khuyên: mỗi danh mục là một cung tròn có độ dài tỉ lệ với số tiền.
class _DonutPainter extends CustomPainter {
  final List<CategoryStat> stats;
  _DonutPainter(this.stats);

  @override
  void paint(Canvas canvas, Size size) {
    final total = stats.fold<int>(0, (s, e) => s + e.total);
    if (total == 0) return;

    const stroke = 30.0;
    final rect = Rect.fromLTWH(
        stroke / 2, stroke / 2, size.width - stroke, size.height - stroke);
    var start = -math.pi / 2; // bắt đầu từ đỉnh, đi theo chiều kim đồng hồ

    for (final s in stats) {
      final sweep = 2 * math.pi * s.total / total;
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..color = parseHexColor(s.color);
      canvas.drawArc(rect, start, sweep, false, paint);
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(covariant _DonutPainter old) => old.stats != stats;
}

class _YearCard extends StatelessWidget {
  final ReportProvider r;
  const _YearCard({required this.r});

  @override
  Widget build(BuildContext context) {
    final totalIncome = r.flows.fold<int>(0, (s, f) => s + f.income);
    final totalExpense = r.flows.fold<int>(0, (s, f) => s + f.expense);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text('Thu chi theo tháng',
                      style: Theme.of(context).textTheme.titleMedium),
                ),
                IconButton(
                    icon: const Icon(Icons.chevron_left),
                    onPressed: () => r.changeYear(-1)),
                Text('${r.year}'),
                IconButton(
                    icon: const Icon(Icons.chevron_right),
                    onPressed: () => r.changeYear(1)),
              ],
            ),
            const SizedBox(height: 8),
            _MonthlyBars(flows: r.flows),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                CircleAvatar(radius: 5, backgroundColor: _incomeColor),
                const SizedBox(width: 4),
                const Text('Thu'),
                const SizedBox(width: 16),
                CircleAvatar(radius: 5, backgroundColor: _expenseColor),
                const SizedBox(width: 4),
                const Text('Chi'),
              ],
            ),
            const SizedBox(height: 8),
            Text('Cả năm: thu ${formatMoney(totalIncome)} · chi ${formatMoney(totalExpense)}',
                style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}

/// Biểu đồ cột 12 tháng, mỗi tháng có một cột thu và một cột chi.
class _MonthlyBars extends StatelessWidget {
  final List<MonthlyFlow> flows;
  const _MonthlyBars({required this.flows});

  @override
  Widget build(BuildContext context) {
    final maxValue = flows.fold<int>(0, (m, f) => math.max(m, math.max(f.income, f.expense)));

    Widget bar(int value, Color color) => SizedBox(
          width: 7,
          child: Align(
            alignment: Alignment.bottomCenter,
            child: FractionallySizedBox(
              heightFactor: maxValue == 0 ? 0.0 : value / maxValue,
              child: Container(color: color),
            ),
          ),
        );

    return SizedBox(
      height: 180,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < flows.length; i++)
            Expanded(
              child: Column(
                children: [
                  Expanded(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        bar(flows[i].income, _incomeColor),
                        const SizedBox(width: 2),
                        bar(flows[i].expense, _expenseColor),
                      ],
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text('${i + 1}', style: Theme.of(context).textTheme.bodySmall),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
