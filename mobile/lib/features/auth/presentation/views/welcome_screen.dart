import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../widgets/auth_scaffold.dart';

/// The first screen: brand mark, welcome text and one call to action.
class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final ThemeViewModel theme = context.watch<ThemeViewModel>();

    return AuthScaffold(
      showBack: false,
      background: Stack(
        children: <Widget>[
          PositionedDirectional(
            top: -80,
            end: -80,
            child: _Blob(size: 260, color: c.secondaryContainer.withValues(alpha: 0.6)),
          ),
          PositionedDirectional(
            bottom: -60,
            start: -60,
            child: _Blob(size: 200, color: c.secondaryContainer.withValues(alpha: 0.35)),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 28),
        child: Column(
          children: <Widget>[
            const Spacer(flex: 2),
            _HeroMark(colors: c),
            const SizedBox(height: 36),
            Text(
              s.t('welcome_title'),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineLarge?.copyWith(fontSize: 30, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 10),
            Text(
              s.t('welcome_subtitle'),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: c.onSurfaceVariant),
            ),
            const SizedBox(height: 34),
            SizedBox(
              width: 190,
              child: FilledButton(
                onPressed: () => context.go('/login'),
                child: Text(s.t('start_now')),
              ),
            ),
            const Spacer(flex: 3),
            Text(
              s.t('app_tagline'),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
            ),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                _ToggleButton(
                  icon: theme.themeMode == AppThemeMode.dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                  tooltip: s.t('theme'),
                  onTap: () => theme.setTheme(
                    theme.themeMode == AppThemeMode.dark ? AppThemeMode.light : AppThemeMode.dark,
                  ),
                ),
                const SizedBox(width: 10),
                _ToggleButton(
                  icon: Icons.translate_rounded,
                  tooltip: s.t('language'),
                  onTap: theme.toggleLanguage,
                ),
              ],
            ),
            const SizedBox(height: 18),
          ],
        ),
      ),
    );
  }
}

class _HeroMark extends StatelessWidget {
  const _HeroMark({required this.colors});

  final Ma3akPalette colors;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 220,
      height: 200,
      child: Stack(
        alignment: Alignment.center,
        children: <Widget>[
          Container(
            width: 170,
            height: 170,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: colors.secondaryContainer,
            ),
          ),
          Positioned(
            top: 6,
            right: 10,
            child: _AvatarBubble(color: colors.surfaceLowest, border: colors.secondaryContainer, iconColor: colors.primary),
          ),
          Positioned(
            bottom: 6,
            left: 10,
            child: _AvatarBubble(color: colors.surfaceLowest, border: colors.outlineVariant, iconColor: colors.onSurface),
          ),
        ],
      ),
    );
  }
}

class _AvatarBubble extends StatelessWidget {
  const _AvatarBubble({required this.color, required this.border, required this.iconColor});

  final Color color;
  final Color border;
  final Color iconColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 68,
      height: 68,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: color,
        border: Border.all(color: border, width: 4),
        boxShadow: <BoxShadow>[
          BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 12, offset: const Offset(0, 4)),
        ],
      ),
      child: Icon(Icons.person_outline_rounded, color: iconColor, size: 32),
    );
  }
}

class _Blob extends StatelessWidget {
  const _Blob({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(shape: BoxShape.circle, color: color),
      );
}

class _ToggleButton extends StatelessWidget {
  const _ToggleButton({required this.icon, required this.tooltip, required this.onTap});

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.surfaceLowest,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: c.outlineVariant),
          ),
          child: Icon(icon, size: 20, color: c.onSurface),
        ),
      ),
    );
  }
}
