// Tính trạng thái ngân sách. Tách riêng thành hàm thuần để dễ viết unit test.
//   ok       : đã chi dưới 80% hạn mức
//   warning  : đã chi từ 80% đến đúng 100% hạn mức
//   exceeded : đã chi vượt hạn mức
function calcBudgetStatus(limit, spent) {
  const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
  let status = 'ok';
  if (spent > limit) status = 'exceeded';
  else if (percent >= 80) status = 'warning';
  return { percent, remaining: limit - spent, status };
}

module.exports = { calcBudgetStatus };
