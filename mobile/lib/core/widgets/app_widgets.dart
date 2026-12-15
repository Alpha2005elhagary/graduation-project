import 'package:flutter/material.dart';

import '../localization/app_strings.dart';
import '../theme/app_colors.dart';

/// Shared, presentation-only widgets used by every screen.

class Ma3akLogo extends StatelessWidget {
  const Ma3akLogo({super.key});

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final AppStrings s = AppStrings.of(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          s.isArabic ? 'معاك' : 'MA3AK',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800, color: c.onSurface),
        ),
        const SizedBox(width: 8),
        Text(
          s.isArabic ? 'MA3AK' : 'MASR',
          style: TextStyle(
            fontFamily: 'IBM Plex Mono',
            fontSize: 11,
            letterSpacing: 1,
            color: c.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

/// The top bar of the main screens: logo on the start side, bell button and an
/// optional info chip on the other side.
class Ma3akAppBar extends StatelessWidget {
  const Ma3akAppBar({
    super.key,
    this.chip,
    this.showLogo = true,
    this.showBell = true,
    this.onBellTap,
    this.title,
  });

  final String? chip;
  final String? title;
  final bool showLogo;
  final bool showBell;
  final VoidCallback? onBellTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 10),
      child: Row(
        children: <Widget>[
          if (showLogo) const Ma3akLogo(),
          if (!showLogo && title != null)
            Expanded(child: Text(title!, style: Theme.of(context).textTheme.titleLarge)),
          if (chip != null)
            Expanded(
              child: Align(
                alignment: AlignmentDirectional.centerEnd,
                child: _Chip(text: chip!),
              ),
            )
          else
            const Spacer(),
          if (showBell) ...<Widget>[
            const SizedBox(width: 8),
            IconButton(
              onPressed: onBellTap,
              style: IconButton.styleFrom(
                backgroundColor: context.colors.surfaceLowest,
                side: BorderSide(color: context.colors.outlineVariant),
                shape: const CircleBorder(),
              ),
              icon: const Icon(Icons.notifications_none_rounded),
            ),
          ],
        ],
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: c.surfaceLowest,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: c.outlineVariant),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSurface),
      ),
    );
  }
}

/// A title row for a screen inside a pushed route, with a back button.
class Ma3akPageHeader extends StatelessWidget {
  const Ma3akPageHeader({super.key, required this.title, this.trailing});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final AppStrings s = AppStrings.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
      child: Row(
        children: <Widget>[
          IconButton(
            onPressed: () => Navigator.of(context).maybePop(),
            style: IconButton.styleFrom(
              backgroundColor: c.surfaceLowest,
              side: BorderSide(color: c.outlineVariant),
              shape: const CircleBorder(),
            ),
            icon: const Icon(Icons.arrow_forward_rounded),
            tooltip: s.t('back'),
          ),
          Expanded(
            child: Text(
              title,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
          if (trailing != null) trailing! else const SizedBox(width: 44),
        ],
      ),
    );
  }
}

/// The MA3AK mark (two people, navy and teal) on a soft white tile.
class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.size = 64});

  final double size;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(size * 0.09),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(size * 0.28),
        border: Border.all(color: c.outlineVariant),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: size * 0.25,
            offset: Offset(0, size * 0.08),
          ),
        ],
      ),
      child: Image.asset('assets/images/logo.png', fit: BoxFit.contain),
    );
  }
}

class Ma3akCard extends StatelessWidget {
  const Ma3akCard({super.key, required this.child, this.padding, this.highlighted = false});

  final Widget child;
  final EdgeInsetsGeometry? padding;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      width: double.infinity,
      padding: padding ?? const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: highlighted ? c.secondaryContainer : c.surfaceLowest,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.outlineVariant),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: child,
    );
  }
}

/// A round icon badge that sits next to a card title.
class Ma3akIconBadge extends StatelessWidget {
  const Ma3akIconBadge(this.icon, {super.key, this.background, this.color, this.size = 44});

  final IconData icon;
  final Color? background;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: background ?? c.secondaryContainer, shape: BoxShape.circle),
      child: Icon(icon, color: color ?? c.primary, size: size * 0.5),
    );
  }
}

class Ma3akSectionTitle extends StatelessWidget {
  const Ma3akSectionTitle(this.title, {super.key, this.action, this.onAction});

  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
        if (action != null)
          TextButton(
            onPressed: onAction,
            child: Text(action!, style: Theme.of(context).textTheme.labelLarge?.copyWith(color: context.colors.primary)),
          ),
      ],
    );
  }
}

class Ma3akErrorText extends StatelessWidget {
  const Ma3akErrorText(this.message, {super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: context.colors.errorContainer,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Text(
        message,
        style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.colors.onErrorContainer),
      ),
    );
  }
}

class Ma3akLoading extends StatelessWidget {
  const Ma3akLoading({super.key});

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(40),
          child: CircularProgressIndicator(color: context.colors.primary),
        ),
      );
}

/// A label/value pill used on the habit cards and the task cards.
class Ma3akPill extends StatelessWidget {
  const Ma3akPill(this.text, {super.key, this.background, this.color});

  final String text;
  final Color? background;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: background ?? c.secondaryContainer, borderRadius: BorderRadius.circular(999)),
      child: Text(
        text,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: color ?? c.onSecondaryContainer),
      ),
    );
  }
}

class Ma3akListTile extends StatelessWidget {
  const Ma3akListTile({super.key, required this.icon, required this.title, this.subtitle, this.onTap, this.trailing});

  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Ma3akCard(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: <Widget>[
            Ma3akIconBadge(icon),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(title, style: Theme.of(context).textTheme.titleMedium),
                  if (subtitle != null) ...<Widget>[
                    const SizedBox(height: 2),
                    Text(subtitle!, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ],
              ),
            ),
            trailing ?? (onTap != null ? Icon(Icons.chevron_left_rounded, color: c.onSurfaceVariant) : const SizedBox.shrink()),
          ],
        ),
      ),
    );
  }
}
