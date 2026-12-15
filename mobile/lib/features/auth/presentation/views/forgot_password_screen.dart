import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/password_policy.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../viewmodels/auth_view_model.dart';
import '../widgets/auth_scaffold.dart';

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final TextEditingController _email = TextEditingController();
  final TextEditingController _otp = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _codeSent = false;
  bool _done = false;
  String? _localError;
  String? _info;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<AuthViewModel>().clearError();
    });
  }

  @override
  void dispose() {
    _email.dispose();
    _otp.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    final AppStrings s = AppStrings.of(context);
    if (!_email.text.contains('@')) {
      setState(() => _localError = s.t('error_email'));
      return;
    }
    setState(() {
      _localError = null;
      _info = null;
    });
    final AuthViewModel auth = context.read<AuthViewModel>();
    final String? preview = await auth.sendResetCode(_email.text);
    if (!mounted) return;
    // Only move to the code step when the server accepted the email.
    if (auth.error != null) return;
    setState(() {
      _codeSent = true;
      if (preview != null && preview.isNotEmpty) {
        _otp.text = preview;
        _info = '${s.t('otp')}: $preview';
      }
    });
  }

  Future<void> _reset() async {
    final AppStrings s = AppStrings.of(context);
    if (_otp.text.trim().isEmpty) {
      setState(() => _localError = s.t('error_required'));
      return;
    }
    final String? passwordError = validatePassword(s, _password.text);
    if (passwordError != null) {
      setState(() => _localError = passwordError);
      return;
    }
    setState(() => _localError = null);
    final bool ok = await context.read<AuthViewModel>().confirmReset(
          email: _email.text,
          otp: _otp.text,
          newPassword: _password.text,
        );
    if (!mounted) return;
    if (ok) setState(() => _done = true);
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AuthViewModel auth = context.watch<AuthViewModel>();
    final String? error = _localError ?? auth.error;

    return AuthScaffold(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
        child: AuthCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Align(
                child: Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    color: c.secondaryContainer,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Icon(Icons.lock_reset_rounded, color: c.primary, size: 28),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                s.t('forgot_title'),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const SizedBox(height: 8),
              Text(
                s.t('forgot_hint'),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
              ),
              const SizedBox(height: 20),
              if (error != null) Ma3akErrorText(error),
              if (_info != null) Ma3akErrorText(_info!),
              if (_done)
                Column(
                  children: <Widget>[
                    const Icon(Icons.check_circle_rounded, color: Colors.teal, size: 48),
                    const SizedBox(height: 10),
                    FilledButton(
                      onPressed: () => context.go('/login'),
                      child: Text(s.t('login_link')),
                    ),
                  ],
                )
              else ...<Widget>[
                Text(s.t('email'), style: Theme.of(context).textTheme.labelLarge),
                const SizedBox(height: 6),
                TextField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  textDirection: TextDirection.ltr,
                  enabled: !_codeSent,
                ),
                if (_codeSent) ...<Widget>[
                  const SizedBox(height: 14),
                  Text(s.t('otp'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(controller: _otp, keyboardType: TextInputType.number),
                  const SizedBox(height: 14),
                  Text(s.t('new_password'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(controller: _password, obscureText: true),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: auth.busy ? null : (_codeSent ? _reset : _sendCode),
                  child: auth.busy
                      ? SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.onPrimary))
                      : Text(_codeSent ? s.t('reset_password') : s.t('send_reset')),
                ),
                const SizedBox(height: 10),
                AuthSwitchLink(
                  label: s.t('remember_password'),
                  action: s.t('login_link'),
                  onTap: () => context.go('/login'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
