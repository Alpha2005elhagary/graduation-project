import 'package:flutter/material.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';

/// Turns the Google sign-in messages into the current language.
String? googleErrorText(AppStrings s, String? error) {
  if (error == null) return null;
  if (error == 'Google sign-in was cancelled.') return s.t('google_cancelled');
  if (error == 'Google sign-in is not set up for this build yet.') return s.t('google_not_setup');
  final String lower = error.toLowerCase();
  if (lower.contains('invalid login credentials') || lower.contains('invalid_credentials')) {
    return s.t('error_login');
  }
  if (lower.contains('email not confirmed')) {
    return s.t('error_email_not_confirmed');
  }
  if (lower.contains('already') && (lower.contains('registered') || lower.contains('exists'))) {
    return s.t('error_email_taken');
  }
  return error;
}

/// The "Continue with Google" button used on the sign-in and sign-up screens.
class GoogleSignInButton extends StatelessWidget {
  const GoogleSignInButton({super.key, required this.onTap, this.loading = false});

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

/// A thin line with the word "or" in the middle.
class AuthOrDivider extends StatelessWidget {
  const AuthOrDivider({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    return Row(
      children: <Widget>[
        const Expanded(child: Divider()),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(s.t('or'), style: Theme.of(context).textTheme.bodySmall),
        ),
        const Expanded(child: Divider()),
      ],
    );
  }
}
