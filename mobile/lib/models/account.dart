import 'package:flutter/material.dart';

class Account {
  final int id;
  final String name;
  final String type; // cash | bank | ewallet | other
  final int initialBalance;
  final int balance;

  Account({
    required this.id,
    required this.name,
    required this.type,
    required this.initialBalance,
    required this.balance,
  });

  factory Account.fromJson(Map<String, dynamic> j) => Account(
        id: j['id'] as int,
        name: j['name'] as String,
        type: j['type'] as String,
        initialBalance: (j['initial_balance'] as num).toInt(),
        balance: (j['balance'] as num).toInt(),
      );
}

const accountTypeLabels = {
  'cash': 'Tiền mặt',
  'bank': 'Ngân hàng',
  'ewallet': 'Ví điện tử',
  'other': 'Khác',
};

IconData accountTypeIcon(String type) {
  switch (type) {
    case 'cash':
      return Icons.payments;
    case 'bank':
      return Icons.account_balance;
    case 'ewallet':
      return Icons.account_balance_wallet;
    default:
      return Icons.credit_card;
  }
}
