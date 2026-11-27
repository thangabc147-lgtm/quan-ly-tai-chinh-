import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/category.dart';
import '../providers/data_provider.dart';
import '../services/api_client.dart';

/// Quản lý danh mục thu/chi: xem theo 2 tab, thêm / sửa (tên, màu, icon) / xóa.
class CategoriesScreen extends StatelessWidget {
  const CategoriesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Builder(
        // Builder để lấy được context nằm dưới DefaultTabController (đọc tab đang mở cho nút thêm)
        builder: (context) => Scaffold(
          appBar: AppBar(
            title: const Text('Danh mục'),
            bottom: const TabBar(tabs: [Tab(text: 'Chi tiêu'), Tab(text: 'Thu nhập')]),
          ),
          body: const TabBarView(
            children: [_CategoryList(type: 'expense'), _CategoryList(type: 'income')],
          ),
          floatingActionButton: FloatingActionButton.extended(
            onPressed: () {
              final tab = DefaultTabController.of(context).index;
              showCategoryDialog(context, type: tab == 0 ? 'expense' : 'income');
            },
            icon: const Icon(Icons.add),
            label: const Text('Thêm danh mục'),
          ),
        ),
      ),
    );
  }
}

class _CategoryList extends StatelessWidget {
  final String type;
  const _CategoryList({required this.type});

  Future<void> _delete(BuildContext context, Category c) async {
    final data = context.read<DataProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Xóa danh mục "${c.name}"?'),
        content: const Text(
            'Các giao dịch cũ vẫn được giữ lại và chuyển thành "Chưa phân loại". '
            'Ngân sách của danh mục này sẽ bị xóa.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await data.deleteCategory(c.id);
      messenger.showSnackBar(SnackBar(content: Text('Đã xóa "${c.name}"')));
    } on ApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = context.watch<DataProvider>().categories.where((c) => c.type == type).toList();

    if (items.isEmpty) {
      return const Center(child: Text('Chưa có danh mục nào'));
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 88),
      itemCount: items.length,
      separatorBuilder: (_, _) => const SizedBox(height: 4),
      itemBuilder: (context, i) {
        final c = items[i];
        return Card(
          child: ListTile(
            leading: CategoryAvatar(color: c.colorValue, icon: c.iconData),
            title: Text(c.name),
            onTap: () => showCategoryDialog(context, category: c),
            trailing: PopupMenuButton<String>(
              onSelected: (v) {
                if (v == 'edit') showCategoryDialog(context, category: c);
                if (v == 'delete') _delete(context, c);
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'edit', child: Text('Sửa')),
                PopupMenuItem(value: 'delete', child: Text('Xóa')),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// Vòng tròn màu nhạt có icon ở giữa, dùng chung cho danh sách và phần xem trước.
class CategoryAvatar extends StatelessWidget {
  final Color color;
  final IconData icon;
  final double radius;
  const CategoryAvatar({super.key, required this.color, required this.icon, this.radius = 20});

  @override
  Widget build(BuildContext context) {
    return CircleAvatar(
      radius: radius,
      backgroundColor: color.withAlpha(40),
      child: Icon(icon, color: color, size: radius),
    );
  }
}

/// Mở hộp thoại thêm danh mục (truyền [type]) hoặc sửa danh mục (truyền [category]).
Future<void> showCategoryDialog(BuildContext context,
    {Category? category, String type = 'expense'}) async {
  final data = context.read<DataProvider>();
  final messenger = ScaffoldMessenger.of(context);

  final body = await showDialog<Map<String, dynamic>>(
    context: context,
    builder: (_) => _CategoryDialog(category: category, initialType: type),
  );
  if (body == null) return;

  try {
    await data.saveCategory(id: category?.id, body: body);
  } on ApiException catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(e.message)));
  }
}

class _CategoryDialog extends StatefulWidget {
  final Category? category;
  final String initialType;
  const _CategoryDialog({this.category, required this.initialType});

  @override
  State<_CategoryDialog> createState() => _CategoryDialogState();
}

class _CategoryDialogState extends State<_CategoryDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late String _type;
  late String _color;
  late String _icon;

  @override
  void initState() {
    super.initState();
    final c = widget.category;
    _nameCtrl = TextEditingController(text: c?.name ?? '');
    _type = c?.type ?? widget.initialType;
    _color = c?.color.toUpperCase() ?? categoryPalette.first;
    _icon = (c != null && categoryIcons.containsKey(c.icon)) ? c.icon : 'category';
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, {
      'name': _nameCtrl.text.trim(),
      'type': _type,
      'color': _color,
      'icon': _icon,
    });
  }

  @override
  Widget build(BuildContext context) {
    final color = parseHexColor(_color);
    final labelStyle = Theme.of(context).textTheme.labelLarge;
    // Màu cũ của danh mục có thể không nằm trong bảng màu -> vẫn hiện để không bị mất
    final palette = categoryPalette.contains(_color) ? categoryPalette : [_color, ...categoryPalette];

    return AlertDialog(
      title: Text(widget.category == null ? 'Thêm danh mục' : 'Sửa danh mục'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Xem trước
                Row(
                  children: [
                    CategoryAvatar(color: color, icon: categoryIcon(_icon), radius: 26),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _nameCtrl,
                        autofocus: widget.category == null,
                        maxLength: 100,
                        decoration: const InputDecoration(
                          labelText: 'Tên danh mục',
                          border: OutlineInputBorder(),
                          counterText: '',
                        ),
                        validator: (v) =>
                            (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tên danh mục' : null,
                        onFieldSubmitted: (_) => _submit(),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'expense', label: Text('Chi tiêu')),
                      ButtonSegment(value: 'income', label: Text('Thu nhập')),
                    ],
                    selected: {_type},
                    onSelectionChanged: (s) => setState(() => _type = s.first),
                  ),
                ),
                const SizedBox(height: 16),
                Text('Màu', style: labelStyle),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final hex in palette)
                      _ColorDot(
                        color: parseHexColor(hex),
                        selected: hex == _color,
                        onTap: () => setState(() => _color = hex),
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                Text('Biểu tượng', style: labelStyle),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final e in categoryIcons.entries)
                      _IconChoice(
                        icon: e.value,
                        color: color,
                        selected: e.key == _icon,
                        onTap: () => setState(() => _icon = e.key),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Hủy')),
        FilledButton(onPressed: _submit, child: const Text('Lưu')),
      ],
    );
  }
}

class _ColorDot extends StatelessWidget {
  final Color color;
  final bool selected;
  final VoidCallback onTap;
  const _ColorDot({required this.color, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: selected
              ? Border.all(color: Theme.of(context).colorScheme.onSurface, width: 3)
              : null,
        ),
        child: selected ? const Icon(Icons.check, size: 18, color: Colors.white) : null,
      ),
    );
  }
}

class _IconChoice extends StatelessWidget {
  final IconData icon;
  final Color color;
  final bool selected;
  final VoidCallback onTap;
  const _IconChoice(
      {required this.icon, required this.color, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          color: selected ? color.withAlpha(40) : null,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? color : Theme.of(context).colorScheme.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        child: Icon(icon, color: selected ? color : Theme.of(context).colorScheme.onSurfaceVariant),
      ),
    );
  }
}
