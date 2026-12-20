import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../providers/auth_provider.dart';
import '../services/api_client.dart';

/// Quên mật khẩu: bước 1 nhập email để nhận mã OTP, bước 2 nhập mã + mật khẩu mới.
/// Thành công thì quay về màn hình đăng nhập và trả về email để điền sẵn.
class ForgotPasswordScreen extends StatefulWidget {
  final String initialEmail;
  const ForgotPasswordScreen({super.key, this.initialEmail = ''});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  static const _resendSeconds = 60; // khớp với thời gian chờ gửi lại mã ở backend

  final _emailFormKey = GlobalKey<FormState>();
  final _resetFormKey = GlobalKey<FormState>();
  late final TextEditingController _emailCtrl;
  final _codeCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();

  bool _codeSent = false;
  bool _busy = false;
  bool _hide = true;
  String? _error;
  int _cooldown = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _emailCtrl = TextEditingController(text: widget.initialEmail);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _emailCtrl.dispose();
    _codeCtrl.dispose();
    _passCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  void _startCooldown() {
    _timer?.cancel();
    setState(() => _cooldown = _resendSeconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return t.cancel();
      setState(() => _cooldown--);
      if (_cooldown <= 0) t.cancel();
    });
  }

  Future<void> _sendCode() async {
    if (!_codeSent && !_emailFormKey.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AuthProvider>().requestPasswordReset(_emailCtrl.text.trim());
      if (_codeSent) {
        messenger.showSnackBar(const SnackBar(content: Text('Đã gửi lại mã xác nhận')));
      }
      setState(() => _codeSent = true);
      _startCooldown();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resetPassword() async {
    if (!_resetFormKey.currentState!.validate()) return;
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final email = _emailCtrl.text.trim();
      await context
          .read<AuthProvider>()
          .resetPassword(email, _codeCtrl.text.trim(), _passCtrl.text);
      messenger.showSnackBar(const SnackBar(
          content: Text('Đặt lại mật khẩu thành công, hãy đăng nhập bằng mật khẩu mới')));
      navigator.pop(email);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  InputDecoration _passDecoration(String label) => InputDecoration(
        labelText: label,
        border: const OutlineInputBorder(),
        suffixIcon: IconButton(
          icon: Icon(_hide ? Icons.visibility : Icons.visibility_off),
          onPressed: () => setState(() => _hide = !_hide),
        ),
      );

  Widget _busyButton(String label, VoidCallback onPressed) => FilledButton(
        onPressed: _busy ? null : onPressed,
        child: _busy
            ? const SizedBox(
                height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
            : Text(label),
      );

  Widget _errorText() => _error == null
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
        );

  Widget _emailStep() {
    return Form(
      key: _emailFormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Nhập email bạn đã dùng để đăng ký. Chúng tôi sẽ gửi mã xác nhận 6 số '
              'tới email này để bạn đặt lại mật khẩu.'),
          const SizedBox(height: 24),
          TextFormField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            autofocus: _emailCtrl.text.isEmpty,
            decoration: const InputDecoration(labelText: 'Email', border: OutlineInputBorder()),
            validator: (v) {
              final s = (v ?? '').trim();
              if (s.isEmpty) return 'Vui lòng nhập email';
              if (!s.contains('@')) return 'Email không hợp lệ';
              return null;
            },
            onFieldSubmitted: (_) => _sendCode(),
          ),
          _errorText(),
          const SizedBox(height: 24),
          _busyButton('Gửi mã xác nhận', _sendCode),
        ],
      ),
    );
  }

  Widget _resetStep() {
    return Form(
      key: _resetFormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Nếu ${_emailCtrl.text.trim()} đã được đăng ký, mã xác nhận đã được gửi tới hộp thư. '
              'Mã có hiệu lực trong 15 phút - nhớ kiểm tra cả thư mục Spam.'),
          const SizedBox(height: 24),
          TextFormField(
            controller: _codeCtrl,
            autofocus: true,
            keyboardType: TextInputType.number,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(6),
            ],
            decoration: const InputDecoration(
                labelText: 'Mã xác nhận (6 số)', border: OutlineInputBorder()),
            validator: (v) =>
                (v == null || v.trim().length != 6) ? 'Mã xác nhận gồm 6 chữ số' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _passCtrl,
            obscureText: _hide,
            decoration: _passDecoration('Mật khẩu mới'),
            validator: (v) => (v == null || v.length < 6) ? 'Mật khẩu mới tối thiểu 6 ký tự' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _confirmCtrl,
            obscureText: _hide,
            decoration: _passDecoration('Nhập lại mật khẩu mới'),
            validator: (v) => v != _passCtrl.text ? 'Mật khẩu nhập lại không khớp' : null,
            onFieldSubmitted: (_) => _resetPassword(),
          ),
          _errorText(),
          const SizedBox(height: 24),
          _busyButton('Đặt lại mật khẩu', _resetPassword),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() {
                          _codeSent = false;
                          _error = null;
                          _codeCtrl.clear();
                        }),
                child: const Text('Đổi email'),
              ),
              TextButton(
                onPressed: (_busy || _cooldown > 0) ? null : _sendCode,
                child: Text(_cooldown > 0 ? 'Gửi lại mã (${_cooldown}s)' : 'Gửi lại mã'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Quên mật khẩu')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: _codeSent ? _resetStep() : _emailStep(),
          ),
        ),
      ),
    );
  }
}
