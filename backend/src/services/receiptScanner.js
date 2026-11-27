// Đọc ảnh hóa đơn bằng Claude (model Haiku 5.5) và trả về thông tin giao dịch gợi ý.
// Kết quả chỉ để ĐIỀN SẴN form - người dùng luôn xem lại và tự bấm Lưu.
const Anthropic = require('@anthropic-ai/sdk');
const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');
const z = require('zod/v4'); // helper của SDK dùng Zod v4 (có sẵn trong gói zod 3.25+)
const AppError = require('../utils/AppError');

const MODEL = 'claude-haiku-5-5';

// Khuôn JSON Claude bắt buộc phải trả về (structured outputs).
const ReceiptSchema = z.object({
  is_receipt: z.boolean(),
  amount: z.number().int().nullable(),
  date: z.string().nullable(),
  merchant: z.string().nullable(),
  note: z.string().nullable(),
  category_id: z.number().int().nullable(),
});

const SYSTEM_PROMPT = `Bạn đọc ảnh hóa đơn / biên lai mua hàng ở Việt Nam và trích xuất thông tin để tạo một giao dịch CHI TIÊU.

Quy tắc cho từng trường:
- is_receipt: false nếu ảnh không phải hóa đơn, biên lai hay màn hình xác nhận thanh toán (khi đó các trường khác để null).
- amount: số tiền khách THỰC TRẢ cuối cùng, đơn vị đồng, số nguyên. Thường ở dòng "Tổng cộng", "Tổng thanh toán", "Thanh toán", "Tổng tiền", "Total" - đã trừ giảm giá và đã gồm VAT. KHÔNG lấy "Tạm tính", "Tiền khách đưa", "Tiền mặt", "Tiền thừa / thối lại". Dấu chấm hoặc phẩy giữa các nhóm 3 chữ số là phân cách hàng nghìn: "125.000" hoặc "125,000" = 125000. Để null nếu không đọc chắc được.
- date: ngày trên hóa đơn, dạng YYYY-MM-DD. Hóa đơn Việt Nam ghi ngày trước tháng (05/11/2026 = 2026-11-05). Để null nếu không có ngày.
- merchant: tên cửa hàng / đơn vị bán, null nếu không thấy.
- note: ghi chú ngắn gọn tiếng Việt, tối đa khoảng 60 ký tự, ví dụ "Highlands Coffee - 2 trà sen vàng".
- category_id: id của danh mục phù hợp nhất trong danh sách người dùng gửi kèm. Chỉ dùng id có trong danh sách; null nếu không có danh mục nào hợp.`;

let client = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AppError(503, 'Tính năng quét hóa đơn chưa được cấu hình (thiếu ANTHROPIC_API_KEY trên máy chủ)');
  }
  if (!client) client = new Anthropic({ timeout: 60 * 1000, maxRetries: 1 });
  return client;
}

// Nhận dạng định dạng ảnh qua các byte đầu file (không tin media_type do client gửi).
function detectMediaType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 6 && buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  return null;
}

const isRealDate = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/**
 * @param {Buffer} image - ảnh hóa đơn
 * @param {{id:number,name:string}[]} categories - danh mục CHI TIÊU của người dùng
 */
async function scanReceipt(image, categories) {
  const mediaType = detectMediaType(image);
  if (!mediaType) {
    throw new AppError(400, 'Định dạng ảnh không hỗ trợ, vui lòng dùng ảnh JPG hoặc PNG');
  }

  const categoryList = categories.map((c) => `${c.id}: ${c.name}`).join('\n');

  let response;
  try {
    response = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      output_config: {
        effort: 'low', // trích xuất đơn giản: nhanh và rẻ; tăng lên 'medium' nếu thấy đọc sai nhiều
        format: zodOutputFormat(ReceiptSchema),
      },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: image.toString('base64') } },
          { type: 'text', text: `Danh mục chi tiêu của người dùng (id: tên):\n${categoryList || '(chưa có)'}` },
        ],
      }],
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error('[receipt] API key lỗi:', err.message);
      throw new AppError(503, 'API key của dịch vụ quét hóa đơn không hợp lệ');
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AppError(429, 'Dịch vụ quét hóa đơn đang quá tải, vui lòng thử lại sau ít phút');
    }
    if (err instanceof Anthropic.BadRequestError) {
      console.error('[receipt] request lỗi:', err.message);
      throw new AppError(400, 'Không xử lý được ảnh này, hãy thử chụp lại rõ hơn');
    }
    if (err instanceof Anthropic.APIConnectionError) {
      throw new AppError(503, 'Không kết nối được dịch vụ quét hóa đơn, vui lòng thử lại');
    }
    console.error('[receipt] lỗi API:', err);
    throw new AppError(502, 'Dịch vụ quét hóa đơn gặp lỗi, vui lòng thử lại');
  }

  const u = response.usage;
  console.log(`[receipt] ${response.stop_reason} | input ${u.input_tokens} / output ${u.output_tokens} tokens`);

  if (response.stop_reason === 'refusal') {
    throw new AppError(422, 'Không thể đọc ảnh này, vui lòng thử ảnh khác');
  }
  const out = response.parsed_output;
  if (response.stop_reason !== 'end_turn' || !out) {
    throw new AppError(502, 'Không đọc được kết quả quét, vui lòng thử lại');
  }
  if (!out.is_receipt) {
    throw new AppError(422, 'Ảnh này có vẻ không phải hóa đơn');
  }

  // Kiểm tra lại mọi giá trị model trả về trước khi gửi cho app
  const validCategory = categories.some((c) => c.id === out.category_id);
  const trim = (s, n) => (s && s.trim() ? s.trim().slice(0, n) : null);
  return {
    amount: Number.isInteger(out.amount) && out.amount > 0 && out.amount < 1e12 ? out.amount : null,
    txn_date: isRealDate(out.date) ? out.date : null,
    merchant: trim(out.merchant, 100),
    note: trim(out.note, 200),
    category_id: validCategory ? out.category_id : null,
  };
}

module.exports = { scanReceipt, detectMediaType };
