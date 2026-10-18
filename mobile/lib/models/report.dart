/// Một phần của biểu đồ tròn: tổng chi (hoặc thu) của một danh mục trong tháng.
class CategoryStat {
  final int? categoryId;
  final String name;
  final String color;
  final int total;
  final int percent;

  CategoryStat({
    this.categoryId,
    required this.name,
    required this.color,
    required this.total,
    required this.percent,
  });

  factory CategoryStat.fromJson(Map<String, dynamic> j) => CategoryStat(
        categoryId: j['category_id'] as int?,
        name: j['name'] as String,
        color: j['color'] as String,
        total: (j['total'] as num).toInt(),
        percent: (j['percent'] as num).toInt(),
      );
}

/// Thu chi của một tháng, dùng cho biểu đồ cột theo năm.
class MonthlyFlow {
  final String month; // "YYYY-MM"
  final int income;
  final int expense;
  final int net;

  MonthlyFlow({
    required this.month,
    required this.income,
    required this.expense,
    required this.net,
  });

  factory MonthlyFlow.fromJson(Map<String, dynamic> j) => MonthlyFlow(
        month: j['month'] as String,
        income: (j['income'] as num).toInt(),
        expense: (j['expense'] as num).toInt(),
        net: (j['net'] as num).toInt(),
      );
}
