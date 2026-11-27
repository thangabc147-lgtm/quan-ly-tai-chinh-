import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/auth_provider.dart';
import '../providers/data_provider.dart';
import 'accounts_screen.dart';
import 'budgets_screen.dart';
import 'categories_screen.dart';
import 'change_password_screen.dart';
import 'goals_screen.dart';
import 'reports_screen.dart';
import 'transaction_form_screen.dart';
import 'transactions_screen.dart';

/// Khung chính: thanh điều hướng dưới (5 tab) + nút thêm tùy theo tab.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _index = 0;

  static const _titles = ['Giao dịch', 'Ví của tôi', 'Ngân sách', 'Tiết kiệm', 'Thống kê'];

  @override
  void initState() {
    super.initState();
    // Tải dữ liệu chung (ví, danh mục, giao dịch) sau khung hình đầu tiên.
    // Các tab Ngân sách / Tiết kiệm / Thống kê tự tải khi được mở.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<DataProvider>().loadAll();
    });
  }

  Widget _body() {
    switch (_index) {
      case 0:
        return const TransactionsScreen();
      case 1:
        return const AccountsScreen();
      case 2:
        return const BudgetsScreen();
      case 3:
        return const GoalsScreen();
      default:
        return const ReportsScreen();
    }
  }

  Widget? _fab() {
    switch (_index) {
      case 0:
        return FloatingActionButton.extended(
          onPressed: () => Navigator.of(context)
              .push(MaterialPageRoute(builder: (_) => const TransactionFormScreen())),
          icon: const Icon(Icons.add),
          label: const Text('Thêm giao dịch'),
        );
      case 1:
        return FloatingActionButton.extended(
          onPressed: () => showAccountDialog(context),
          icon: const Icon(Icons.add),
          label: const Text('Thêm ví'),
        );
      case 2:
        return FloatingActionButton.extended(
          onPressed: () => showBudgetDialog(context),
          icon: const Icon(Icons.add),
          label: const Text('Đặt ngân sách'),
        );
      case 3:
        return FloatingActionButton.extended(
          onPressed: () => showGoalDialog(context),
          icon: const Icon(Icons.add),
          label: const Text('Thêm mục tiêu'),
        );
      default:
        return null; // tab Thống kê chỉ để xem
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    return Scaffold(
      appBar: AppBar(
        title: Text(_titles[_index]),
        actions: [
          PopupMenuButton<String>(
            icon: const Icon(Icons.account_circle),
            onSelected: (v) {
              final navigator = Navigator.of(context);
              switch (v) {
                case 'categories':
                  navigator.push(MaterialPageRoute(builder: (_) => const CategoriesScreen()));
                case 'password':
                  navigator.push(MaterialPageRoute(builder: (_) => const ChangePasswordScreen()));
                case 'logout':
                  context.read<DataProvider>().clear();
                  context.read<AuthProvider>().logout();
              }
            },
            itemBuilder: (_) => [
              PopupMenuItem<String>(enabled: false, child: Text(auth.displayName)),
              const PopupMenuDivider(),
              const PopupMenuItem<String>(
                value: 'categories',
                child: ListTile(leading: Icon(Icons.category), title: Text('Danh mục')),
              ),
              const PopupMenuItem<String>(
                value: 'password',
                child: ListTile(leading: Icon(Icons.lock_reset), title: Text('Đổi mật khẩu')),
              ),
              const PopupMenuItem<String>(
                value: 'logout',
                child: ListTile(leading: Icon(Icons.logout), title: Text('Đăng xuất')),
              ),
            ],
          ),
        ],
      ),
      body: _body(),
      floatingActionButton: _fab(),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.receipt_long), label: 'Giao dịch'),
          NavigationDestination(icon: Icon(Icons.account_balance_wallet), label: 'Ví'),
          NavigationDestination(icon: Icon(Icons.pie_chart), label: 'Ngân sách'),
          NavigationDestination(icon: Icon(Icons.savings), label: 'Tiết kiệm'),
          NavigationDestination(icon: Icon(Icons.bar_chart), label: 'Thống kê'),
        ],
      ),
    );
  }
}
