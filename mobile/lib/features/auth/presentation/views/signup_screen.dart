import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/password_policy.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../../superwall_setup.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../domain/entities/auth_session.dart';
import '../viewmodels/auth_view_model.dart';
import '../widgets/auth_scaffold.dart';
import '../widgets/google_sign_in_button.dart';

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final TextEditingController _first = TextEditingController();
  final TextEditingController _last = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _obscure = true;
  String? _localError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<AuthViewModel>().clearError();
    });
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _googleSignUp() async {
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
    if (!mounted) return;
    final bool isNew = state.state.habits.isEmpty && state.state.userProfileText.trim().isEmpty;
    context.go(isNew ? '/onboarding' : '/home');
  }

  Future<void> _submit() async {
    final AppStrings s = AppStrings.of(context);
    if (_first.text.trim().isEmpty) {
      setState(() => _localError = s.t('error_required'));
      return;
    }
    if (!_email.text.contains('@')) {
      setState(() => _localError = s.t('error_email'));
      return;
    }
    final String? passwordError = validatePassword(s, _password.text);
    if (passwordError != null) {
      setState(() => _localError = passwordError);
      return;
    }
    setState(() => _localError = null);
    final AuthViewModel auth = context.read<AuthViewModel>();
    final bool ok = await auth.signUp(
      email: _email.text,
      password: _password.text,
      firstName: _first.text,
      lastName: _last.text,
    );
    if (!mounted) return;
    if (ok) {
      recordSignupCompleted();
      await context.read<AppStateViewModel>().load();
      if (mounted) context.go('/onboarding');
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AuthViewModel auth = context.watch<AuthViewModel>();
    final String? error = _localError ?? googleErrorText(s, auth.error);

    return AuthScaffold(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        child: AuthCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              const Align(child: AuthBrandIcon()),
              const SizedBox(height: 14),
              Text(
                s.t('signup_title'),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const SizedBox(height: 20),
              GoogleSignInButton(
                onTap: _googleSignUp,
                loading: auth.busy,
              ),
              const SizedBox(height: 18),
              const AuthOrDivider(),
              const SizedBox(height: 18),
              if (error != null) Ma3akErrorText(error),
              Row(
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(s.t('first_name'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(controller: _first),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(s.t('last_name'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(controller: _last),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Text(s.t('email'), style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 6),
              TextField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                textDirection: TextDirection.ltr,
              ),
              const SizedBox(height: 14),
              Text(s.t('password'), style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 6),
              TextField(
                textDirection: TextDirection.ltr,
                controller: _password,
                obscureText: _obscure,
                decoration: InputDecoration(
                  suffixIcon: IconButton(
                    onPressed: () => setState(() => _obscure = !_obscure),
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                  ),
                ),
                onSubmitted: (_) => _submit(),
              ),
              const SizedBox(height: 6),
              Text(
                s.t('password_hint'),
                style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: auth.busy ? null : _submit,
                child: auth.busy
                    ? SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.onPrimary))
                    : Text(s.t('signup_button')),
              ),
              const SizedBox(height: 10),
              AuthSwitchLink(
                label: s.t('have_account'),
                action: s.t('login_link'),
                onTap: () => context.go('/login'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
