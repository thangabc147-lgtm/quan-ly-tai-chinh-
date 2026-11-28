// Unit test: hàm tính trạng thái ngân sách (không cần database).
const { calcBudgetStatus } = require('../../src/services/budgetService');

describe('calcBudgetStatus - trạng thái ngân sách', () => {
  test.each([
    // [hạn mức, đã chi, % mong đợi, còn lại, trạng thái]
    [1_000_000, 0, 0, 1_000_000, 'ok'],
    [1_000_000, 799_000, 80, 201_000, 'warning'], // làm tròn 79,9% -> 80% -> cảnh báo
    [1_000_000, 790_000, 79, 210_000, 'ok'],
    [1_000_000, 800_000, 80, 200_000, 'warning'], // đúng ngưỡng 80%
    [1_000_000, 1_000_000, 100, 0, 'warning'], // tiêu hết nhưng chưa vượt
    [1_000_000, 1_000_001, 100, -1, 'exceeded'], // vượt 1 đồng
    [500_000, 750_000, 150, -250_000, 'exceeded'],
  ])('hạn mức %i, đã chi %i -> %i%%, còn %i, %s', (limit, spent, percent, remaining, status) => {
    expect(calcBudgetStatus(limit, spent)).toEqual({ percent, remaining, status });
  });

  test('hạn mức 0 không gây lỗi chia cho 0', () => {
    expect(calcBudgetStatus(0, 0)).toEqual({ percent: 0, remaining: 0, status: 'ok' });
  });
});
