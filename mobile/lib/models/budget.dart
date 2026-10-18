class Budget {
  final int id;
  final int categoryId;
  final String categoryName;
  final String categoryColor;
  final String month; // "YYYY-MM"
  final int limitAmount;
  final int spent;
  final int percent;
  final int remaining;
  final String status; // ok | warning | exceeded

  Budget({
    required this.id,
    required this.categoryId,
    required this.categoryName,
    required this.categoryColor,
    required this.month,
    required this.limitAmount,
    required this.spent,
    required this.percent,
    required this.remaining,
    required this.status,
  });

  factory Budget.fromJson(Map<String, dynamic> j) => Budget(
        id: j['id'] as int,
        categoryId: j['category_id'] as int,
        categoryName: j['category_name'] as String,
        categoryColor: j['category_color'] as String,
        month: j['month'] as String,
        limitAmount: (j['limit_amount'] as num).toInt(),
        spent: (j['spent'] as num).toInt(),
        percent: (j['percent'] as num).toInt(),
        remaining: (j['remaining'] as num).toInt(),
        status: j['status'] as String,
      );
}
