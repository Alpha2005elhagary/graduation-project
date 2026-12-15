import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../domain/entities/auth_session.dart';
import '../viewmodels/auth_view_model.dart';
import '../widgets/auth_scaffold.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _email = TextEditingController(text: 'demo.ma3ak@example.com');
  final TextEditingController _password = TextEditingController(text: 'DemoPass123!');
  bool _obscure = true;
  String? _localError;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _googleSignIn() async {
    final AppStrings s = AppStrings.of(context);
    if (kIsWeb) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(s.t('google_unavailable'))),
      );
      return;
    }
    final AuthViewModel auth = context.read<AuthViewModel>();
    final bool ok = await auth.signInWithGoogle();
    if (!mounted || !ok) return;

    final AppStateViewModel state = context.read<AppStateViewModel>();
    await state.load();
    final AuthUser? user = auth.user;
    if (mounted && user != null && state.state.userFirstName.trim().isEmpty) {
      state.greet(AuthIdentity(
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      ));
    }
    if (mounted) context.go('/home');
  }

  Future<void> _submit() async {
    final AppStrings s = AppStrings.of(context);
    final String email = _email.text.trim();
    if (!email.contains('@')) {
      setState(() => _localError = s.t('error_email'));
      return;
    }
    if (_password.text.length < 6) {
      setState(() => _localError = s.t('error_short_password'));
      return;
    }
    setState(() => _localError = null);
    final AuthViewModel auth = context.read<AuthViewModel>();
    final bool ok = await auth.signIn(email: email, password: _password.text);
    if (!mounted) return;
    if (ok) {
      await context.read<AppStateViewModel>().load();
      if (mounted) context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AuthViewModel auth = context.watch<AuthViewModel>();
    final String? error = _localError ?? auth.error;

    return AuthScaffold(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        child: Column(
          children: <Widget>[
            const SizedBox(height: 8),
            AuthCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  const Align(child: AuthBrandIcon()),
                  const SizedBox(height: 14),
                  Text(
                    s.t('login_title'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 20),
                  _GoogleButton(
                    onTap: _googleSignIn,
                    loading: auth.busy,
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: <Widget>[
                      const Expanded(child: Divider()),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        child: Text(s.t('or'), style: Theme.of(context).textTheme.bodySmall),
                      ),
                      const Expanded(child: Divider()),
                    ],
                  ),
                  const SizedBox(height: 18),
                  if (error != null) Ma3akErrorText(error),
                  Text(s.t('email'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    textDirection: TextDirection.ltr,
                    decoration: const InputDecoration(hintText: 'omar@ma3ak.app'),
                  ),
                  const SizedBox(height: 14),
                  Text(s.t('password'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _password,
                    obscureText: _obscure,
                    decoration: InputDecoration(
                      hintText: '••••••••',
                      suffixIcon: IconButton(
                        onPressed: () => setState(() => _obscure = !_obscure),
                        icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                      ),
                    ),
                    onSubmitted: (_) => _submit(),
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: TextButton(
                      onPressed: () => context.push('/forgot-password'),
                      style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 8)),
                      child: Text(s.t('forgot_password_q'), style: TextStyle(color: c.primary)),
                    ),
                  ),
                  const SizedBox(height: 6),
                  FilledButton(
                    onPressed: auth.busy ? null : _submit,
                    child: auth.busy
                        ? SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.onPrimary))
                        : Text(s.t('login_button')),
                  ),
                  const SizedBox(height: 12),
                  AuthSwitchLink(
                    label: s.t('no_account'),
                    action: s.t('signup_link'),
                    onTap: () => context.push('/signup'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GoogleButton extends StatelessWidget {
  const _GoogleButton({required this.onTap, this.loading = false});

  final VoidCallback onTap;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    return OutlinedButton(
      onPressed: loading ? null : onTap,
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(52),
        shape: const StadiumBorder(),
        side: BorderSide(color: c.outlineVariant),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          if (loading)
            SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: c.primary),
            )
          else
            Text('G', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: c.primary)),
          const SizedBox(width: 10),
          Text(
            s.t(loading ? 'google_signing_in' : 'google_continue'),
            style: Theme.of(context).textTheme.labelLarge,
          ),
        ],
      ),
    );
  }
}
