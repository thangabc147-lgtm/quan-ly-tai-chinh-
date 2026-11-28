// Đóng pool kết nối database sau mỗi file test để Jest thoát gọn.
afterAll(async () => {
  await require('../src/config/db').pool.end();
});
