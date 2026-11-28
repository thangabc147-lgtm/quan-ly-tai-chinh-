// Unit test: kiểm tra dữ liệu ngày/tháng/tiền và cách tính "hôm nay" theo giờ Việt Nam.
const { dateStr, monthStr, money, todayStr, currentMonth } = require('../../src/utils/schemas');

describe('dateStr - ngày dạng YYYY-MM-DD', () => {
  test.each(['2026-11-28', '2024-02-29', '2026-12-31'])('chấp nhận %s', (s) => {
    expect(dateStr.safeParse(s).success).toBe(true);
  });
  test.each(['2026-02-30', '2025-02-29', '2026-13-01', '28/11/2026', '2026-1-5', ''])('từ chối %s', (s) => {
    expect(dateStr.safeParse(s).success).toBe(false);
  });
});

describe('monthStr - tháng dạng YYYY-MM', () => {
  test('chấp nhận 2026-11, từ chối 2026-13 và 2026-1', () => {
    expect(monthStr.safeParse('2026-11').success).toBe(true);
    expect(monthStr.safeParse('2026-13').success).toBe(false);
    expect(monthStr.safeParse('2026-1').success).toBe(false);
  });
});

describe('money - số tiền', () => {
  test('phải là số nguyên dương', () => {
    expect(money.safeParse(50000).success).toBe(true);
    expect(money.safeParse(0).success).toBe(false);
    expect(money.safeParse(-1000).success).toBe(false);
    expect(money.safeParse(1000.5).success).toBe(false);
    expect(money.safeParse('50000').success).toBe(false);
  });
});

describe('todayStr / currentMonth - theo giờ Việt Nam (UTC+7)', () => {
  afterEach(() => jest.useRealTimers());

  test('01:30 sáng 01/12 giờ VN (= 18:30 ngày 30/11 UTC) vẫn là ngày 01/12', () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T18:30:00Z') });
    expect(todayStr()).toBe('2026-12-01');
    expect(currentMonth()).toBe('2026-12');
  });

  test('23:59 ngày 30/11 giờ VN vẫn thuộc tháng 11', () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T16:59:00Z') });
    expect(todayStr()).toBe('2026-11-30');
    expect(currentMonth()).toBe('2026-11');
  });
});
