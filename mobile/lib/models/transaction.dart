class TransactionItem {
  final int id;
  final int accountId;
  final String accountName;
  final int? categoryId;
  final String? categoryName;
  final String? categoryColor;
  final String? categoryIcon;
  final String type; // income | expense | transfer_in | transfer_out
  final int amount;
  final String date; // "YYYY-MM-DD"
  final String? note;
  final String? transferGroupId;

  TransactionItem({
    required this.id,
    required this.accountId,
    required this.accountName,
    this.categoryId,
    this.categoryName,
    this.categoryColor,
    this.categoryIcon,
    required this.type,
    required this.amount,
    required this.date,
    this.note,
    this.transferGroupId,
  });

  bool get isTransfer => type == 'transfer_in' || type == 'transfer_out';

  /// Tiền đi ra khỏi ví (chi tiêu hoặc chuyển đi)
  bool get isOutflow => type == 'expense' || type == 'transfer_out';

  factory TransactionItem.fromJson(Map<String, dynamic> j) => TransactionItem(
        id: j['id'] as int,
        accountId: j['account_id'] as int,
        accountName: j['account_name'] as String,
        categoryId: j['category_id'] as int?,
        categoryName: j['category_name'] as String?,
        categoryColor: j['category_color'] as String?,
        categoryIcon: j['category_icon'] as String?,
        type: j['type'] as String,
        amount: (j['amount'] as num).toInt(),
        date: j['txn_date'] as String,
        note: j['note'] as String?,
        transferGroupId: j['transfer_group_id'] as String?,
      );
}
