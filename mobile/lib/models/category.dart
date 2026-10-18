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

const _icons = <String, IconData>{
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
};

IconData categoryIcon(String name) => _icons[name] ?? Icons.category;
