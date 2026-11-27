import 'package:flutter/material.dart';

class Category {
  final int id;
  final String name;
  final String type; // income | expense
  final String color; // "#RRGGBB"
  final String icon;

  Category({
    required this.id,
    required this.name,
    required this.type,
    required this.color,
    required this.icon,
  });

  factory Category.fromJson(Map<String, dynamic> j) => Category(
        id: j['id'] as int,
        name: j['name'] as String,
        type: j['type'] as String,
        color: j['color'] as String,
        icon: j['icon'] as String,
      );

  Color get colorValue => parseHexColor(color);
  IconData get iconData => categoryIcon(icon);
}

Color parseHexColor(String? hex, {Color fallback = const Color(0xFF607D8B)}) {
  if (hex == null || !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex)) return fallback;
  return Color(int.parse(hex.substring(1), radix: 16) + 0xFF000000);
}

/// Chuyển Color -> "#RRGGBB" để gửi lên server.
String colorToHex(Color c) =>
    '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase()}';

/// Bảng màu cho người dùng chọn khi tạo/sửa danh mục.
const categoryPalette = <String>[
  '#EF5350', '#FF7043', '#FFA726', '#FFCA28', '#9CCC65', '#66BB6A',
  '#26A69A', '#26C6DA', '#42A5F5', '#5C6BC0', '#7E57C2', '#AB47BC',
  '#EC407A', '#8D6E63', '#78909C', '#607D8B',
];

/// Tên icon (lưu trong DB) -> IconData. Thứ tự này cũng là thứ tự hiển thị trong lưới chọn icon.
/// Chỉ được THÊM vào cuối, không đổi tên key cũ (danh mục đã lưu sẽ mất icon).
const categoryIcons = <String, IconData>{
  // Có sẵn trong danh mục mặc định
  'restaurant': Icons.restaurant,
  'directions_bus': Icons.directions_bus,
  'home': Icons.home,
  'shopping_bag': Icons.shopping_bag,
  'movie': Icons.movie,
  'favorite': Icons.favorite,
  'school': Icons.school,
  'category': Icons.category,
  'payments': Icons.payments,
  'card_giftcard': Icons.card_giftcard,
  'savings': Icons.savings,
  // Bổ sung
  'local_cafe': Icons.local_cafe,
  'fastfood': Icons.fastfood,
  'local_grocery_store': Icons.local_grocery_store,
  'two_wheeler': Icons.two_wheeler,
  'local_gas_station': Icons.local_gas_station,
  'flight': Icons.flight,
  'bolt': Icons.bolt,
  'water_drop': Icons.water_drop,
  'wifi': Icons.wifi,
  'phone_android': Icons.phone_android,
  'checkroom': Icons.checkroom,
  'spa': Icons.spa,
  'local_hospital': Icons.local_hospital,
  'fitness_center': Icons.fitness_center,
  'sports_esports': Icons.sports_esports,
  'menu_book': Icons.menu_book,
  'child_care': Icons.child_care,
  'pets': Icons.pets,
  'volunteer_activism': Icons.volunteer_activism,
  'build': Icons.build,
  'receipt_long': Icons.receipt_long,
  'work': Icons.work,
  'trending_up': Icons.trending_up,
  'sell': Icons.sell,
  'account_balance': Icons.account_balance,
};

IconData categoryIcon(String? name) => categoryIcons[name] ?? Icons.category;
