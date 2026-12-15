import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';

/// Shared frame for the auth screens: the logo-less top row with a back/next
/// button, a language chip and a theme chip — same as the Stitch mockups.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.child,
    this.showBack = true,
    this.onBack,
    this.background,
  });

  final Widget child;
  final bool showBack;
  final VoidCallback? onBack;
  final Widget? background;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    return Scaffold(
      backgroundColor: c.background,
      body: SafeArea(
        child: Stack(
          children: <Widget>[
            if (background != null) Positioned.fill(child: background!),
            Column(
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
                  child: Row(
                    children: <Widget>[
                      _MiniChip(
                        icon: Icons.language_rounded,
                        label: s.isArabic ? 'AR / EN' : 'EN / AR',
                        onTap: () => context.read<ThemeViewModel>().toggleLanguage(),
                      ),
                      const SizedBox(width: 8),
                      _MiniChip(
                        icon: Icons.dark_mode_outlined,
                        onTap: () {
                          final ThemeViewModel theme = context.read<ThemeViewModel>();
                          theme.setTheme(theme.themeMode == AppThemeMode.dark
                              ? AppThemeMode.light
                              : AppThemeMode.dark);
                        },
                      ),
                      const Spacer(),
                      if (showBack)
                        Flexible(
                          child: TextButton.icon(
                            onPressed: onBack ?? () => Navigator.of(context).maybePop(),
                            iconAlignment: IconAlignment.end,
                            icon: const Icon(Icons.arrow_forward_rounded, size: 18),
                            label: Text(
                              s.t('back'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                Expanded(child: child),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _MiniChip extends StatelessWidget {
  const _MiniChip({required this.icon, this.label, this.onTap});

  final IconData icon;
  final String? label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: label == null ? 10 : 12, vertical: 9),
        decoration: BoxDecoration(
          color: c.surfaceLowest,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: c.outlineVariant),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (label != null) ...<Widget>[
              Text(label!, style: Theme.of(context).textTheme.labelMedium),
              const SizedBox(width: 6),
            ],
            Icon(icon, size: 18, color: c.onSurface),
          ],
        ),
      ),
    );
  }
}

/// Simple brand mark shown on the auth cards.
class AuthBrandIcon extends StatelessWidget {
  const AuthBrandIcon({super.key});

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      width: 56,
      height: 56,
      decoration: BoxDecoration(
        color: c.surfaceLow,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: c.outlineVariant),
      ),
      child: Icon(Icons.person_outline_rounded, color: c.primary, size: 28),
    );
  }
}

class AuthCard extends StatelessWidget {
  const AuthCard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Ma3akCard(
        padding: const EdgeInsets.all(22),
        child: child,
      );
}

/// A text link that sends the user to another auth route.
class AuthSwitchLink extends StatelessWidget {
  const AuthSwitchLink({super.key, required this.label, required this.action, required this.onTap});

  final String label;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        Text(label, style: Theme.of(context).textTheme.bodyMedium),
        TextButton(onPressed: onTap, child: Text(action)),
      ],
    );
  }
}

/// Pushes a route and replaces the auth stack so back does not return to login.
void goAuth(BuildContext context, String location) => context.go(location);
