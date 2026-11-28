// Test API: quét hóa đơn. Claude được GIẢ LẬP (mock) nên test không tốn phí, không cần mạng,
// và kiểm tra được backend xử lý đúng mọi kiểu kết quả AI trả về.

const mockParse = jest.fn();
jest.mock('@anthropic-ai/sdk', () => {
  const actual = jest.requireActual('@anthropic-ai/sdk');
  class MockAnthropic {
    constructor() { this.messages = { parse: mockParse }; }
  }
  // giữ nguyên các lớp lỗi thật để code dùng instanceof như bình thường
  for (const k of ['APIError', 'AuthenticationError', 'PermissionDeniedError', 'RateLimitError',
    'BadRequestError', 'APIConnectionError']) MockAnthropic[k] = actual[k];
  return MockAnthropic;
});

const { createUser, api, category } = require('../helpers');

// Ảnh PNG 1x1 hợp lệ và JPEG tối thiểu (chỉ cần đúng các byte đầu để nhận dạng định dạng)
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');

/** Tạo phản hồi giả của Claude. */
const claudeReply = (parsed, stop_reason = 'end_turn') => ({
  stop_reason,
  parsed_output: parsed,
  usage: { input_tokens: 1200, output_tokens: 150 },
});

const receipt = (over = {}) => ({
  is_receipt: true, amount: 125_000, date: '2026-11-20', merchant: 'Highlands Coffee',
  note: 'Highlands Coffee - 2 trà sen', category_id: null, ...over,
});

describe('POST /api/receipts/scan - Quét hóa đơn', () => {
  let u;
  let food;

  beforeAll(async () => {
    u = await createUser();
    food = await category(u, 'Ăn uống');
  });
  beforeEach(() => {
    mockParse.mockReset();
    process.env.ANTHROPIC_API_KEY = 'sk-test-gia';
  });

  const scan = (image = PNG) => api(u).post('/api/receipts/scan').send({ image });

  test('chưa cấu hình API key -> 503, không gọi Claude', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const res = await scan();
    expect(res.status).toBe(503);
    expect(mockParse).not.toHaveBeenCalled();
  });

  test('chưa đăng nhập -> 401', async () => {
    const { request, app } = require('../helpers');
    expect((await request(app).post('/api/receipts/scan').send({ image: PNG })).status).toBe(401);
  });

  test('file không phải ảnh -> 400, không gọi Claude', async () => {
    const res = await scan(Buffer.from('day khong phai la anh').toString('base64'));
    expect(res.status).toBe(400);
    expect(mockParse).not.toHaveBeenCalled();
  });

  test('ảnh lớn hơn 5 MB -> 413', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 10, 0xff).toString('base64');
    expect((await scan(big)).status).toBe(413);
  });

  test('đọc thành công: trả số tiền, ngày, ghi chú, danh mục gợi ý', async () => {
    mockParse.mockResolvedValue(claudeReply(receipt({ category_id: food.id })));
    const res = await scan();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      amount: 125_000, txn_date: '2026-11-20', merchant: 'Highlands Coffee',
      note: 'Highlands Coffee - 2 trà sen', category_id: food.id,
    });
  });

  test('gửi đúng ảnh + danh sách danh mục CHI của người dùng cho Claude', async () => {
    mockParse.mockResolvedValue(claudeReply(receipt()));
    await scan(JPEG);
    const req = mockParse.mock.calls[0][0];
    expect(req.model).toBe('claude-haiku-5-5');
    const [image, text] = req.messages[0].content;
    expect(image.source).toMatchObject({ type: 'base64', media_type: 'image/jpeg', data: JPEG }); // nhận dạng JPEG từ nội dung
    expect(text.text).toContain(`${food.id}: Ăn uống`);
    expect(text.text).not.toContain('Lương'); // danh mục thu không được gửi
  });

  test('AI gợi ý danh mục KHÔNG thuộc người dùng -> bỏ gợi ý (null)', async () => {
    const other = await createUser();
    const otherFood = await category(other, 'Ăn uống');
    mockParse.mockResolvedValue(claudeReply(receipt({ category_id: otherFood.id })));
    expect((await scan()).body.category_id).toBeNull();
  });

  test.each([
    ['ngày không có thật', { date: '2026-02-30' }, 'txn_date'],
    ['ngày sai định dạng', { date: '20/11/2026' }, 'txn_date'],
    ['số tiền âm', { amount: -5000 }, 'amount'],
    ['số tiền bằng 0', { amount: 0 }, 'amount'],
  ])('AI trả %s -> trường đó thành null để người dùng tự nhập', async (_, over, field) => {
    mockParse.mockResolvedValue(claudeReply(receipt(over)));
    const res = await scan();
    expect(res.status).toBe(200);
    expect(res.body[field]).toBeNull();
  });

  test('ảnh không phải hóa đơn -> 422', async () => {
    mockParse.mockResolvedValue(claudeReply(receipt({ is_receipt: false, amount: null })));
    const res = await scan();
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Ảnh này có vẻ không phải hóa đơn');
  });

  test('Claude từ chối xử lý (refusal) -> 422', async () => {
    mockParse.mockResolvedValue(claudeReply(null, 'refusal'));
    expect((await scan()).status).toBe(422);
  });

  test('kết quả bị cắt (max_tokens) -> 502', async () => {
    mockParse.mockResolvedValue(claudeReply(null, 'max_tokens'));
    expect((await scan()).status).toBe(502);
  });

  test('lỗi mạng / lỗi lạ từ dịch vụ AI -> 502, không làm sập server', async () => {
    mockParse.mockRejectedValue(new Error('socket hang up'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await scan()).status).toBe(502);
    spy.mockRestore();
  });
});
