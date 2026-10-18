class SavingGoal {
  final int id;
  final String name;
  final int targetAmount;
  final int currentAmount;
  final String? deadline; // "YYYY-MM-DD" hoặc null
  final int percent;
  final bool completed;

  SavingGoal({
    required this.id,
    required this.name,
    required this.targetAmount,
    required this.currentAmount,
    this.deadline,
    required this.percent,
    required this.completed,
  });

  factory SavingGoal.fromJson(Map<String, dynamic> j) => SavingGoal(
        id: j['id'] as int,
        name: j['name'] as String,
        targetAmount: (j['target_amount'] as num).toInt(),
        currentAmount: (j['current_amount'] as num).toInt(),
        deadline: j['deadline'] as String?,
        percent: (j['percent'] as num).toInt(),
        completed: j['completed'] as bool,
      );
}
