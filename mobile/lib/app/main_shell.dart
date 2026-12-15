import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_strings.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/reveal.dart';

/// Bottom navigation frame for the five main destinations.
class MainShell extends StatelessWidget {
  const MainShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    return Scaffold(
      backgroundColor: c.background,
      body: navigationShell,
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: c.surfaceLowest,
          border: Border(top: BorderSide(color: c.outlineVariant)),
        ),
        child: SafeArea(
          top: false,
          child: BottomNavigationBar(
            currentIndex: navigationShell.currentIndex,
            onTap: (int index) => navigationShell.goBranch(index, initialLocation: index == navigationShell.currentIndex),
            items: <BottomNavigationBarItem>[
              BottomNavigationBarItem(
                icon: const Icon(Icons.home_outlined),
                activeIcon: const Icon(Icons.home_rounded),
                label: s.t('nav_home'),
              ),
              BottomNavigationBarItem(
                icon: const Icon(Icons.check_circle_outline_rounded),
                activeIcon: const Icon(Icons.check_circle_rounded),
                label: s.t('nav_tasks'),
              ),
              BottomNavigationBarItem(
                icon: const Icon(Icons.timer_outlined),
                activeIcon: const Icon(Icons.timer_rounded),
                label: s.t('nav_focus'),
              ),
              BottomNavigationBarItem(
                icon: const Icon(Icons.auto_awesome_outlined),
                activeIcon: const Icon(Icons.auto_awesome_rounded),
                label: s.t('nav_coach'),
              ),
              BottomNavigationBarItem(
                icon: const Icon(Icons.settings_outlined),
                activeIcon: const Icon(Icons.settings_rounded),
                label: s.t('nav_settings'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A shared page body for screens inside the tab shell: fixed header on top and
/// a scrollable area below.
class TabPage extends StatelessWidget {
  const TabPage({super.key, required this.header, required this.child});

  final Widget header;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return SafeArea(
      bottom: false,
      child: Column(
        children: <Widget>[
          header,
          Container(
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: c.outlineVariant)),
            ),
          ),
          Expanded(child: RevealOnMount(child: child)),
        ],
      ),
    );
  }
}
