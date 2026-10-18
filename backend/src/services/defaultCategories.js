// Danh mục mặc định tạo sẵn cho mỗi user mới: [tên, loại, màu, icon]
const DEFAULTS = [
  ['Ăn uống', 'expense', '#FF7043', 'restaurant'],
  ['Di chuyển', 'expense', '#42A5F5', 'directions_bus'],
  ['Nhà ở & hóa đơn', 'expense', '#8D6E63', 'home'],
  ['Mua sắm', 'expense', '#AB47BC', 'shopping_bag'],
  ['Giải trí', 'expense', '#EC407A', 'movie'],
  ['Sức khỏe', 'expense', '#26A69A', 'favorite'],
  ['Học tập', 'expense', '#5C6BC0', 'school'],
  ['Khác', 'expense', '#78909C', 'category'],
  ['Lương', 'income', '#66BB6A', 'payments'],
  ['Thưởng', 'income', '#FFCA28', 'card_giftcard'],
  ['Thu nhập khác', 'income', '#9CCC65', 'savings'],
];

async function seedDefaultCategories(client, userId) {
  for (const [name, type, color, icon] of DEFAULTS) {
    await client.query(
      'INSERT INTO categories(user_id, name, type, color, icon) VALUES ($1,$2,$3,$4,$5)',
      [userId, name, type, color, icon]
    );
  }
}

module.exports = { seedDefaultCategories };
